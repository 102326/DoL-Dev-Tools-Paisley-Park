import { parse, invalid, write } from './cli-common.cjs';
import state = require('./state-diff.cjs');
import dom = require('./dom.cjs');
import css = require('./css.cjs');
import environment = require('./environment.cjs');
import inspectors = require('./inspectors.cjs');
import fs = require('node:fs');
import path = require('node:path');
import { snapshotHint } from './cli-errors.cjs';

export async function run(args: string[]) {
  const before = args.shift(),
    after = args.shift();
  const options = parse(args, ['--out', '--tolerance', '--region', '--ignore', '--sample-paths']);
  if (options['sample-paths'] !== undefined && options['sample-paths'] !== 'yes') throw invalid();
  if (!before || !after || !options.out || before.startsWith('--') || after.startsWith('--')) throw invalid();
  if (
    (options.tolerance !== undefined && !/^(?:\d{1,2}|1\d\d|2[0-4]\d|25[0-5])$/.test(options.tolerance)) ||
    (options.region !== undefined && !/^\d+,\d+,[1-9]\d*,[1-9]\d*$/.test(options.region))
  )
    throw invalid();
  if (fs.existsSync(options.out)) throw invalid('OUTPUT_EXISTS');
  const left = identify(before),
    right = identify(after);
  if (left.type !== right.type) throw invalid('DIFF_INPUT_MISMATCH');
  if (left.type !== 'png' && (options.tolerance !== undefined || options.region !== undefined)) throw invalid();
  if (left.type === 'SugarCube state') {
    const result = state.compare(left.value, right.value, options.ignore);
    const local = require('./local-evidence.cjs') as typeof import('./local-evidence.cjs');
    local.directory(options.out);
    local.save(path.join(options.out, 'diff.json'), result);
    const brief = state.summary(result);
    if (options['sample-paths'] === 'yes') {
      const sample = result.changes
        .filter((c) => c.path.length <= 96)
        .slice(0, 3)
        .map(({ path, kind }) => ({ path, kind }));
      console.log(JSON.stringify({ ...brief, sample, remaining: result.changed - sample.length }));
    } else console.log(JSON.stringify(brief));
    if (!result.complete) process.exitCode = 2;
    return;
  }
  if (options.ignore !== undefined || options['sample-paths'] !== undefined) throw invalid();
  if (left.type === 'directory') {
    const result = (require('./evidence-tools.cjs') as typeof import('./evidence-tools.cjs')).compare(
      before,
      after,
      options.out
    );
    console.log('Local comparison ' + result.status + '. No automatic compatibility verdict.');
    if (result.status !== 'complete') process.exitCode = 1;
    comparisonSummary(result);
    return;
  }
  if (left.type === 'png') {
    const execute = (require('node:util') as typeof import('node:util')).promisify(
      (require('node:child_process') as typeof import('node:child_process')).execFile
    );
    try {
      const result = await execute(
        process.env.DOL_PYTHON || (process.platform === 'win32' ? 'python' : 'python3'),
        [
          path.join(__dirname, '../visual-diff.py'),
          '--golden',
          path.resolve(before),
          '--current',
          path.resolve(after),
          '--out',
          path.resolve(options.out),
          '--tolerance',
          options.tolerance ?? '8',
          ...(options.region !== undefined ? ['--region', options.region] : []),
        ],
        { timeout: 30000, maxBuffer: 65536, windowsHide: true }
      );
      console.log(result.stdout.trim());
    } catch (error) {
      const code = (error as { code?: unknown }).code;
      console.error(
        code === 2 || code === 'ENOENT'
          ? 'Visual comparison needs Python with optional Pillow. Select DOL_PYTHON.'
          : 'Check PNG dimensions, size limits and output protection.'
      );
      process.exitCode = 1;
    }
    return;
  }
  const compare =
    left.type === 'DOM'
      ? dom.diff
      : left.type === 'CSS'
        ? css.diff
        : left.type === 'storage'
          ? inspectors.storageDiff
          : left.type === 'Android lifecycle'
            ? (require('./app-lifecycle.cjs') as typeof import('./app-lifecycle.cjs')).diff
            : environment.diff;
  let comparison;
  try {
    comparison = compare(left.value, right.value);
  } catch {
    throw invalid('DIFF_INPUT_MISMATCH');
  }
  const inputIncidents = [left.value, right.value].map((v) =>
    typeof v?.incidentId === 'string' && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(v.incidentId)
      ? v.incidentId
      : null
  );
  fs.mkdirSync(options.out, { mode: 0o700 });
  write(path.join(options.out, 'diff.json'), left.type + ' comparison', { ...comparison, inputIncidents });
  if (comparison.incomplete) process.exitCode = 1;
  console.log(
    comparison.incomplete
      ? 'Incomplete comparison. Inspect diff.json.'
      : 'Diff saved. Changes alone do not prove a failure.'
  );
}
function identify(file: string): { type: string; value?: { incidentId?: unknown } } {
  const stat = fs.statSync(file, { throwIfNoEntry: false });
  if (!stat) throw invalid('DIFF_INPUT_MISMATCH');
  if (stat.isDirectory()) return { type: 'directory' };
  if (!stat.isFile() || stat.size > 64 * 1024 * 1024) throw invalid('DIFF_INPUT_MISMATCH');
  const header = Buffer.alloc(8),
    fd = fs.openSync(file, 'r');
  try {
    fs.readSync(fd, header, 0, 8, 0);
  } finally {
    fs.closeSync(fd);
  }
  if (header.toString('hex') === '89504e470d0a1a0a') return { type: 'png' };
  if (stat.size > 8 * 1024 * 1024) throw invalid('DIFF_INPUT_MISMATCH');
  try {
    const value = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (value?.source === 'SugarCube state') return { type: value.source, value };
    if (stat.size > 1024 * 1024) throw invalid('DIFF_INPUT_MISMATCH');
    const data = value?.data ?? value;
    if (
      data?.schemaVersion === 1 &&
      ['DOM', 'CSS', 'storage', 'Android lifecycle', 'Environment', 'Chrome environment'].includes(data.source)
    )
      return { type: data.source, value };
  } catch {}
  throw invalid('DIFF_INPUT_MISMATCH');
}
function comparisonSummary(result: ReturnType<typeof import('./evidence-tools.cjs').compare>) {
  const available = result.comparisons.filter((item) => item.status === 'available');
  console.log(
    `Comparable checks: ${available.length}.` +
      (available.length ? '' : ' No matching checks. File differences alone do not verify the fix.')
  );
  for (const item of result.comparisons) {
    if (item.status === 'available') {
      const count = Array.isArray(item.changes) ? ` (change entries: ${item.changes.length})` : '';
      console.log(`Compared: ${item.step}${count}`);
      continue;
    }
    const hint = snapshotHint([item.step]);
    console.log(
      `Not compared: ${item.step} (${item.reason ?? 'unavailable'}).` + (hint ? ' Evidence options: ' + hint : '')
    );
  }
  if (result.reasons.some((reason) => reason.code === 'incompatible-manifest-kinds'))
    console.log('Compare two Evidence directories or two Journeys, not one of each.');
}
