import path = require('node:path');
import local = require('./local-evidence.cjs');
import pages = require('./bound-page.cjs');
import tree = require('./browser/state-tree.cjs');

declare namespace state {
  type Selection = tree.Selection;
  type Value = tree.RawValue | { type: 'text'; sha256: string };
  type Change = { path: string; kind: 'added' | 'removed' | 'changed'; before: Value; after: Value };
  interface Snapshot {
    source: 'SugarCube state';
    schemaVersion: 1;
    documentHash: string;
    engineHash: string;
    capturedAt: string;
    selection: Selection;
    complete: boolean;
    rows: [string, Value][];
    omissions: number;
    gaps: tree.Gap[];
    ignored: number;
    sha256: string;
  }
}
const { fail, sha } = local;
const digest = (v: unknown) => sha(JSON.stringify(v));
const obj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
const under = (p: string, r: string) => p === r || p.startsWith(r + '.') || p.startsWith(r + '[');
const hash = (x: unknown): x is string => typeof x === 'string' && /^[a-f0-9]{64}$/.test(x);
const count = (n: unknown): n is number => Number.isSafeInteger(n) && (n as number) >= 0;
function validPath(p: unknown): p is string {
  return (
    typeof p === 'string' &&
    p.length <= 384 &&
    /^\$[\p{L}_][\p{L}\p{N}_]{0,79}(?:\.[\p{L}_][\p{L}\p{N}_]{0,79}|\[(?:0|[1-9]\d{0,8})\])*$/u.test(p) &&
    !/(?:^[$]|\.)(?:__proto__|constructor|prototype)(?=$|[.[])/.test(p) &&
    p.split(/[.[]/).length <= 24
  );
}
function paths(value: unknown): string[] {
  if (value === undefined) return [];
  const list = typeof value === 'string' ? value.split(',') : value;
  if (
    !Array.isArray(list) ||
    !list.length ||
    list.length > 64 ||
    !list.every(validPath) ||
    list.some((k, i) => list.some((r, j) => i !== j && under(k, r)))
  )
    throw fail('STATE_PATH');
  return [...list].sort();
}
function selection(o: { paths?: unknown; ignore?: unknown; 'show-strings'?: unknown }): state.Selection {
  const selected = paths(o.paths),
    ignore = paths(o.ignore),
    strings = o['show-strings'] !== undefined;
  if (
    (strings && (o['show-strings'] !== 'yes' || !selected.length)) ||
    (selected.length && selected.every((p) => ignore.some((r) => under(p, r)))) ||
    (selected.length && ignore.some((r) => !selected.some((p) => under(r, p))))
  )
    throw fail('STATE_PATH');
  return { paths: selected, ignore, strings };
}
function validValue(v: unknown, text: boolean) {
  if (v === null || typeof v === 'boolean' || Number.isFinite(v)) return true;
  if (typeof v === 'string') return text && v.length <= 128;
  if (!obj(v)) return false;
  const n = Object.keys(v).length;
  if (v.type === 'array') return n === 2 && count(v.length);
  if (v.type === 'text') return n === 2 && hash(v.sha256);
  return (
    n === 1 &&
    typeof v.type === 'string' &&
    ['undefined', 'absent', 'object', '-0', 'NaN', 'Infinity', '-Infinity'].includes(v.type)
  );
}
function checked(raw: unknown): state.Snapshot {
  try {
    if (
      !obj(raw) ||
      raw.source !== 'SugarCube state' ||
      raw.schemaVersion !== 1 ||
      !hash(raw.sha256) ||
      !hash(raw.documentHash) ||
      !hash(raw.engineHash) ||
      !obj(raw.selection) ||
      !Array.isArray(raw.rows) ||
      !Array.isArray(raw.gaps) ||
      !count(raw.ignored) ||
      !count(raw.omissions) ||
      raw.complete !== (raw.omissions === 0) ||
      raw.rows.length > 30000 ||
      raw.gaps.length !== Math.min(128, raw.omissions) ||
      typeof raw.capturedAt !== 'string' ||
      new Date(raw.capturedAt).toISOString() !== raw.capturedAt
    )
      throw fail('STATE_MISMATCH');
    const { sha256, ...body } = raw;
    const sel = raw.selection,
      seen = new Set<string>();
    if (
      digest(body) !== sha256 ||
      !Array.isArray(sel.paths) ||
      !Array.isArray(sel.ignore) ||
      digest(
        selection({
          paths: sel.paths.length ? sel.paths : undefined,
          ignore: sel.ignore.length ? sel.ignore : undefined,
          'show-strings': sel.strings ? 'yes' : undefined,
        })
      ) !== digest(sel)
    )
      throw fail('STATE_MISMATCH');
    for (const row of raw.rows) {
      if (
        !Array.isArray(row) ||
        row.length !== 2 ||
        !validPath(row[0]) ||
        !validValue(row[1], !!sel.strings) ||
        seen.has(row[0]) ||
        (sel.paths.length && !sel.paths.some((p) => under(row[0], p))) ||
        sel.ignore.some((p) => under(row[0], p))
      )
        throw fail('STATE_MISMATCH');
      seen.add(row[0]);
    }
    for (const g of raw.gaps)
      if (
        !obj(g) ||
        Object.keys(g).length !== 2 ||
        (g.path !== null && !validPath(g.path)) ||
        typeof g.reason !== 'string' ||
        !['cycle', 'accessor', 'unsupported', 'limit', 'sensitive', 'key', 'unreadable'].includes(g.reason)
      )
        throw fail('STATE_MISMATCH');
    if (raw.complete && sel.paths.some((p) => !seen.has(p) && !(sel.ignore as string[]).some((r) => under(p, r))))
      throw fail('STATE_MISMATCH');
    return raw as unknown as state.Snapshot;
  } catch {
    throw fail('STATE_MISMATCH');
  }
}
async function capture(
  client: Pick<pages.Page, 'evaluate'>,
  documentHash: string,
  scope: state.Selection
): Promise<state.Snapshot> {
  const raw = (await client.evaluate(
    '(' + tree.inspectState.toString() + ')(' + JSON.stringify(scope) + ')'
  )) as tree.Capture | null;
  if (!raw || !Array.isArray(raw.rows) || typeof raw.identity !== 'string') throw fail('STATE_UNAVAILABLE');
  const rows = raw.rows.map(([key, value]) => {
    const text = typeof value === 'string';
    const display = text && scope.strings && value.length <= 128 && !/[\u0000-\u001f\u007f]/.test(value);
    return [key, text && !display ? { type: 'text', sha256: sha(value) } : value];
  });
  const body = {
    schemaVersion: 1,
    source: 'SugarCube state',
    documentHash,
    engineHash: sha(raw.identity),
    capturedAt: new Date().toISOString(),
    selection: scope,
    complete: raw.omissions === 0,
    rows,
    gaps: raw.gaps,
    omissions: raw.omissions,
    ignored: raw.ignored,
  };
  return checked({ ...body, sha256: digest(body) });
}
const absent = { type: 'absent' } as const;
const missing = (v: state.Value) => obj(v) && v.type === 'absent';
function compare(left: unknown, right: unknown, filter?: unknown) {
  const a = checked(left),
    b = checked(right),
    ignore = paths(filter);
  if (
    a.documentHash !== b.documentHash ||
    a.engineHash !== b.engineHash ||
    digest(a.selection) !== digest(b.selection)
  )
    throw fail('STATE_MISMATCH');
  const x = new Map(a.rows),
    y = new Map(b.rows),
    changes: state.Change[] = [];
  let changed = 0,
    ignoredChanges = 0,
    compared = 0,
    unknown = 0,
    hidden = 0;
  const kinds = { added: 0, removed: 0, updated: 0 };
  let nonFinite = 0,
    becameUndefined = 0;
  for (const k of new Set([...x.keys(), ...y.keys()])) {
    if ((!a.complete && !x.has(k)) || (!b.complete && !y.has(k))) {
      unknown++;
      continue;
    }
    const before = x.has(k) ? x.get(k)! : absent,
      after = y.has(k) ? y.get(k)! : absent;
    const equal = JSON.stringify(before) === JSON.stringify(after);
    if (ignore.some((p) => under(k, p))) {
      hidden++;
      if (!equal) ignoredChanges++;
      continue;
    }
    if (missing(before) && missing(after)) {
      unknown++;
      continue;
    }
    compared++;
    if (equal) continue;
    changed++;
    const kind = missing(before) ? 'added' : missing(after) ? 'removed' : 'changed';
    kinds[kind === 'changed' ? 'updated' : kind]++;
    if (obj(after)) {
      if (after.type === 'undefined') becameUndefined++;
      if (after.type === 'NaN' || after.type === 'Infinity' || after.type === '-Infinity') nonFinite++;
    }
    if (changes.length < 1024) changes.push({ path: k, kind, before, after });
  }
  const truncated = changed > changes.length;
  const complete = a.complete && b.complete && compared > 0 && !unknown && !truncated;
  return {
    schemaVersion: 1,
    source: 'SugarCube state comparison',
    complete,
    compared,
    changed,
    changes,
    kinds,
    nonFinite,
    becameUndefined,
    truncated,
    unknown,
    selection: a.selection,
    ignore,
    hidden,
    ignoredChanges,
    documentHash: a.documentHash,
    before: { sha256: a.sha256, at: a.capturedAt, omissions: a.omissions, gaps: a.gaps, ignored: a.ignored },
    after: { sha256: b.sha256, at: b.capturedAt, omissions: b.omissions, gaps: b.gaps, ignored: b.ignored },
    window:
      'Net difference of selected data at two observations only. No claim of writer, timing, or business success.',
  };
}
function summary(d: ReturnType<typeof compare>, evidence = 'diff.json') {
  return {
    complete: d.complete,
    changed: d.changed,
    compared: d.compared,
    ignoredChanges: d.ignoredChanges,
    kinds: d.kinds,
    nonFinite: d.nonFinite,
    becameUndefined: d.becameUndefined,
    truncated: d.truncated,
    unknown: d.unknown,
    ignoredBefore: d.before.ignored,
    ignoredAfter: d.after.ignored,
    omittedBefore: d.before.omissions,
    omittedAfter: d.after.omissions,
    evidence,
  };
}
async function snapshot(options: pages.Options, out: string, scope: state.Selection) {
  const dir = local.fresh(out);
  if (options.endpoint !== undefined || (options.host !== 'chrome' && !options['target-id']))
    throw fail('INVALID_TARGET');
  return pages.use(options, async (page) => {
    const data = await capture(page, page.documentHash, scope);
    local.directory(dir);
    const artifact = local.write(path.join(dir, 'state.json'), JSON.stringify(data) + '\n');
    local.save(path.join(dir, 'manifest.json'), {
      schemaVersion: 1,
      kind: 'state',
      documentHash: page.documentHash,
      status: data.complete ? 'complete' : 'partial',
      artifact,
      requiresPrivacyReview: true,
    });
    return { complete: data.complete, entries: data.rows.length, ignored: data.ignored, omissions: data.omissions };
  });
}
const state = { capture, selection, compare, summary, validPath, paths, snapshot, checked };
export = state;
