// Generated from cli-capture.cts by TypeScript 6.0.2; source-lf-sha256=16ae36b218a471c0529965c4588d0943749195ffef9ceb0a39d6c23fef5ac5f4
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.run = run;
const cli_common_cjs_1 = require("./cli-common.cjs");
const pages = require("./bound-page.cjs");
const state = require("./state-diff.cjs");
const pc = require("./pc-session.cjs");
const dom = require("./dom.cjs");
const css = require("./css.cjs");
const environment = require("./environment.cjs");
const inspectors = require("./inspectors.cjs");
const fs = require("node:fs");
const path = require("node:path");
const { evidence } = require('./evidence.cjs');
const { support } = require('./support.cjs');
const node_crypto_1 = require("node:crypto");
const cli_errors_cjs_1 = require("./cli-errors.cjs");
async function run(command, sub, args) {
    if (command === 'snapshot' || (command === 'evidence' && !sub)) {
        const profiles = [
            'standard',
            'capture',
            'performance',
            'series',
            'memory',
            'layout',
            'logcat',
            'record',
            'bugreport',
        ];
        const shared = [...cli_common_cjs_1.targetFlags, '--out', '--scope'];
        const options = (0, cli_common_cjs_1.parse)(args, command === 'snapshot'
            ? [...shared, '--only', '--endpoint', '--probe', '--paths', '--ignore', '--show-strings']
            : [
                ...shared,
                '--profile',
                '--include',
                '--window-ms',
                '--integration',
                '--integration-file',
                '--logcat-seconds',
                '--record-seconds',
                '--repro',
                '--full',
                '--sensitive',
                '--css',
                '--environment',
                '--timeline-ms',
                '--observer-instrumentation',
                '--inspectors',
                '--storage',
                '--layout',
                '--allow-helper',
                '--processes',
                '--lifecycle',
                '--web-performance',
                '--deep',
                '--seconds',
                '--samples',
                '--interval-ms',
                '--webview',
            ]);
        const profile = options.profile ?? 'standard';
        if (!profiles.includes(profile))
            throw (0, cli_common_cjs_1.invalid)('INVALID_SELECTION');
        if (options.out && fs.existsSync(options.out))
            throw (0, cli_common_cjs_1.invalid)('OUTPUT_EXISTS');
        if (options.out !== undefined && !options.out.trim())
            throw (0, cli_common_cjs_1.invalid)();
        if (!options.out && command !== 'snapshot')
            throw (0, cli_common_cjs_1.invalid)();
        if ((!options.host && !options.serial && options.endpoint === undefined) ||
            (options.host === 'chrome' && options['target-id'] !== undefined))
            throw (0, cli_common_cjs_1.invalid)('INVALID_TARGET');
        if (command === 'snapshot' && options.only === 'state') {
            if (!options.out)
                throw (0, cli_common_cjs_1.invalid)();
            if (options.probe !== undefined || options.scope !== undefined || options.endpoint !== undefined)
                throw (0, cli_common_cjs_1.invalid)('INVALID_TARGET');
            const result = await state.snapshot(options, options.out, state.selection(options));
            console.log(JSON.stringify(result));
            if (!result.complete)
                process.exitCode = 2;
            return;
        }
        if (options.ignore !== undefined || options.paths !== undefined || options['show-strings'] !== undefined)
            throw (0, cli_common_cjs_1.invalid)();
        if (command === 'snapshot' && options.only === 'page') {
            if (!options.out)
                throw (0, cli_common_cjs_1.invalid)();
            if (options.host !== 'chrome' || options['target-id'] || options.endpoint)
                throw (0, cli_common_cjs_1.invalid)('INVALID_TARGET');
            const report = await pc.capture(options);
            console.log(JSON.stringify({ status: report.status, businessOutcome: report.businessOutcome }));
            return;
        }
        if (options.probe !== undefined)
            throw (0, cli_common_cjs_1.invalid)();
        if (command === 'snapshot') {
            const only = (0, cli_common_cjs_1.selectList)(options.only, ['dom', 'css', 'storage', 'env', 'lifecycle']);
            if (only.some((k) => ['dom', 'css'].includes(k)))
                options.scope ??= 'body';
            if (!options.out || options.endpoint !== undefined)
                return inspectSnapshot(options, only);
            options.only = only;
            options.profile = 'snapshot';
            options.windowMs = 0;
        }
        else {
            if (options.seconds !== undefined &&
                !['logcat', 'record'].includes(profile) &&
                !(profile === 'performance' && options.deep))
                throw (0, cli_common_cjs_1.invalid)('CLI_OPTION_NOT_APPLICABLE');
            if ((options.deep && profile !== 'performance') ||
                (options.full && profile !== 'standard') ||
                (profile !== 'series' &&
                    [options.samples, options['interval-ms'], options.webview].some((v) => v !== undefined)) ||
                (profile !== 'standard' &&
                    [
                        options.integration,
                        options['integration-file'],
                        options['timeline-ms'],
                        options.inspectors,
                        options.include,
                        options['logcat-seconds'],
                        options['record-seconds'],
                        options.layout,
                        options.css,
                        options.storage,
                        options.environment,
                        options.processes,
                        options.lifecycle,
                        options['web-performance'],
                    ].some((v) => v !== undefined)))
                throw (0, cli_common_cjs_1.invalid)('INVALID_SELECTION');
            if (options.include !== undefined) {
                const selected = (0, cli_common_cjs_1.selectList)(options.include, [
                    'dom',
                    'css',
                    'storage',
                    'env',
                    'processes',
                    'lifecycle',
                    'layout',
                    'web-performance',
                ]);
                if (selected.includes('dom') || selected.includes('css'))
                    options.scope ??= 'body';
                for (const item of selected) {
                    if (item === 'dom')
                        continue;
                    const key = item === 'env' ? 'environment' : item;
                    if (options[key] !== undefined)
                        throw (0, cli_common_cjs_1.invalid)();
                    options[key] = 'yes';
                }
            }
            options.windowMs = options['window-ms'] === undefined ? 1000 : Number(options['window-ms']);
            options.profile =
                profile === 'standard'
                    ? 'evidence'
                    : profile === 'performance'
                        ? options.deep
                            ? 'deep'
                            : 'perf'
                        : profile === 'memory'
                            ? 'processes'
                            : profile;
        }
        if (options['web-performance'] !== undefined) {
            if (options['web-performance'] !== 'yes')
                throw (0, cli_common_cjs_1.invalid)();
            options.webPerformance = true;
        }
        if (options.integration && options.integration !== 'soft-and-wet')
            throw (0, cli_common_cjs_1.invalid)();
        if (profile === 'series') {
            options.samples = Number(options.samples ?? 3);
            options.intervalMs = Number(options['interval-ms'] ?? 1000);
            if (options.webview !== undefined && options.webview !== 'yes')
                throw (0, cli_common_cjs_1.invalid)();
            options.seriesWebview = options.webview === 'yes';
            options.windowMs = 0;
        }
        for (const name of ['css', 'environment', 'storage', 'layout', 'processes', 'lifecycle'])
            if (options[name] !== undefined) {
                if (options[name] !== 'yes')
                    throw new Error('Explicit selection must be yes');
                options[name] = true;
            }
        options.targetId = options['target-id'];
        options.webviewSocket = options['webview-socket'];
        if (options['allow-helper'] !== undefined) {
            if (options['allow-helper'] !== 'yes')
                throw Error('Helper selection must be yes');
            options.allowHelper = true;
        }
        if (options.inspectors !== undefined)
            options.inspectors = options.inspectors.split(',');
        if (options['timeline-ms'] !== undefined)
            options.timelineMs = Number(options['timeline-ms']);
        if (options['observer-instrumentation'] !== undefined) {
            if (options['observer-instrumentation'] !== 'yes')
                throw Error('Instrumentation selection must be yes');
            options.observerInstrumentation = true;
        }
        if (options.sensitive !== undefined && options.sensitive !== 'yes')
            throw new Error('Sensitive selection must be yes');
        options.sensitive = options.sensitive === 'yes';
        if (options.deep || options.full)
            options.deepSeconds = Number(options.seconds ?? 10);
        if (options.full) {
            options.bugreport = true;
            options.logcatSeconds = 30;
            options.recordSeconds = 10;
        }
        if (profile === 'logcat' || options['logcat-seconds'] !== undefined)
            options.logcatSeconds = Number(options['logcat-seconds'] ?? options.seconds ?? 30);
        if (profile === 'record' || options['record-seconds'] !== undefined)
            options.recordSeconds = Number(options['record-seconds'] ?? options.seconds ?? 10);
        const integrations = options.integration
            ? [{ modulePath: path.join(__dirname, '../../integrations/soft-and-wet/index.cjs') }]
            : [];
        if (options['integration-file'])
            integrations.push({ modulePath: path.resolve(options['integration-file']) });
        const manifest = await evidence(options, { integrations });
        console.log(`Evidence ${manifest.status}; manifest: ${path.resolve(options.out, 'manifest.json')}`);
        console.log('Status describes requested collection steps, not complete content coverage or a functional test verdict.');
        const targetProblem = manifest.steps.find((step) => step.diagnostic?.stage === 'cdp.target')?.diagnostic;
        if (targetProblem)
            console.error((0, cli_errors_cjs_1.errorMessage)(targetProblem));
        const domCoverage = manifest.steps.find((step) => step.name === 'dom-contract')?.coverage;
        if (domCoverage?.truncated)
            console.log(`DOM coverage truncated: ${domCoverage.reasons.length ? domCoverage.reasons.join(', ') : 'reason unknown'}; inspect dom-contract.json limits.`);
        if (manifest.completed.includes('console')) {
            const counts = manifest.steps.find((step) => step.name === 'console')?.consoleCounts;
            if (counts)
                console.log(`Console received: errors=${counts.consoleErrors} exceptions=${counts.exceptions} omitted=${counts.omitted} truncated=${counts.truncated}`);
            console.log('Console receive window may include cached Runtime events; timestamps are target event time, not receipt time or a live-event rate. See console.json.');
        }
        if (manifest.completed.includes('versions')) {
            const display = (value) => typeof value === 'string' && /^[0-9A-Za-z._()+-]{1,64}$/.test(value) ? value : 'unknown';
            const app = manifest.app;
            console.log(`Game version: ${display(manifest.gameVersion)} (CDP GameVersion); ` +
                `wrapper App version: ${display(app?.versionName)} (ADB package versionName).`);
            if (manifest.gameVersionSources) {
                const sources = manifest.gameVersionSources;
                console.log(`Game version sources: StartConfig.version=${display(sources.startConfig)}; ` +
                    `GameVersion Mod=${display(sources.gameVersionMod)}. ` +
                    'unknown means no usable value from that source, not a known cause.');
            }
        }
        if (manifest.status !== 'complete')
            process.exitCode = 1;
    }
    else if (command === 'evidence' && sub === 'share') {
        const options = (0, cli_common_cjs_1.parse)(args, ['--from', '--out', '--include-screenshot']);
        if (!options.from ||
            !options.out ||
            (options['include-screenshot'] !== undefined && options['include-screenshot'] !== 'yes'))
            throw new Error('Invalid Support options');
        const report = support(options.from, options.out, options['include-screenshot'] === 'yes');
        console.log(`Support ${report.status}; inspect before sharing.`);
        if (report.status !== 'complete')
            process.exitCode = 1;
    }
    else if (command === 'evidence' && sub && ['report', 'reference', 'timeline'].includes(sub)) {
        const options = (0, cli_common_cjs_1.parse)(args, ['--from', '--out', ...(sub === 'reference' ? ['--label', '--snapshots'] : [])]);
        if (!options.out || !options.from)
            throw Error('Provide source and new output');
        if (fs.existsSync(options.out))
            throw Object.assign(Error('Output exists'), { code: 'OUTPUT_EXISTS' });
        const helpers = require('./evidence-tools.cjs');
        const result = sub === 'report'
            ? helpers.report(options.from, options.out)
            : sub === 'timeline'
                ? helpers.timelineReport(options.from, options.out)
                : helpers.knownGood(options.from, options.out, {
                    ...(options.label ? { label: options.label } : {}),
                    ...(options.snapshots !== undefined ? { snapshots: options.snapshots.split(',') } : {}),
                });
        console.log(`Local ${command} ${result.status}; no upload or automatic compatibility verdict.`);
        if (result.status !== 'complete')
            process.exitCode = 1;
    }
    else
        throw (0, cli_common_cjs_1.invalid)();
}
async function inspectSnapshot(o, only) {
    if (only.includes('lifecycle') || (o.scope !== undefined && (!o.scope.trim() || o.scope.length > 256)))
        throw (0, cli_common_cjs_1.invalid)();
    const out = o.out;
    const summary = {};
    const number = (n) => typeof n === 'number' && Number.isFinite(n) ? n : null;
    await pages.inspect(o, async (client) => {
        if (out)
            fs.mkdirSync(out, { mode: 0o700 });
        for (const name of only) {
            const scopeHash = (0, node_crypto_1.createHash)('sha256')
                .update(o.scope ?? 'body')
                .digest('hex');
            let value;
            if (name === 'env') {
                const runtime = await client.evaluate('(' + environment.snapshot.toString() + ')()');
                summary.env = { width: number(runtime.viewport?.width), height: number(runtime.viewport?.height),
                    devicePixelRatio: number(runtime.viewport?.devicePixelRatio),
                    mods: runtime.mods?.status === 'available' && Array.isArray(runtime.mods.items) ? runtime.mods.items.length : null,
                    truncated: runtime.mods?.truncated !== false };
                if (!out)
                    continue;
                const browser = (await client.send('Browser.getVersion'));
                value = {
                    schemaVersion: 1,
                    source: 'Chrome environment',
                    browser: {
                        product: browser.product,
                        protocolVersion: browser.protocolVersion,
                        jsVersion: browser.jsVersion,
                    },
                    runtime,
                };
            }
            else if (name === 'storage') {
                const storage = await client.evaluate(inspectors.expression('storage'));
                summary.storage = { localKeys: number(storage.local?.count), sessionKeys: number(storage.session?.count),
                    databases: Array.isArray(storage.indexedDB?.databases) ? storage.indexedDB.databases.length : null,
                    limited: [storage.local, storage.session, storage.indexedDB].some(s => s?.status !== 'available' || s.omitted !== 0) };
                value = storage;
            }
            else {
                const module = name === 'dom' ? dom : css;
                const result = module.contract(await client.evaluate(module.expression(o.scope)));
                const rect = result.nodes[0]?.rect;
                summary[name] = { nodes: result.nodes.length, truncated: result.truncated !== false,
                    ...(name === 'css' ? { width: number(rect?.width), height: number(rect?.height) } : {}) };
                value = { ...result, scopeHash };
            }
            const file = name === 'env' ? 'environment' : name === 'storage' ? 'storage' : name + '-contract';
            if (out)
                (0, cli_common_cjs_1.write)(path.join(out, file + '.json'), 'Standalone CDP, unverified host association', value);
        }
    });
    console.log(JSON.stringify({ saved: !!out, binding: o.endpoint ? 'unverified' : 'bound', ...summary }));
}
