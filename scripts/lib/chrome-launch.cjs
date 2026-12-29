// Generated from chrome-launch.cts by TypeScript 6.0.2; source-lf-sha256=9a65d2a43cf0367396a83487c8ee5b70e1b1fda7e5212e3820e422e593ddb097
"use strict";
'use strict';
// Owned-browser startup adapted from the MIT ACT4 host, fixed history 52a8893.
const fs = require('node:fs'), path = require('node:path'), { spawn } = require('node:child_process'), { createHash } = require('node:crypto');
const { targets } = require('./cdp.cjs'), { ChromeHost } = require('./chrome-host.cjs');
const pause = (ms) => new Promise(r => setTimeout(r, ms));
function fail(code) { return Object.assign(Error(code), { code }); }
function pcCleanup(errors) { return Object.assign(new AggregateError(errors, 'Owned PC cleanup unconfirmed', { cause: errors[0] }), { code: 'PC_CLEANUP_UNCONFIRMED' }); }
function portStamp(file) {
    const s = fs.statSync(file, { bigint: true, throwIfNoEntry: false });
    return s && [s.ino, s.size, s.mtimeNs, s.ctimeNs].join(':');
}
function portContents(file, previous) {
    // Opening the previous session's file in a poll can block Chrome's writer
    // on Windows. Metadata only gates the read; it never authenticates a target.
    try {
        const current = portStamp(file);
        if (current && current !== previous)
            return fs.readFileSync(file, 'utf8');
    }
    catch (error) {
        const code = error?.code;
        if (code !== 'ENOENT' && code !== 'EBUSY')
            throw error;
    }
}
// Refuse legacy or hand-written records pointing at another profile. This
// guards against mistakes, not a malicious local user with write access.
function isolated(profile, id) {
    const file = path.join(profile, '.ge-test-profile');
    try {
        const stat = fs.lstatSync(file);
        if (typeof id === 'string' && /^[a-f0-9]{32}$/.test(id) && stat.isFile() && stat.size === 32 &&
            fs.readFileSync(file, 'utf8') === id && fs.realpathSync(profile) === profile)
            return id;
    }
    catch { /* Return one stable error without leaking the profile path. */ }
    throw fail('PC_TEST_PROFILE_REQUIRED');
}
// Set metrics before the first project script. Only the empty start page can
// navigate, once, to the exact host URL. Never re-use an existing profile here.
async function enterProject(owner, url, viewport) {
    const { width, height, setupUrl } = viewport;
    if (owner.binding?.url !== setupUrl || !owner.client)
        throw fail('PC_VIEWPORT_UNCONFIRMED');
    await owner.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
    await measure(owner, viewport);
    const nav = await owner.client.send('Page.navigate', { url, frameId: owner.binding.frameId });
    if (!nav.loaderId || nav.frameId !== owner.binding.frameId || nav.errorText || nav.isDownload)
        throw fail('PC_VIEWPORT_UNCONFIRMED');
    const until = Date.now() + 10000;
    do {
        const seen = await owner.client.send('Page.getFrameTree');
        const frame = seen.frameTree?.frame;
        if (frame?.id !== nav.frameId)
            break;
        if (frame.loaderId === nav.loaderId && frame.url === url)
            return nav;
        if (frame.loaderId !== owner.binding.loaderId)
            break;
        await pause(30);
    } while (Date.now() < until);
    throw fail('PC_VIEWPORT_UNCONFIRMED');
}
async function measure(host, viewport) {
    const size = await host.evaluate('[innerWidth,innerHeight,devicePixelRatio]');
    if (!Array.isArray(size) || size[0] !== viewport.width || size[1] !== viewport.height || size[2] !== 1)
        throw fail('PC_VIEWPORT_UNCONFIRMED');
}
async function launch(options) {
    if (!options.out || !path.isAbsolute(options.executable || '') || !fs.statSync(options.executable).isFile() || !['visible', 'headless'].includes(options.mode))
        throw fail('PC_LAUNCH_INVALID');
    const url = new URL(options.url);
    if (url.protocol !== 'http:' || url.hostname !== '127.0.0.1' || !url.port || url.username || url.password || url.hash)
        throw fail('PC_LAUNCH_INVALID');
    const initial = options.viewport?.setupUrl ?? url.href;
    if (options.viewport && (options.resume || !initial.startsWith(url.origin + '/') || new URL(initial).origin !== url.origin ||
        !/^\/ge-start-[a-f0-9-]{36}\.html$/.test(initial.slice(url.origin.length)) ||
        [options.viewport.width, options.viewport.height].some(v => !Number.isInteger(v) || v < 240 || v > 2560)))
        throw fail('PC_VIEWPORT_INVALID');
    const output = path.resolve(options.out);
    fs.mkdirSync(output, { mode: 0o700 });
    let profile = path.join(output, 'browser-profile');
    if (options.resume) {
        const old = options.resume;
        if (old.resourceDigest !== options.resourceDigest && !options.allowResourceUpdate || old.target.origin !== url.origin)
            throw fail('PC_RESUME_IDENTITY_CHANGED');
        try {
            process.kill(old.target.processId, 0);
            throw fail('PC_PROFILE_IN_USE');
        }
        catch (e) {
            if (e?.code !== 'ESRCH')
                throw e;
        }
        let live = false;
        try {
            await targets(old.target.endpoint, 500);
            live = true;
        }
        catch { }
        if (live)
            throw fail('PC_PROFILE_IN_USE');
        profile = fs.realpathSync(old.profilePath);
    }
    else
        fs.mkdirSync(profile, { mode: 0o700 });
    profile = fs.realpathSync(profile);
    const isolationId = options.resume ? isolated(profile, options.resume.isolationId) : require('node:crypto').randomBytes(16).toString('hex');
    if (!options.resume)
        fs.writeFileSync(path.join(profile, '.ge-test-profile'), isolationId, { flag: 'wx', mode: 0o600 });
    const active = path.join(profile, 'DevToolsActivePort');
    const previous = options.resume ? portStamp(active) : undefined;
    const logs = [];
    let browser, host, closed = false;
    let metrics;
    function closeLogs() { const errors = []; for (const fd of logs.splice(0))
        try {
            fs.closeSync(fd);
        }
        catch (error) {
            errors.push(error);
        } return errors; }
    async function stop() { if (!browser || closed)
        return; let timer; const end = new Promise(resolve => browser.once('close', resolve)); try {
        browser.kill();
        await Promise.race([end, new Promise(resolve => { timer = setTimeout(resolve, 5000); })]);
        if (!closed)
            throw fail('PC_STOP_UNCONFIRMED');
    }
    finally {
        clearTimeout(timer);
    } }
    let launchFailed = false, failure, started;
    try {
        for (const name of ['chrome-stdout.log', 'chrome-stderr.log'])
            logs.push(fs.openSync(path.join(output, name), 'wx', 0o600));
        browser = spawn(options.executable, [...(options.mode === 'headless' ? ['--headless=new'] : []), '--enable-automation', '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--disable-background-networking', '--remote-debugging-address=127.0.0.1', '--remote-debugging-port=0', '--user-data-dir=' + profile, initial], { windowsHide: options.mode === 'headless', stdio: ['ignore', logs[0], logs[1]] });
        let failed = false;
        browser.on('error', () => { failed = true; });
        browser.once('close', () => { closed = true; });
        fs.writeFileSync(path.join(output, 'launch.json'), JSON.stringify({ processId: browser.pid, profilePath: profile, executable: options.executable, resourceDigest: options.resourceDigest, scope: 'Owned launch; preserve on unconfirmed termination' }), { flag: 'wx', mode: 0o600 });
        const logErrors = closeLogs();
        if (logErrors.length)
            throw pcCleanup(logErrors);
        let endpoint, socket;
        const deadline = Date.now() + 15000;
        while (Date.now() < deadline && !failed && !closed) {
            const contents = portContents(active, previous);
            if (contents) {
                const [port, websocket] = contents.trim().split(/\r?\n/);
                if (/^\d{1,5}$/.test(port) && Number(port) > 0 && Number(port) <= 65535 && websocket?.startsWith('/devtools/browser/') && websocket !== '/devtools/browser/' + options.resume?.target.browserId) {
                    endpoint = 'http://127.0.0.1:' + port;
                    socket = websocket;
                    break;
                }
            }
            await pause(50);
        }
        if (!endpoint || failed || closed)
            throw fail('PC_LAUNCH_FAILED');
        let pages = [];
        while (Date.now() < deadline && !closed) {
            // Only retry a read-only readiness timeout, within the original launch deadline.
            // No page action, alternate endpoint or existing Session is resumed here.
            try {
                pages = (await targets(endpoint, Math.max(1, Math.min(3000, deadline - Date.now())))).filter(p => p.type === 'page' && p.url === initial);
            }
            catch (error) {
                const e = error;
                if (e?.code !== 'CDP_DISCOVERY_TIMEOUT' && !(e?.code === 'ETIMEDOUT' && e.cdpStage === 'cdp.discovery') || Date.now() >= deadline)
                    throw error;
            }
            if (pages.length === 1)
                break;
            await pause(50);
        }
        if (pages.length !== 1 || closed)
            throw fail('PC_TARGET_UNAVAILABLE');
        const target = { host: 'chrome', profileId: createHash('sha256').update(profile).digest('hex'), browserId: socket.slice('/devtools/browser/'.length), processId: browser.pid, endpoint, targetId: pages[0].id, origin: url.origin, profilePath: profile };
        let nav;
        if (options.viewport) {
            // This client owns only the metrics override, for the life of this tab.
            metrics = await new ChromeHost(target, { allowMetrics: true, onDocumentEvent: () => { } }).open();
            browser.once('close', () => metrics?.close());
            nav = await enterProject(metrics, url.href, options.viewport);
        }
        host = await new ChromeHost(target).open();
        if (options.viewport) {
            if (!nav || host.binding?.loaderId !== nav.loaderId || host.binding?.frameId !== nav.frameId ||
                host.binding?.url !== url.href || !metrics?.client?.isOpen())
                throw fail('PC_VIEWPORT_UNCONFIRMED');
            await measure(host, options.viewport);
        }
        const record = { format: 'paisley-owned-chrome', version: 1, isolationId, executable: options.executable, profilePath: profile, mode: options.mode, createdAt: new Date().toISOString(), browserVersion: await host.verifyBrowser(), resourceDigest: options.resourceDigest, ...(options.resume && options.resume.resourceDigest !== options.resourceDigest ? { previousResourceDigest: options.resume.resourceDigest, resourceUpdateReviewed: true } : {}), target: { ...target, document: host.binding } };
        if (options.viewport)
            record.viewport = { width: options.viewport.width, height: options.viewport.height, deviceScaleFactor: 1, mobile: false };
        if (closed || failed)
            throw fail('PC_LAUNCH_FAILED');
        const hostFile = path.join(output, 'host.json');
        fs.writeFileSync(hostFile, JSON.stringify(record, null, 2), { flag: 'wx', mode: 0o600 });
        started = { record, hostFile, browser, isClosed: () => closed, stop };
    }
    catch (error) {
        launchFailed = true;
        failure = error;
    }
    const cleanup = closeLogs();
    try {
        host?.close();
    }
    catch (error) {
        cleanup.push(error);
    }
    if (launchFailed || cleanup.length) {
        try {
            metrics?.close();
        }
        catch (error) {
            cleanup.push(error);
        }
        try {
            await stop();
        }
        catch (error) {
            cleanup.push(error);
        }
        if (cleanup.length)
            throw pcCleanup([...(launchFailed ? [failure] : []), ...cleanup]);
        throw failure;
    }
    return started;
}
const launcher = { launch, isolated };
module.exports = launcher;
