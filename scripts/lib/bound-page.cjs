// Generated from bound-page.cts by TypeScript 6.0.2; source-lf-sha256=85c132f8d7aacd4bbbf0bc71fa7ee31d3908a04ae6988e6c1d89055bf8ba9171
"use strict";
const execution = require("./execution-context.cjs");
const testApp = require("./test-app.cjs");
const transport = require("./cdp.cjs");
const node_crypto_1 = require("node:crypto");
const invalid = () => Object.assign(Error('Select one bound test page'), { code: 'INVALID_TARGET' });
const digest = (value) => (0, node_crypto_1.createHash)('sha256').update(JSON.stringify(value)).digest('hex');
function documentHash(ctx) {
    const o = ctx.options;
    if (o.host === 'chrome')
        return digest(o.chromeRecord.target);
    if (!ctx.boundDocument)
        throw invalid();
    return digest([o.serial, o.package, o.targetId, ctx.appPid, ctx.forwardRemote, ctx.boundDocument]);
}
// Use the same ownership and post-call binding checks as Action/Journey.
// A digest is for matching records. It cannot substitute for a live check.
async function use(raw, run, settings = {}) {
    const options = { ...raw, targetId: raw['target-id'], webviewSocket: raw['webview-socket'] };
    const chrome = options.host === 'chrome';
    if (options.endpoint !== undefined || !chrome && (!/^[\w.:-]{1,128}$/.test(options.serial || '') ||
        !/^[A-Za-z][A-Za-z0-9_]*(?:\.[A-Za-z][A-Za-z0-9_]*)+$/.test(options.package || '') ||
        options.targetId !== undefined && !/^[A-Za-z0-9._:-]{1,128}$/.test(options.targetId) ||
        options.webviewSocket !== undefined && !/^(?:browser_)?webview_devtools_remote_[0-9]+$/.test(options.webviewSocket)))
        throw invalid();
    const writes = settings.allowMetrics || settings.allowPointer || raw['test-environment'] === 'yes' ||
        raw['observer-instrumentation'] === 'yes' || raw.recording === true;
    if ((writes || settings.expectedBuild) && !chrome && !options.targetId)
        throw invalid();
    const ctx = execution.create(options, {}, settings);
    try {
        if (chrome && settings.allowMetrics && ctx.options.chromeRecord && 'viewport' in ctx.options.chromeRecord)
            throw Object.assign(Error('Fixed host viewport'), { code: 'PC_VIEWPORT_INVALID' });
        if ((writes || settings.expectedBuild) && !chrome) {
            const app = testApp.declaration(options);
            const digest = testApp.identity(app);
            if (settings.expectedBuild && settings.expectedBuild !== digest)
                throw Object.assign(Error('Test build changed'), { code: 'TEST_APP_CHANGED' });
            await testApp.verify(options, ctx.adb, app);
            options.expectedUserId = app.userId;
            options.verifiedBuild = digest;
        }
        const client = await ctx.ensureWebview();
        const page = {
            context: ctx, host: chrome ? 'chrome' : 'android', documentHash: documentHash(ctx),
            interrupted: () => client.interrupted?.() ?? false,
            assertBound: () => client.assertBound(), send: (m, p, s) => client.send(m, p, s), evaluate: e => client.evaluate(e)
        };
        return await run(page);
    }
    finally {
        if ((await ctx.finish()).some(item => item.status === 'failed'))
            throw Object.assign(Error('Transport cleanup unconfirmed'), { code: 'PAGE_CLEANUP_UNKNOWN' });
    }
}
// Unassociated local endpoints are restricted to diagnostic probes. Explicit
// page selection prevents an accidental fallback to another tab by title.
async function inspect(o, run, timeoutMs = 10000) {
    if (o.endpoint === undefined)
        return use(o, run, { connectTimeoutMs: timeoutMs });
    if (!o['target-id'] || o['webview-socket'] || o.host || o.serial || o.package)
        throw invalid();
    const client = await transport.connect(o.endpoint, timeoutMs, () => { }, o['target-id']);
    try {
        return await run(client);
    }
    finally {
        client.close();
    }
}
const pages = { use, inspect, digest, documentHash };
module.exports = pages;
