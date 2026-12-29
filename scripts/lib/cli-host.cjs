// Generated from cli-host.cts by TypeScript 6.0.2; source-lf-sha256=44dcbc70b7e64a4c8ec65cc69f69eb07fe2fb0280791321ec2574556719ddc8d
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.run = run;
const cli_common_cjs_1 = require("./cli-common.cjs");
const fs = require("node:fs");
const pc = require("./pc-session.cjs");
const node_crypto_1 = require("node:crypto");
const { doctor } = require('./doctor.cjs');
async function run(command, sub, args) {
    if (command === 'host' && sub === 'test-app') {
        const o = (0, cli_common_cjs_1.parse)(args, ['--target', '--user', '--apk', '--dedicated-test-app', '--out']);
        const testApp = require('./test-app.cjs');
        console.log(JSON.stringify(await testApp.declare(o)));
    }
    else if (command === 'host' && sub === 'android') {
        const o = (0, cli_common_cjs_1.parse)(args, ['--serial', '--out', '--allow-helper']);
        if (!o.serial || !o.out || o['allow-helper'] !== 'yes')
            throw (0, cli_common_cjs_1.invalid)();
        const { inspect } = require('../android-inspect.cjs');
        const { complete } = inspect(o.serial, o.out);
        console.log(JSON.stringify({ complete }));
        if (!complete)
            process.exitCode = 1;
    }
    else if (command === 'host' && sub === 'start') {
        const options = (0, cli_common_cjs_1.parse)(args, [
            '--file',
            '--chrome',
            '--port',
            '--viewport',
            '--stop-on-eof',
            '--mode',
            '--out',
            '--resources',
            '--asset',
            '--resume-from',
            '--allow-resource-update',
        ]);
        let finish;
        const ended = new Promise((resolve) => {
            finish = resolve;
        });
        const piped = options['stop-on-eof'] === 'yes';
        if (options['stop-on-eof'] !== undefined && !piped)
            throw (0, cli_common_cjs_1.invalid)();
        let stopping = false;
        const signal = () => { stopping = true; finish(); };
        // When supervised, the parent's private pipe owns this host's lifetime.
        // A normal interactive start must not stop just because stdin is closed.
        if (piped) {
            process.stdin.once('end', signal);
            process.stdin.once('close', signal);
            process.stdin.once('error', signal);
            process.stdout.once('error', signal);
            if (process.stdin.readableEnded || process.stdin.destroyed)
                signal();
            else
                process.stdin.resume();
        }
        process.once('SIGINT', signal);
        process.once('SIGTERM', signal);
        let instance;
        try {
            instance = await pc.start(options);
            instance.browser.once('close', signal);
            if (instance.isClosed() || instance.browser.exitCode !== null || instance.browser.signalCode !== null)
                signal();
            if (piped && stopping)
                return;
            console.log(JSON.stringify({
                url: instance.url,
                hostFile: instance.hostFile,
                processId: instance.record.target.processId,
                mode: instance.record.mode,
                viewport: instance.record.viewport,
                resourceFiles: instance.resourceFiles,
                missingAtReady: instance.missingAtReady,
                profileRetained: true,
            }));
            await ended;
        }
        finally {
            if (piped) {
                process.stdin.pause();
                process.stdin.off('end', signal);
                process.stdin.off('close', signal);
                process.stdin.off('error', signal);
                process.stdout.off('error', signal);
            }
            process.removeListener('SIGINT', signal);
            process.removeListener('SIGTERM', signal);
            if (instance)
                await instance.stop();
        }
    }
    else if (command === 'host' && sub === 'pages') {
        const options = (0, cli_common_cjs_1.parse)(args, ['--target']);
        if (options.host !== 'chrome')
            throw (0, cli_common_cjs_1.invalid)('INVALID_TARGET');
        console.log(JSON.stringify(await pc.pages(options['host-file']), null, 2));
    }
    else if (command === 'host' && sub === 'bind') {
        const options = (0, cli_common_cjs_1.parse)(args, ['--target', '--target-id', '--url', '--out']);
        if (options.host !== 'chrome')
            throw (0, cli_common_cjs_1.invalid)('INVALID_TARGET');
        await pc.bind(options['host-file'], options['target-id'], options.url, options.out);
        console.log('Fresh document binding saved; old effects unchanged.');
    }
    else if (command === 'host' && sub === 'inspect') {
        const options = (0, cli_common_cjs_1.parse)(args, ['--endpoint', '--out']);
        if (!options.endpoint || (options.out !== undefined && !options.out.trim()))
            throw (0, cli_common_cjs_1.invalid)();
        if (options.out && fs.existsSync(options.out))
            throw (0, cli_common_cjs_1.invalid)('OUTPUT_EXISTS');
        const list = await require('./cdp.cjs').targets(options.endpoint);
        const inventory = {
            targets: list
                .filter((t) => t?.type === 'page')
                .map((raw) => {
                const t = raw;
                return {
                    id: typeof t.id === 'string' && /^[A-Za-z0-9._:-]{1,128}$/.test(t.id) ? t.id : null,
                    standardDoLTitle: t.title === 'Degrees of Lewdity',
                    titleHash: typeof t.title === 'string' ? (0, node_crypto_1.createHash)('sha256').update(t.title).digest('hex') : null,
                    debuggerAvailable: typeof t.webSocketDebuggerUrl === 'string',
                    titleAndUrl: 'omitted',
                };
            }),
        };
        if (options.out)
            (0, cli_common_cjs_1.write)(options.out, 'caller-specified CDP target inventory; app association unverified', inventory);
        console.log(JSON.stringify({ saved: !!options.out, appAssociation: 'unverified', total: inventory.targets.length,
            pages: inventory.targets.slice(0, 10).map(({ id, debuggerAvailable }) => ({ id, debuggerAvailable })),
            truncated: inventory.targets.length > 10 }));
    }
    else if (command === 'doctor') {
        const options = (0, cli_common_cjs_1.parse)(args, ['--out', '--target', '--endpoint', '--serial', '--package']);
        if (options.out !== undefined && !options.out.trim())
            throw (0, cli_common_cjs_1.invalid)();
        if (options.out && fs.existsSync(options.out))
            throw (0, cli_common_cjs_1.invalid)('OUTPUT_EXISTS');
        if (options.host)
            throw (0, cli_common_cjs_1.invalid)('INVALID_TARGET');
        const report = await doctor(options);
        if (options.out)
            (0, cli_common_cjs_1.write)(options.out, 'environment checks', report);
        console.log(`Doctor ${report.status}; no environment repairs performed.`);
        const missing = report.checks.filter((c) => c.required && c.status !== 'available');
        if (missing.length)
            console.log('Required checks unavailable: ' + missing.map((c) => `${c.name} (${c.reason})`).join(', '));
        else if (report.status === 'partial')
            console.log(options.serial ? 'Selected device is not ready.' : 'ADB reported no ready device.');
        if (report.status === 'partial' &&
            !options.serial &&
            !options.endpoint &&
            missing.every((c) => c.name === 'adb' || c.name === 'devices'))
            console.log('PC Chrome works without ADB or an Android device. See host start --help.');
        if (report.status !== 'complete')
            process.exitCode = 1;
    }
    else if (command === 'source') {
        const options = (0, cli_common_cjs_1.parse)(args, ['--root', '--file', '--out', '--revision']);
        const { result, cleanup } = await require('./source-find-cli.cjs').run(options);
        // Only relative locations and match roles. Keep snippets, queries and absolute roots local.
        const top = result.candidates.slice(0, 5).map(({ file, line, column, basis }) => ({
            file: file.length <= 240 && !/[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069\\]/.test(file) ? file : null,
            line, column, roles: [...new Set(basis.map(b => b.role))],
        }));
        console.log(JSON.stringify({
            outcome: result.outcome, complete: result.complete, total: result.candidates.length,
            top, partialReasons: result.partialReasons, source: result.source, saved: !!options.out,
            ...(cleanup === 'retained-unknown' ? { warning: 'Temporary cleanup unconfirmed. Preserve unknown leftovers.' } : {}),
        }));
        if (!result.complete)
            process.exitCode = 2;
    }
    else if (command === 'install') {
        const options = (0, cli_common_cjs_1.parse)(args, ['--out']);
        const result = require('./install-skill.cjs').install(options.out);
        console.log('Skill files installed at ' +
            result.skillDir +
            '. Host discovery is not verified; follow docs/SKILL_INSTALL.md and verify the resolved Tools location before use.');
        if (result.stagingCleanup === 'retained-unknown')
            console.log('Temporary staging cleanup could not be confirmed; unknown leftovers were preserved. See docs/SKILL_INSTALL.md.');
    }
    else
        throw (0, cli_common_cjs_1.invalid)();
}
