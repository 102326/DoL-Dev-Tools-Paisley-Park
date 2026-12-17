// Generated from cli-audit.cts by TypeScript 6.0.2; source-lf-sha256=3e538f2822f33d2e951c98cf8fcc4320707bee21293c3f2c591f211a0be9ca32
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.run = run;
const cli_common_cjs_1 = require("./cli-common.cjs");
const pages = require("./bound-page.cjs");
const timeline = require("./timeline.cjs");
const inspectors = require("./inspectors.cjs");
const fs = require('node:fs');
const node_crypto_1 = require("node:crypto");
// Only the three local preview commands can infer test flags. Pin the same
// record for execution. ChromeHost still verifies the live profile and document.
function previewOptions(options, sheet = false) {
    if (options.host !== 'chrome' || !options['host-file'] || options.goal !== undefined || options.plan) {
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
        const options = (0, cli_common_cjs_1.parse)(args, [...cli_common_cjs_1.targetFlags, '--goal', '--out', '--test-environment', '--seconds']);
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
            '--plan',
            '--passage',
            '--widget',
            '--rules',
            '--property',
            '--model',
            '--layer-offset',
        ]);
        const mode = options.mode;
        if (!mode || !options.out)
            throw (0, cli_common_cjs_1.invalid)('INVALID_SELECTION');
        if (fs.existsSync(options.out))
            throw (0, cli_common_cjs_1.invalid)('OUTPUT_EXISTS');
        const requireOnly = (fields, target = true) => {
            const allowed = [
                'out',
                'mode',
                ...fields,
                ...(target ? ['host', 'host-file', 'serial', 'package', 'webview-socket', 'target-id', 'endpoint'] : []),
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
        if (mode === 'overlay') {
            requireOnly(['input', 'minimum-css-px'], false);
            require('./hitbox-overlay.cjs').write(options.input, options.out, options['minimum-css-px'] === undefined ? 44 : Number(options['minimum-css-px']));
            return;
        }
        if (mode === 'contact-sheet') {
            requireOnly(['test-environment', 'exclusive-metrics', 'plan']);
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
            const data = await pages.inspect(options, (c) => require('./performance-series.cjs').web(c, {
                detached: options.detached === 'yes',
            }));
            (0, cli_common_cjs_1.write)(options.out, 'CDP memory observations', data);
            if (data.status !== 'available' ||
                data.cleanupWarning ||
                (options.detached && data.detachedNodes?.status !== 'available'))
                process.exitCode = 1;
            return;
        }
        const timed = mode === 'timeline';
        requireOnly(timed ? ['scope', 'milliseconds', 'observer-instrumentation'] : ['scope']);
        if ((!timed && !inspectors.domModes.includes(mode)) ||
            (options['observer-instrumentation'] !== undefined && options['observer-instrumentation'] !== 'yes'))
            throw (0, cli_common_cjs_1.invalid)('INVALID_SELECTION');
        const scope = options.scope ?? 'body', duration = Number(options.milliseconds ?? 1000);
        if (options.endpoint !== undefined && options['observer-instrumentation'] === 'yes')
            throw (0, cli_common_cjs_1.invalid)('INVALID_TARGET');
        const source = timed
            ? timeline.expression(scope, duration, options['observer-instrumentation'] === 'yes')
            : inspectors.expression(mode, scope);
        const data = await pages.inspect(options, (c) => c.evaluate(source), duration + 10000);
        (0, cli_common_cjs_1.write)(options.out, mode + ' inspection', {
            ...data,
            scopeHash: (0, node_crypto_1.createHash)('sha256').update(scope).digest('hex'),
        });
        if ((data?.capabilities?.cleanupConflicts ?? 0) > 0)
            process.exitCode = 1;
    }
    else
        throw (0, cli_common_cjs_1.invalid)();
}
