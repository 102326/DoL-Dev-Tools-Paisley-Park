// Generated from cli-play.cts by TypeScript 6.0.2; source-lf-sha256=e379f1e095eccbb9153f8d360fc8bb4d613f31b3ba3685bd0c83f77e6f6a7afa
"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.run = run;
const cli_common_cjs_1 = require("./cli-common.cjs");
const pages = require("./bound-page.cjs");
const state = require("./state-diff.cjs");
const pc = require("./pc-session.cjs");
const brief = __importStar(require("./play-summary.cjs"));
const fs = require("node:fs");
const path = require("node:path");
async function run(sub, args) {
    if (sub === 'session') {
        const live = require('./play-session.cjs');
        return live.run((0, cli_common_cjs_1.parse)(args, [...cli_common_cjs_1.targetFlags, '--test-environment', '--task', '--round', '--delivery']));
    }
    if (sub === 'history') {
        const tasks = require('./play-task.cjs');
        return tasks.print((0, cli_common_cjs_1.parse)(args, ['--task', '--segment', '--format', '--current', '--paths', '--summary', '--also', ...cli_common_cjs_1.targetFlags]));
    }
    if (sub === 'compare') {
        const replay = require('./play-compare.cjs');
        return replay.compare((0, cli_common_cjs_1.parse)(args, ['--before', '--after', '--out', '--format']));
    }
    if (sub === 'fixture') {
        const fixture = require('./fixture.cjs');
        return fixture.run(args);
    }
    if (sub === 'observe') {
        const options = (0, cli_common_cjs_1.parse)(args, [...cli_common_cjs_1.targetFlags, '--out', '--gameplay', '--format', '--run', '--screenshot']);
        if (options.run !== undefined) {
            const fixture = require('./fixture.cjs');
            return fixture.observe(options);
        }
        if (options.screenshot !== undefined)
            throw (0, cli_common_cjs_1.invalid)();
        if ((options.host !== undefined && options.host !== 'chrome') ||
            (options.host === undefined && options['host-file'] !== undefined))
            throw Object.assign(Error('Invalid host'), { code: 'PC_INPUT_INVALID' });
        options.targetId = options['target-id'];
        options.webviewSocket = options['webview-socket'];
        if (options.gameplay !== undefined && options.gameplay !== 'yes')
            throw Error('Invalid gameplay view');
        options.gameplay = options.gameplay === 'yes';
        options.inspectControls = true;
        if (options.format !== undefined && !['json', 'text'].includes(options.format))
            throw (0, cli_common_cjs_1.invalid)();
        const site = require('./play-observe.cjs');
        if (options.out !== undefined && !options.out.trim())
            throw (0, cli_common_cjs_1.invalid)('OUTPUT_REQUIRED');
        if (!options.out) {
            if (options.gameplay)
                throw (0, cli_common_cjs_1.invalid)('OUTPUT_REQUIRED');
            const observed = await pages.use(options, async (page) => site.project(await page.evaluate(site.expression(true))));
            console.log(options.format === 'text' ? brief.observe(observed) : JSON.stringify({
                saved: false, status: 'observed', domAgrees: observed.domAgrees,
                blockingSurface: observed.blockingSurface, originalStateReadable: observed.originalStateReadable,
                controls: observed.controls,
            }));
            return;
        }
        const report = await site.observe(options);
        const flag = (value) => typeof value === 'boolean' ? value : null;
        if (options.format === 'text' && !options.gameplay) {
            if (report.status === 'observed' && report.observation)
                console.log(brief.observe(report.observation));
            else {
                console.log('观察未完成，请核对 semantic.json。');
                process.exitCode = 1;
            }
            return;
        }
        if (options.format === 'text' && report.status === 'observed' && report.gameplay) {
            const clean = (s) => s.replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, ' ').trim();
            const scene = report.gameplay;
            console.log(`位置  ${clean(scene.passage || '未知')}  ·  中心命中仅供观察`);
            for (const c of scene.choices ?? []) {
                console.log([clean(c.label), c.region, c.centerHit.status, c.centerHit.by, c.inert && 'inert']
                    .filter(Boolean).join('  '));
            }
            if (scene.choicesTruncated)
                console.log('仅列出部分控件。');
            return;
        }
        console.log(JSON.stringify({
            saved: true, status: report.status, domAgrees: flag(report.observation?.domAgrees),
            blockingSurface: flag(report.observation?.blockingSurface),
            originalStateReadable: flag(report.observation?.originalStateReadable),
            controls: report.gameplay?.controls ?? report.observation?.controls,
            ...(report.gameplay ? { choices: report.gameplay.choices?.length,
                choicesTruncated: flag(report.gameplay.choicesTruncated),
                narrativeTruncated: flag(report.gameplay.narrativeTruncated) } : {}),
            evidence: 'semantic.json',
        }));
        if (report.status !== 'observed')
            process.exitCode = 1;
    }
    else if (sub === 'matrix') {
        const options = (0, cli_common_cjs_1.parse)(args, ['--file', '--out', '--plan', '--test-environment']);
        if (!options.file || (options['test-environment'] !== undefined && options['test-environment'] !== 'yes'))
            throw Error('Invalid matrix options');
        options.testEnvironment = options['test-environment'] === 'yes';
        const matrix = require('./matrix.cjs');
        const result = await matrix.run(options, matrix.read(options.file));
        console.log(`Selected matrix ${result.status}; labels do not prove configuration or device equivalence.`);
        if (!['complete', 'planned'].includes(result.status))
            process.exitCode = 1;
    }
    else if (sub === 'record') {
        const options = (0, cli_common_cjs_1.parse)(args, [...cli_common_cjs_1.targetFlags, '--scope', '--milliseconds', '--out']);
        if (!options.out || fs.existsSync(options.out))
            throw Error('Provide endpoint and new recorder output');
        const recorder = require('./recorder.cjs'), duration = Number(options.milliseconds ?? 1000);
        const source = recorder.expression(options.scope, duration);
        const data = await pages.use({ ...options, recording: true }, (c) => c.evaluate(source), { connectTimeoutMs: duration + 5000 });
        (0, cli_common_cjs_1.write)(options.out, 'bounded WebView manual recorder; native actions and input content omitted', {
            recording: data,
            candidate: recorder.candidate(data, options.scope),
        });
        console.log('Review-required candidates saved; input placeholders cannot be executed as Journey steps.');
        if (data.cleanupConflicts > 0)
            process.exitCode = 1;
    }
    else if (sub === 'action' || sub === 'journey') {
        const options = (0, cli_common_cjs_1.parse)(args, [
            '--file',
            '--target',
            '--probe',
            '--scope',
            '--out',
            '--plan',
            '--state-diff',
            '--task', '--round', '--delivery',
            '--observe-ms',
            '--format',
            '--paths',
            '--ignore',
            '--show-strings',
            '--test-app',
            '--test-environment',
            '--target-id',
            '--webview-socket',
        ]);
        if ((options.host !== undefined && options.host !== 'chrome') ||
            (options.host === undefined && options['host-file'] !== undefined))
            throw Error('Invalid host options');
        if (!options.file || (options['test-environment'] !== undefined && options['test-environment'] !== 'yes'))
            throw Error('Invalid execution options');
        options.testEnvironment = options['test-environment'] === 'yes';
        options.targetId = options['target-id'];
        options.webviewSocket = options['webview-socket'];
        if (options['state-diff'] === 'yes')
            options.stateSelection = state.selection(options);
        else if (['state-diff', 'paths', 'ignore', 'show-strings'].some((key) => options[key] !== undefined))
            throw (0, cli_common_cjs_1.invalid)();
        if (options.format !== undefined && options.format !== 'text')
            throw (0, cli_common_cjs_1.invalid)();
        const text = options.format === 'text';
        if (options['observe-ms'] !== undefined && (options.host !== 'chrome' || sub !== 'action' || options.plan))
            throw (0, cli_common_cjs_1.invalid)();
        const tasks = require('./play-task.cjs');
        if (options.task === undefined && (options.round !== undefined || options.delivery !== undefined) ||
            options.task !== undefined && (options.out !== undefined || options.plan || !options.testEnvironment ||
                options.probe !== undefined || options.scope !== undefined || options['observe-ms'] !== undefined))
            throw (0, cli_common_cjs_1.invalid)('PLAY_TASK_OPTIONS');
        if (options.task !== undefined && !options.host && !options.serial)
            tasks.fromTask(options);
        if (options.host === 'chrome' && sub === 'action' && !options.plan && options.task === undefined) {
            if (options.targetId || options.webviewSocket)
                throw (0, cli_common_cjs_1.invalid)('INVALID_TARGET');
            // Resolve the reviewed action file from the caller's project, just like
            // Journey. The host still requires absolute, bounded inputs.
            const report = await tasks.exclusive(options, () => pc.capture({ ...options, file: path.resolve(options.file) }, true, text ? partial => console.error(brief.action(partial)) : undefined));
            console.log(text ? brief.action(report) : JSON.stringify({
                status: report.status,
                input: report.input,
                businessOutcome: report.businessOutcome,
                automaticReplay: false,
                observation: report.observation,
                diff: report.diff,
                stateDiff: report.stateDiff,
            }));
            if ((report.stateDiff && !report.stateDiff.complete) ||
                (report.observation && report.observation.status !== 'observed'))
                process.exitCode = 2;
            return;
        }
        if (options.probe !== undefined || options.scope !== undefined)
            throw (0, cli_common_cjs_1.invalid)();
        const journey = require('./journey.cjs'), loaded = journey.read(options.file, sub === 'action');
        const report = await tasks.exclusive(options, async () => {
            if (options.task === undefined)
                return journey.run({ ...options, observeWebSteps: true }, loaded);
            const plan = journey.validate(loaded.plan);
            if (options.host !== 'chrome' && plan.steps.some(s => s.type !== 'wait' && s.type !== 'checkpoint')) {
                require('./test-app.cjs').declaration(options);
            }
            const taskLog = await tasks.begin(options, plan.steps.length);
            try {
                return await journey.run({ ...options, observeWebSteps: true, out: taskLog.out, taskLog }, loaded);
            }
            finally {
                taskLog.close();
            }
        });
        if (report.targetError)
            throw (0, cli_common_cjs_1.invalid)(String(report.targetError));
        const step = report.steps[0];
        if (text)
            console.log((report.segment ? '片段 ' + report.segment + ' · 起始步骤 ' + report.firstStep + '\n' : '') + brief.sequence(report));
        else if (report.segment)
            console.log(JSON.stringify({ status: report.status, segment: report.segment, firstStep: report.firstStep,
                steps: report.steps.length, completed: report.steps.filter(s => s.status === 'completed').length,
                last: report.steps.at(-1)?.dispatch, page: report.steps.at(-1)?.page, diagnostic: report.steps.at(-1)?.diagnostic,
                automaticReplay: false, businessResult: 'not-inferred' }));
        else if (sub === 'action' && step?.diff) {
            console.log(JSON.stringify({ status: report.status, diff: step.diff, stateDiff: step.stateDiff,
                businessOutcome: 'not-inferred', automaticReplay: false }));
        }
        else
            console.log(`Journey ${report.status}; inspect local manifest and checkpoints.`);
        if (!['planned', 'complete'].includes(report.status))
            process.exitCode = 1;
    }
    else
        throw (0, cli_common_cjs_1.invalid)();
}
