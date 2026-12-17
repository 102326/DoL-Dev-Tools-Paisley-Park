// Generated from cli-diff.cts by TypeScript 6.0.2; source-lf-sha256=e1c2393825b10d9beba0ffebf37aa886c0a559bc859bf3ecca1ce3cc24e39345
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.run = run;
const cli_common_cjs_1 = require("./cli-common.cjs");
const state = require("./state-diff.cjs");
const dom = require("./dom.cjs");
const css = require("./css.cjs");
const environment = require("./environment.cjs");
const inspectors = require("./inspectors.cjs");
const fs = require("node:fs");
const path = require("node:path");
const cli_errors_cjs_1 = require("./cli-errors.cjs");
async function run(args) {
    const before = args.shift(), after = args.shift();
    const options = (0, cli_common_cjs_1.parse)(args, ['--out', '--tolerance', '--region', '--ignore', '--sample-paths']);
    if (options['sample-paths'] !== undefined && options['sample-paths'] !== 'yes')
        throw (0, cli_common_cjs_1.invalid)();
    if (!before || !after || !options.out || before.startsWith('--') || after.startsWith('--'))
        throw (0, cli_common_cjs_1.invalid)();
    if ((options.tolerance !== undefined && !/^(?:\d{1,2}|1\d\d|2[0-4]\d|25[0-5])$/.test(options.tolerance)) ||
        (options.region !== undefined && !/^\d+,\d+,[1-9]\d*,[1-9]\d*$/.test(options.region)))
        throw (0, cli_common_cjs_1.invalid)();
    if (fs.existsSync(options.out))
        throw (0, cli_common_cjs_1.invalid)('OUTPUT_EXISTS');
    const left = identify(before), right = identify(after);
    if (left.type !== right.type)
        throw (0, cli_common_cjs_1.invalid)('DIFF_INPUT_MISMATCH');
    if (left.type !== 'png' && (options.tolerance !== undefined || options.region !== undefined))
        throw (0, cli_common_cjs_1.invalid)();
    if (left.type === 'SugarCube state') {
        const result = state.compare(left.value, right.value, options.ignore);
        const local = require('./local-evidence.cjs');
        local.directory(options.out);
        local.save(path.join(options.out, 'diff.json'), result);
        const brief = state.summary(result);
        if (options['sample-paths'] === 'yes') {
            const sample = result.changes
                .filter((c) => c.path.length <= 96)
                .slice(0, 3)
                .map(({ path, kind }) => ({ path, kind }));
            console.log(JSON.stringify({ ...brief, sample, remaining: result.changed - sample.length }));
        }
        else
            console.log(JSON.stringify(brief));
        if (!result.complete)
            process.exitCode = 2;
        return;
    }
    if (options.ignore !== undefined || options['sample-paths'] !== undefined)
        throw (0, cli_common_cjs_1.invalid)();
    if (left.type === 'directory') {
        const result = require('./evidence-tools.cjs').compare(before, after, options.out);
        console.log('Local comparison ' + result.status + '. No automatic compatibility verdict.');
        if (result.status !== 'complete')
            process.exitCode = 1;
        comparisonSummary(result);
        return;
    }
    if (left.type === 'png') {
        const execute = require('node:util').promisify(require('node:child_process').execFile);
        try {
            const result = await execute(process.env.DOL_PYTHON || (process.platform === 'win32' ? 'python' : 'python3'), [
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
            ], { timeout: 30000, maxBuffer: 65536, windowsHide: true });
            console.log(result.stdout.trim());
        }
        catch (error) {
            const code = error.code;
            console.error(code === 2 || code === 'ENOENT'
                ? 'Visual comparison needs Python with optional Pillow. Select DOL_PYTHON.'
                : 'Check PNG dimensions, size limits and output protection.');
            process.exitCode = 1;
        }
        return;
    }
    const compare = left.type === 'DOM'
        ? dom.diff
        : left.type === 'CSS'
            ? css.diff
            : left.type === 'storage'
                ? inspectors.storageDiff
                : left.type === 'Android lifecycle'
                    ? require('./app-lifecycle.cjs').diff
                    : environment.diff;
    let comparison;
    try {
        comparison = compare(left.value, right.value);
    }
    catch {
        throw (0, cli_common_cjs_1.invalid)('DIFF_INPUT_MISMATCH');
    }
    const inputIncidents = [left.value, right.value].map((v) => typeof v?.incidentId === 'string' && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(v.incidentId)
        ? v.incidentId
        : null);
    fs.mkdirSync(options.out, { mode: 0o700 });
    (0, cli_common_cjs_1.write)(path.join(options.out, 'diff.json'), left.type + ' comparison', { ...comparison, inputIncidents });
    if (comparison.incomplete)
        process.exitCode = 1;
    console.log(comparison.incomplete
        ? 'Incomplete comparison. Inspect diff.json.'
        : 'Diff saved. Changes alone do not prove a failure.');
}
function identify(file) {
    const stat = fs.statSync(file, { throwIfNoEntry: false });
    if (!stat)
        throw (0, cli_common_cjs_1.invalid)('DIFF_INPUT_MISMATCH');
    if (stat.isDirectory())
        return { type: 'directory' };
    if (!stat.isFile() || stat.size > 64 * 1024 * 1024)
        throw (0, cli_common_cjs_1.invalid)('DIFF_INPUT_MISMATCH');
    const header = Buffer.alloc(8), fd = fs.openSync(file, 'r');
    try {
        fs.readSync(fd, header, 0, 8, 0);
    }
    finally {
        fs.closeSync(fd);
    }
    if (header.toString('hex') === '89504e470d0a1a0a')
        return { type: 'png' };
    if (stat.size > 8 * 1024 * 1024)
        throw (0, cli_common_cjs_1.invalid)('DIFF_INPUT_MISMATCH');
    try {
        const value = JSON.parse(fs.readFileSync(file, 'utf8'));
        if (value?.source === 'SugarCube state')
            return { type: value.source, value };
        if (stat.size > 1024 * 1024)
            throw (0, cli_common_cjs_1.invalid)('DIFF_INPUT_MISMATCH');
        const data = value?.data ?? value;
        if (data?.schemaVersion === 1 &&
            ['DOM', 'CSS', 'storage', 'Android lifecycle', 'Environment', 'Chrome environment'].includes(data.source))
            return { type: data.source, value };
    }
    catch { }
    throw (0, cli_common_cjs_1.invalid)('DIFF_INPUT_MISMATCH');
}
function comparisonSummary(result) {
    const available = result.comparisons.filter((item) => item.status === 'available');
    console.log(`Comparable checks: ${available.length}.` +
        (available.length ? '' : ' No matching checks. File differences alone do not verify the fix.'));
    for (const item of result.comparisons) {
        if (item.status === 'available') {
            const count = Array.isArray(item.changes) ? ` (change entries: ${item.changes.length})` : '';
            console.log(`Compared: ${item.step}${count}`);
            continue;
        }
        const hint = (0, cli_errors_cjs_1.snapshotHint)([item.step]);
        console.log(`Not compared: ${item.step} (${item.reason ?? 'unavailable'}).` + (hint ? ' Evidence options: ' + hint : ''));
    }
    if (result.reasons.some((reason) => reason.code === 'incompatible-manifest-kinds'))
        console.log('Compare two Evidence directories or two Journeys, not one of each.');
}
