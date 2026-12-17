// Generated from bound-page.cts by TypeScript 6.0.2; source-lf-sha256=1c06e64c8ad34c1c3d74c444b4d54a517e4270c6da373744fe4bb79300eda75b
"use strict";
const execution = require("./execution-context.cjs");
const transport = require("./cdp.cjs");
const node_crypto_1 = require("node:crypto");
const invalid = () => Object.assign(Error('Select one bound test page'), { code: 'INVALID_TARGET' });
const digest = (value) => (0, node_crypto_1.createHash)('sha256').update(JSON.stringify(value)).digest('hex');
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
    if ((settings.allowMetrics || raw['test-environment'] === 'yes') && !chrome && !options.targetId)
        throw invalid();
    const ctx = execution.create(options, {}, settings);
    try {
        const client = await ctx.ensureWebview();
        const identity = chrome ? ctx.options.chromeRecord.target :
            [options.serial, options.package, options.targetId, ctx.appPid, ctx.forwardRemote, ctx.boundDocument];
        const page = {
            context: ctx, host: chrome ? 'chrome' : 'android', documentHash: digest(identity),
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
const pages = { use, inspect, digest };
module.exports = pages;
