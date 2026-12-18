// Generated from doctor.cts by TypeScript 6.0.2; source-lf-sha256=4914d72c243223a24443e0a15e90d16bf0c79435e8650ced75aa1ded1d2597b7
"use strict";
const fs = require('node:fs');
const path = require('node:path');
const { promisify } = require('node:util');
const { execFile } = require('node:child_process');
const { connect } = require('./cdp.cjs');
const { redact } = require('./privacy.cjs');
const { version } = require('../../package.json');
const exec = promisify(execFile);
async function doctor(options, run = exec) {
    if (options.serial && !/^[\w.:-]{1,128}$/.test(options.serial))
        throw new Error('Invalid serial');
    if (options.package && (!options.serial || !/^[A-Za-z][A-Za-z0-9_]*(?:\.[A-Za-z][A-Za-z0-9_]*)+$/.test(options.package)))
        throw new Error('Package check requires explicit serial and valid package');
    const checks = [];
    async function check(name, fn, required = false) {
        const start = Date.now(), entry = { name, required, status: 'unavailable' };
        checks.push(entry);
        try {
            entry.data = redact(await fn());
            entry.status = 'available';
        }
        catch (error) {
            entry.reason = ['ENOENT', 'EACCES'].includes(error?.code) ? error.code : 'check-failed';
        }
        entry.durationMs = Date.now() - start;
    }
    const command = async (exe, args) => (await run(exe, args, { encoding: 'utf8', timeout: 3000, maxBuffer: 1024 * 1024, windowsHide: true })).stdout || '';
    const adb = (...args) => command(process.env.DOL_ADB || 'adb', [...(options.serial ? ['-s', options.serial] : []), ...args]);
    await check('node', async () => {
        const [major] = process.versions.node.split('.').map(Number);
        if (major < 26)
            throw new Error('Unsupported Node version');
        return { version: process.versions.node, supported: true };
    }, true);
    const tools = [
        ['python', process.env.DOL_PYTHON || 'python', ['--version']],
        ['adb', process.env.DOL_ADB || 'adb', ['version']],
        ['android-cli', process.env.DOL_ANDROID_CLI || 'android', ['--no-metrics', '--version']],
        ['scrcpy', process.env.DOL_SCRCPY || 'scrcpy', ['--version']],
    ];
    for (const [name, exe, args] of tools)
        await check(name, async () => {
            const output = await command(exe, args);
            const detected = output.match(/\b\d+\.\d+(?:\.\d+)?\b/)?.[0];
            if (!detected)
                throw new Error('Version unavailable');
            return { version: detected };
        }, name === 'adb');
    let selected = false, connected = 0;
    await check('devices', async () => {
        const output = await adb('devices');
        const rows = output.split(/\r?\n/).map(line => line.trim().split(/\s+/)).filter(row => row.length >= 2 && ['device', 'offline', 'unauthorized'].includes(row[1]));
        selected = !!options.serial && rows.some(row => row[0] === options.serial && row[1] === 'device');
        connected = rows.filter(row => row[1] === 'device').length;
        return { connected, unavailable: rows.filter(row => row[1] !== 'device').length,
            multipleDevices: rows.length > 1, explicitSerial: !!options.serial, selectedDeviceReady: selected, serials: 'omitted' };
    }, true);
    let pid = null;
    if (selected && options.package) {
        await check('package', async () => {
            const output = await adb('shell', 'dumpsys', 'package', options.package);
            const versionName = output.match(/versionName=([^\s]+)/)?.[1];
            if (!versionName)
                throw new Error('Package unavailable');
            return { package: options.package, versionName };
        }, true);
        await check('app-process', async () => {
            const value = (await adb('shell', 'pidof', options.package)).trim();
            if (!/^\d+$/.test(value))
                throw new Error('Expected one app process');
            pid = value;
            return { uniqueRunningProcess: true };
        });
        await check('webview-socket', async () => {
            const sockets = (await adb('shell', 'cat', '/proc/net/unix')).split('\n');
            const count = pid ? ['webview_devtools_remote_', 'browser_webview_devtools_remote_'].filter(prefix => sockets.some(line => line.trim().endsWith(`@${prefix}${pid}`))).length : 0;
            if (!count)
                throw new Error('Socket unavailable');
            return { supportedAppSocket: true, socketCount: count, forwardingCreated: false };
        });
        await check('run-as', async () => { await adb('shell', 'run-as', options.package, 'id'); return { available: true, privateDataRead: false }; });
    }
    if (selected) {
        await check('webview-provider', async () => {
            const data = require('./environment.cjs').provider(await adb('shell', 'dumpsys', 'webviewupdate'));
            if (data.collectorStatus)
                throw new Error('Provider unavailable');
            return data;
        });
        await check('perfetto', async () => { await adb('shell', 'which', 'perfetto'); return { installed: true, traceStarted: false }; });
        await check('forwards', async () => {
            const output = await adb('forward', '--list');
            return { selectedDeviceForwardCount: output.split('\n').filter(line => line.startsWith(`${options.serial} `)).length, addresses: 'omitted' };
        });
    }
    if (options.endpoint)
        await check('cdp', async () => {
            const client = await connect(options.endpoint, 3000);
            try {
                const data = await client.send('Browser.getVersion');
                return { product: data.product, appAssociation: 'caller-provided; unverified' };
            }
            finally {
                client.close();
            }
        });
    const out = options.out;
    if (out)
        await check('output-parent', async () => { fs.accessSync(path.dirname(path.resolve(out)), fs.constants.W_OK); return { writablePermissionCheck: true, fileCreationTested: false }; }, true);
    return { schemaVersion: 1, toolVersion: version, capturedAt: new Date().toISOString(), source: 'environment checks',
        status: checks.some(c => c.required && c.status !== 'available') || !connected || (options.serial && !selected) ? 'partial' : 'complete',
        checks, chromeInspect: 'chrome://inspect/#devices', repairedEnvironment: false };
}
const doctorAPI = { doctor };
module.exports = doctorAPI;
