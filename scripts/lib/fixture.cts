import fs = require('node:fs');
import path = require('node:path');
import { randomUUID } from 'node:crypto';
import { parse, invalid, targetFlags, type Options } from './cli-common.cjs';
import pages = require('./bound-page.cjs');
import state = require('./state-diff.cjs');
import local = require('./local-evidence.cjs');
import testApp = require('./test-app.cjs');
import probe = require('./browser/fixture.cjs');
import replay = require('./play-compare.cjs');

type Request = Parameters<typeof probe.fixture>[0];
type Result = Awaited<ReturnType<typeof probe.fixture>>;
type Scene = Extract<Result, { status: 'ready' }>['scene'];
interface Fixture {
  kind: 'ge-native-fixture';
  schemaVersion: 1;
  token: string;
  expected: Scene;
  baseline: state.Snapshot;
  data: ReturnType<typeof local.write>;
  sha256: string;
}
const { fail } = local;
const equal = (a: unknown, b: unknown) => pages.digest(a) === pages.digest(b);

function selection(scene: Scene, paths: string[]) {
  const core = [];
  if (scene.location !== null) core.push('$location');
  if (scene.money !== null) core.push('$money');
  if (scene.time !== null) core.push('$timeStamp');
  const selected = [...new Set([...core, ...paths])];
  if (!selected.length) throw fail('FIXTURE_STATE');
  return state.selection({ paths: selected });
}

function verifiable(snapshot: state.Snapshot) {
  return snapshot.complete && snapshot.rows.length > 0 && !snapshot.rows.some(([, value]) =>
    typeof value === 'object' && value !== null && value.type === 'absent');
}

function destination(name: unknown, create: boolean) {
  if (typeof name !== 'string' || !/^[\p{L}\p{N}_-]{1,64}$/u.test(name) ||
      /^(con|prn|aux|nul|com[0-9¹²³]|lpt[0-9¹²³])$/i.test(name)) throw fail('FIXTURE_NAME');
  let dir = fs.realpathSync('.');
  const target = path.join(dir, 'artifacts', 'fixtures', name);
  for (const part of ['artifacts', 'fixtures', name]) {
    dir = path.join(dir, part);
    const entry = fs.lstatSync(dir, { throwIfNoEntry: false });
    if (entry && (!entry.isDirectory() || entry.isSymbolicLink() || fs.realpathSync(dir) !== dir)) {
      throw fail('FIXTURE_NAME');
    }
    if (!create && !entry) throw fail('FIXTURE_INVALID');
    if (create && dir === target && entry) {
      throw fail('OUTPUT_EXISTS');
    }
  }
  return dir;
}

function reserve(dir: string) {
  for (const parent of [path.dirname(path.dirname(dir)), path.dirname(dir)]) {
    if (!fs.existsSync(parent)) fs.mkdirSync(parent, { mode: 0o700 });
    if (fs.realpathSync(parent) !== parent) throw fail('FIXTURE_NAME');
  }
  local.directory(dir);
}

function read(dir: string) {
  try {
    const input = local.json(path.join(dir, 'fixture.json'), 8 * 1024 * 1024, 'FIXTURE_INVALID') as Fixture;
    const { sha256, ...body } = input;
    if (input.kind !== 'ge-native-fixture' || input.schemaVersion !== 1 || pages.digest(body) !== sha256 ||
        typeof input.token !== 'string' || !/^[a-f0-9-]{36}$/.test(input.token) ||
        input.data.filename !== 'save.dat' || input.expected.game.length !== 5) throw fail('FIXTURE_INVALID');
    const baseline = state.checked(input.baseline);
    if (!verifiable(baseline) || !equal(selection(input.expected, baseline.selection.paths), baseline.selection)) {
      throw fail('FIXTURE_INVALID');
    }
    const bytes = local.read(path.join(dir, 'save.dat'), 3 * 1024 * 1024, 'FIXTURE_INVALID');
    const data = bytes.toString('utf8');
    if (bytes.length !== input.data.bytes || local.sha(bytes) !== input.data.sha256 ||
        !/^[A-Za-z0-9+/=]+$/.test(data)) throw fail('FIXTURE_INVALID');
    return { input, data };
  } catch {
    throw fail('FIXTURE_INVALID');
  }
}

const reasons = {
  unsupported: 'FIXTURE_UNSUPPORTED', busy: 'FIXTURE_BUSY', incompatible: 'FIXTURE_INCOMPATIBLE',
  refused: 'FIXTURE_REFUSED', unconfirmed: 'FIXTURE_UNCONFIRMED', unstable: 'FIXTURE_UNSTABLE',
  mismatch: 'FIXTURE_MISMATCH',
} as const;

async function native(page: Pick<pages.Page,'evaluate'>, request: Request) {
  const result = await page.evaluate('(' + probe.fixture.toString() + ')(' + JSON.stringify(request) + ')') as Result;
  if (result.status === 'ready' || result.status === 'saved' || result.status === 'loaded') return result;
  throw fail(Object.hasOwn(reasons, result.status) ? reasons[result.status] : 'FIXTURE_UNCONFIRMED');
}

async function assertRun(client:Pick<pages.Page,'evaluate'>, documentHash:string, start:ReturnType<typeof replay.start>){
  if(start.state.documentHash!==documentHash)throw fail('PLAY_RUN_CHANGED');
  const point=await native(client,{mode:'inspect'});
  if(point.status!=='ready'||!equal(point.scene.game,start.scene.game)||point.loadTime!==start.loadTime)
    throw fail('PLAY_RUN_CHANGED');
}

function checkTarget(options: Options, op: 'save' | 'load') {
  // pages.use verifies the owned browser profile, exact target and document
  // before any native hook. A save still counts as a possible side effect.
  const ownedExport = op === 'save' && options.host === 'chrome' && options['test-environment'] === undefined;
  if (!ownedExport && options['test-environment'] !== 'yes') throw fail('FIXTURE_TARGET');
  if (options.host === 'chrome') {
    if (options['test-app'] !== undefined || options['target-id'] !== undefined) throw fail('FIXTURE_TARGET');
    return;
  }
  if (!options['target-id']) throw fail('FIXTURE_TARGET');
  testApp.declaration(options);
}

// Compare the saved projection across documents only as a fixture check.
// Ordinary state.compare still requires both observations in ONE document.
function values(snapshot: state.Snapshot) {
  return [...snapshot.rows].sort(([a], [b]) => a < b ? -1 : a === b ? 0 : 1);
}

async function run(args: string[]) {
  const op = args.shift();
  if (op !== 'save' && op !== 'load') throw invalid();
  const options = parse(args, [...targetFlags, '--name', '--test-environment',
    op === 'save' ? '--paths' : '--out']);
  checkTarget(options, op);
  const dir = destination(options.name, op === 'save');
  const task = require('./play-task.cjs') as typeof import('./play-task.cjs');
  return task.exclusive(options,()=>execute(options,op,dir));
}
async function execute(options:Options,op:'save'|'load',dir:string){
  const archive = op === 'load' ? read(dir) : undefined;
  const requested = state.paths(options.paths);
  const out = options.out === undefined ? undefined : local.fresh(options.out);
  const token = archive?.input.token ?? randomUUID();
  let sent = false;
  try {
    const report = await pages.use(options, async page => {
      await page.assertBound();
      const ready = await native(page, { mode: 'inspect', forSave: op === 'save' });
      if (ready.status !== 'ready') throw fail('FIXTURE_UNSUPPORTED');
      const expected = archive?.input.expected ?? ready.scene;
      if (!equal(expected.game, ready.scene.game)) throw fail('FIXTURE_INCOMPATIBLE');
      const fields = archive?.input.baseline.selection ?? selection(expected, requested);
      const verified = fields.paths.length;
      const capture = () => state.capture(page, page.documentHash, fields);
      const baseline = archive?.input.baseline ?? await capture();
      if (!verifiable(baseline)) {
        if (baseline.gaps.some(gap => gap.reason === 'accessor')) {
          throw Object.assign(fail('FIXTURE_STATE'), { fixtureReason: 'accessor' });
        }
        throw fail('FIXTURE_STATE');
      }
      if (!archive) reserve(dir);
      if (out) {
        local.directory(out);
        local.save(path.join(out, 'intent.json'), {
          kind: 'fixture-load', fixture: archive!.input.sha256, documentHash: page.documentHash,
          requestedAt: new Date().toISOString(), automaticReplay: false,
        });
      }
      page.context.markSideEffect();
      sent = true;
      const result = await native(page, archive
        ? { mode: 'load', expected, token, data: archive.data }
        : { mode: 'save', expected, token });
      if (result.status !== (archive ? 'loaded' : 'saved')) throw fail('FIXTURE_UNCONFIRMED');
      await page.assertBound();
      const actual = await capture();
      const final = await native(page, { mode: 'inspect' }).catch(() => { throw fail('FIXTURE_UNCONFIRMED'); });
      if (!actual.complete || final.status !== 'ready' || !equal(final.scene, expected) ||
          actual.engineHash !== baseline.engineHash || !equal(values(actual), values(baseline))) {
        throw fail(archive ? 'FIXTURE_MISMATCH' : 'FIXTURE_UNCONFIRMED');
      }
      if (result.status === 'saved') {
        const data = local.write(path.join(dir, 'save.dat'), result.data);
        const body = { kind: 'ge-native-fixture', schemaVersion: 1, token, expected, baseline, data };
        local.save(path.join(dir, 'fixture.json'), { ...body, sha256: pages.digest(body) });
        return { status: 'saved', fixture: read(dir).input.sha256, bytes: data.bytes, verified };
      }
      if (result.status !== 'loaded' || !archive) throw fail('FIXTURE_UNCONFIRMED');
      const summary = {
        status: 'loaded', fixture: archive.input.sha256, frames: result.frames,
        quietMs: result.quietMs, ignoredTicks: result.ignoredTicks,
      };
      if (out) {
        replay.record(out, {
          ...summary, kind: 'start', scene: final.scene, loadTime: final.loadTime, state: actual, host: page.host,
        });
      }
      return { ...summary, verified };
    }, { connectTimeoutMs: 15000, timeoutMs: 30000 });
    console.log(JSON.stringify({ ...report, name: options.name, externalRollback: false }));
  } catch (error) {
    const code = (error as {code?: string})?.code;
    if (sent && (!code || !Object.values<string>(reasons).includes(code))) throw fail('FIXTURE_UNCONFIRMED');
    throw error;
  }
}

// User-chosen endpoint, not an inference from transport acknowledgement.
async function observe(options: Options) {
  if (options.out !== undefined || options.gameplay !== undefined ||
      (options.format !== undefined && options.format !== 'json') ||
      (options.screenshot !== undefined && options.screenshot !== 'yes')) throw invalid();
  if (options.host !== 'chrome' && !options['target-id']) throw invalid('INVALID_TARGET');
  const task=require('./play-task.cjs') as typeof import('./play-task.cjs');
  return task.exclusive(options,()=>endpoint(options));
}
async function endpoint(options:Options) {
  const dir = replay.directory(options.run);
  const start = replay.start(dir);
  local.fresh(path.join(dir, 'end.json'));
  const file = options.screenshot ? local.fresh(path.join(dir, 'end.png')) : undefined;
  const summary = await pages.use(options, async page => {
    if (page.documentHash !== start.state.documentHash || page.host !== start.host) throw fail('PLAY_RUN_CHANGED');
    const first = await native(page, { mode: 'inspect' });
    if (first.status !== 'ready' || !equal(first.scene.game, start.scene.game) || first.loadTime !== start.loadTime)
      throw fail('PLAY_RUN_CHANGED');
    const actual = await state.capture(page, page.documentHash, start.state.selection);
    const delta = state.compare(start.state, actual);
    const screenshot = file ? await local.screenshot(page, file) : undefined;
    const final = await native(page, { mode: 'inspect' });
    if (!equal(first, final)) throw fail('PLAY_RUN_CHANGED');
    replay.record(dir, {
      kind: 'end', start: start.sha256, fixture: start.fixture, host: page.host,
      scene: first.scene, loadTime: first.loadTime, state: actual, screenshot,
    });
    return { status: 'observed', changed: delta.changed, complete: delta.complete, screenshot: !!screenshot };
  });
  console.log(JSON.stringify(summary));
  if (!summary.complete) process.exitCode = 2;
}

const fixture = { run, observe, assertRun };
export = fixture;
