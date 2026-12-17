// Generated from cli-host.cts by TypeScript 6.0.2; source-lf-sha256=6f7b419a726875d05a6a2257fd201cefc9beb64a7798d2d64e45cf69129df6c8
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.run = run;
const cli_common_cjs_1 = require("./cli-common.cjs");
const fs = require("node:fs");
const pc = require("./pc-session.cjs");
const node_crypto_1 = require("node:crypto");
const { doctor } = require('./doctor.cjs');
async function run(command, sub, args) {
    if (command === 'host' && sub === 'android') {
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
            '--mode',
            '--out',
            '--resources',
            '--resume-from',
            '--allow-resource-update',
        ]);
        let finish;
        const ended = new Promise((resolve) => {
            finish = resolve;
        });
        const signal = () => finish();
        process.once('SIGINT', signal);
        process.once('SIGTERM', signal);
        let instance;
        try {
            instance = await pc.start(options);
            instance.browser.once('close', signal);
            if (instance.isClosed() || instance.browser.exitCode !== null || instance.browser.signalCode !== null)
                signal();
            console.log(JSON.stringify({
                url: instance.url,
                hostFile: instance.hostFile,
                processId: instance.record.target.processId,
                mode: instance.record.mode,
                profileRetained: true,
            }));
            await ended;
        }
        finally {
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
        if (!options.endpoint || !options.out || fs.existsSync(options.out))
            throw new Error('Provide endpoint and new output');
        const list = await require('./cdp.cjs').targets(options.endpoint);
        (0, cli_common_cjs_1.write)(options.out, 'caller-specified CDP target inventory; app association unverified', {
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
        });
        console.log('Target inventory saved; select an explicit ID when the default game title is ambiguous.');
    }
    else if (command === 'doctor') {
        const options = (0, cli_common_cjs_1.parse)(args, ['--out', '--target', '--endpoint', '--serial', '--package']);
        if (!options.out)
            throw new Error('Provide a new --out file');
        if (fs.existsSync(options.out))
            throw Object.assign(Error('Output exists'), { code: 'OUTPUT_EXISTS' });
        if (options.host)
            throw (0, cli_common_cjs_1.invalid)('INVALID_TARGET');
        const report = await doctor(options);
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
        console.log(`Source lookup ${result.outcome}; ${result.candidates.length} candidates. Output stays local and may contain private source.`);
        if (cleanup !== 'completed')
            console.log('Temporary cleanup unconfirmed; preserve unknown leftovers.');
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
