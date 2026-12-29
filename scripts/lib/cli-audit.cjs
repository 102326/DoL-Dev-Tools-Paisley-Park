// Generated from cli-audit.cts by TypeScript 6.0.2; source-lf-sha256=b729d9ac7e7ad7cf38f4327e2fedac19c595caf70d6028e629dfe89aff9b02d8
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.run = run;
const cli_common_cjs_1 = require("./cli-common.cjs");
const pages = require("./bound-page.cjs");
const timeline = require("./timeline.cjs");
const inspectors = require("./inspectors.cjs");
const fs = require('node:fs');
const node_crypto_1 = require("node:crypto");
// Keep raw nodes and page strings out of the terminal, even for a very large scope.
function inspectionSummary(mode, raw) {
    if (raw === 'selector')
        throw (0, cli_common_cjs_1.invalid)('AUDIT_SCOPE_INVALID');
    if (raw === 'missing')
        throw (0, cli_common_cjs_1.invalid)('AUDIT_SCOPE_MISSING');
    if (raw === 'ambiguous')
        throw (0, cli_common_cjs_1.invalid)('AUDIT_SCOPE_AMBIGUOUS');
    const data = raw;
    if (data?.source !== mode || data.schemaVersion !== 1)
        throw (0, cli_common_cjs_1.invalid)('AUDIT_RESULT');
    if (mode === 'selector-health') {
        if (!Number.isSafeInteger(data.count) || !Array.isArray(data.fragilityReasons))
            throw (0, cli_common_cjs_1.invalid)('AUDIT_RESULT');
        return { mode, count: data.count, unique: data.count === 1, fragilityHints: data.fragilityReasons.length };
    }
    const { nodes, truncated } = data;
    if (!Array.isArray(nodes) || !nodes.length || nodes.length > 200 || typeof truncated !== 'boolean')
        throw (0, cli_common_cjs_1.invalid)('AUDIT_RESULT');
    const base = { mode, nodes: nodes.length, truncated };
    switch (mode) {
        case 'hitboxes': {
            const controls = nodes.filter(n => n.semanticControl === true);
            const misses = controls.filter(n => n.centerHitWithinNode === false);
            return {
                ...base, centerHit: typeof nodes[0].centerHitWithinNode === 'boolean' ? nodes[0].centerHitWithinNode : null,
                controls: controls.length, centerMiss: misses.length,
                unknown: controls.filter(n => typeof n.centerHitWithinNode !== 'boolean').length,
                firstMisses: misses.slice(0, 5).map(n => typeof n.address === 'string' && /^0(?:\/\d{1,8}){0,8}$/.test(n.address) ? n.address : null),
            };
        }
        case 'accessibility':
            return { ...base, focusable: nodes.filter(n => n.focusable).length,
                focusableWithoutLabelHint: nodes.filter(n => n.focusable && !n.labelPresent).length };
        case 'overlays':
            return { ...base, stackingHints: nodes.filter(n => Array.isArray(n.stackingContextReasons) && n.stackingContextReasons.length).length };
        case 'scroll':
            return { ...base, scrollable: nodes.filter(n => n.scrollable).length };
        default:
            return { ...base, attribution: 'unknown' };
    }
}
// Only the three local preview commands can infer test flags. Pin the same
// record for execution. ChromeHost still verifies the live profile and document.
function previewOptions(options, sheet = false) {
    if (options.host !== 'chrome' || !options['host-file'] || options.plan) {
        return options;
    }
    if (options['test-environment'] !== undefined && (!sheet || options['exclusive-metrics'] !== undefined)) {
        return options;
    }
    const hosts = require('./host-options.cjs');
    let record;
    try {
        record = hosts.chrome(options);
    }
    catch {
        throw (0, cli_common_cjs_1.invalid)('TEST_ONLY');
    }
    return {
        'test-environment': 'yes',
        ...(sheet ? { 'exclusive-metrics': 'yes' } : {}),
        ...options,
        chromeRecord: record,
    };
}
async function run(command, sub, args) {
    if (command === 'star' && sub === 'watch') {
        const options = (0, cli_common_cjs_1.parse)(args, [...cli_common_cjs_1.targetFlags, '--out', '--test-environment', '--seconds']);
        const watch = require('./watch.cjs');
        const result = await watch.run(previewOptions(options), (status) => console.log(JSON.stringify(status)));
        console.log(JSON.stringify(result));
        if (result.status === 'captured')
            process.exitCode = 2;
    }
    else if (command === 'inject') {
        const options = (0, cli_common_cjs_1.parse)(args, [
            ...cli_common_cjs_1.targetFlags,
            '--css',
            '--asset',
            '--token',
            '--revert',
            '--watch',
            '--out',
            '--test-environment',
        ]);
        const preview = require('./preview.cjs');
        console.log(JSON.stringify(await preview.run(previewOptions(options), (progress) => console.log(JSON.stringify(progress)))));
    }
    else if (command === 'audit') {
        const options = (0, cli_common_cjs_1.parse)(args, [
            ...cli_common_cjs_1.targetFlags,
            '--mode',
            '--endpoint',
            '--scope',
            '--out',
            '--input',
            '--minimum-css-px',
            '--detached',
            '--milliseconds',
            '--observer-instrumentation',
            '--file',
            '--test-environment',
            '--exclusive-metrics',
            '--renderer',
            '--plan',
            '--passage',
            '--widget',
            '--rules',
            '--property',
            '--model',
            '--layer-offset',
        ]);
        const mode = options.mode;
        if (!mode || (options.out !== undefined && !options.out.trim()))
            throw (0, cli_common_cjs_1.invalid)('INVALID_SELECTION');
        if (options.out && fs.existsSync(options.out))
            throw (0, cli_common_cjs_1.invalid)('OUTPUT_EXISTS');
        const requireOnly = (fields, target = true) => {
            const allowed = [
                'out',
                'mode',
                ...fields,
                ...(target ? ['host', 'host-file', 'test-app', 'serial', 'package', 'webview-socket', 'target-id', 'endpoint'] : []),
            ];
            if (Object.keys(options).some((k) => !allowed.includes(k)))
                throw (0, cli_common_cjs_1.invalid)();
        };
        if (mode === 'canvas') {
            requireOnly([
                'scope',
                'model',
                'layer-offset',
                'observer-instrumentation',
                'test-environment',
                'milliseconds',
            ]);
            const trace = require('./canvas-audit.cjs');
            const result = await trace.run(options, (data) => console.log(JSON.stringify(data)));
            console.log(JSON.stringify(result));
            if (result.status !== 'observed')
                process.exitCode = result.status === 'partial' ? 2 : 1;
            return;
        }
        if (mode === 'patch' || mode === 'cascade') {
            if (options.endpoint !== undefined)
                throw (0, cli_common_cjs_1.invalid)('INVALID_TARGET');
            requireOnly(mode === 'patch' ? ['passage', 'widget', 'rules', 'input', 'file'] : ['scope', 'property'], mode === 'cascade' || (options.input === undefined && options.file === undefined));
            const audit = require('./patch-audit.cjs');
            const result = await audit[mode](options);
            console.log(JSON.stringify(result));
            if (result.status === 'partial')
                process.exitCode = 2;
            return;
        }
        const timed = mode === 'timeline';
        const instant = inspectors.domModes.includes(mode);
        if (!options.out && !instant && mode !== 'leak')
            throw (0, cli_common_cjs_1.invalid)('INVALID_SELECTION');
        if (mode === 'overlay') {
            requireOnly(['input', 'minimum-css-px'], false);
            require('./hitbox-overlay.cjs').write(options.input, options.out, options['minimum-css-px'] === undefined ? 44 : Number(options['minimum-css-px']));
            return;
        }
        if (mode === 'contact-sheet') {
            requireOnly(['test-environment', 'exclusive-metrics', 'renderer', 'plan']);
            if (options.endpoint !== undefined)
                throw (0, cli_common_cjs_1.invalid)('INVALID_TARGET');
            const contact = require('./contact-sheet.cjs');
            console.log(JSON.stringify(contact.summary(await contact.run(previewOptions(options, true)))));
            return;
        }
        if (mode === 'viewport') {
            requireOnly(['file', 'test-environment', 'exclusive-metrics', 'plan']);
            if (!options.file ||
                options.endpoint ||
                ['test-environment', 'exclusive-metrics'].some((k) => options[k] !== undefined && options[k] !== 'yes'))
                throw (0, cli_common_cjs_1.invalid)();
            const vp = require('./viewport.cjs'), plan = vp.read(options.file);
            const settings = {
                out: options.out,
                plan: options.plan,
                testEnvironment: options['test-environment'] === 'yes',
                exclusiveMetrics: options['exclusive-metrics'] === 'yes',
            };
            if (!options.plan && (!settings.testEnvironment || !settings.exclusiveMetrics))
                throw (0, cli_common_cjs_1.invalid)();
            const result = options.plan
                ? await vp.run(settings, plan)
                : await pages.use(options, (page) => vp.run(settings, plan, { bound: page }), { allowMetrics: true });
            console.log('Viewport matrix ' + result.status + '. Check cleanup and observed dimensions.');
            if (!['planned', 'complete'].includes(result.status))
                process.exitCode = 1;
            return;
        }
        if (mode === 'leak') {
            requireOnly(['detached']);
            if (options.detached !== undefined && options.detached !== 'yes')
                throw (0, cli_common_cjs_1.invalid)();
            if (options.detached && !options.out)
                throw (0, cli_common_cjs_1.invalid)('OUTPUT_REQUIRED');
            const data = await pages.inspect(options, (c) => require('./performance-series.cjs').web(c, {
                detached: options.detached === 'yes',
            }));
            if (options.out)
                (0, cli_common_cjs_1.write)(options.out, 'CDP memory observations', data);
            console.log(JSON.stringify({
                saved: !!options.out, status: data.status, heapBytes: data.metrics.JSHeapUsedSize ?? null,
                nodes: data.nodes ?? data.metrics.Nodes ?? null,
                listeners: data.jsEventListeners ?? data.metrics.JSEventListeners ?? null,
                ...(typeof data.detachedNodes === 'object' ? { detached: data.detachedNodes.status } : {}),
                cleanupWarning: !!data.cleanupWarning, leakDiagnosis: data.leakDiagnosis,
            }));
            if (data.status !== 'available' ||
                data.cleanupWarning ||
                (options.detached && data.detachedNodes?.status !== 'available'))
                process.exitCode = 1;
            return;
        }
        requireOnly(timed ? ['scope', 'milliseconds', 'observer-instrumentation'] : ['scope']);
        if ((!timed && !instant) ||
            (options['observer-instrumentation'] !== undefined && options['observer-instrumentation'] !== 'yes'))
            throw (0, cli_common_cjs_1.invalid)('INVALID_SELECTION');
        const scope = options.scope ?? 'body', duration = Number(options.milliseconds ?? 1000);
        if (options.endpoint !== undefined && options['observer-instrumentation'] === 'yes')
            throw (0, cli_common_cjs_1.invalid)('INVALID_TARGET');
        if (instant && (typeof scope !== 'string' || !scope.trim() || scope.length > 256))
            throw (0, cli_common_cjs_1.invalid)('AUDIT_SCOPE_INVALID');
        const source = timed
            ? timeline.expression(scope, duration, options['observer-instrumentation'] === 'yes')
            : inspectors.expression(mode, scope, true);
        const data = await pages.inspect(options, (c) => c.evaluate(source), duration + 10000);
        const summary = instant ? inspectionSummary(mode, data) : undefined;
        if (options.out)
            (0, cli_common_cjs_1.write)(options.out, mode + ' inspection', {
                ...data,
                scopeHash: (0, node_crypto_1.createHash)('sha256').update(scope).digest('hex'),
            });
        if (summary)
            console.log(JSON.stringify({ ...summary, saved: !!options.out }));
        if ((data?.capabilities?.cleanupConflicts ?? 0) > 0)
            process.exitCode = 1;
    }
    else
        throw (0, cli_common_cjs_1.invalid)();
}
