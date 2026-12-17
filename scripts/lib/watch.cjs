// Generated from watch.cts by TypeScript 6.0.2; source-lf-sha256=c574d4792378ada79424089da66ca83d6c69d81d2e959e1056b248ed75c7c454
"use strict";
const path = require("node:path");
const node_crypto_1 = require("node:crypto");
const promises_1 = require("node:timers/promises");
const node_perf_hooks_1 = require("node:perf_hooks");
const pages = require("./bound-page.cjs");
const local = require("./local-evidence.cjs");
const probe = require("./browser/watch.cjs");
const object = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const index = (v) => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0;
const stamp = (v) => typeof v === 'number' && Number.isFinite(v) && v > 0;
const hash = (v) => typeof v === 'string' && v ? local.sha(v.slice(0, 4096)) : undefined;
function frames(source) {
    if (!object(source))
        return [];
    const stack = object(source.stackTrace) ? source.stackTrace : null;
    const list = Array.isArray(stack?.callFrames) ? stack.callFrames : [source];
    return list.slice(0, 12).flatMap((f) => {
        if (!object(f) || !index(f.lineNumber) || !index(f.columnNumber))
            return [];
        return [{ line: f.lineNumber + 1, column: f.columnNumber + 1,
                scriptId: typeof f.scriptId === 'string' && /^\d{1,12}$/.test(f.scriptId) ? f.scriptId : undefined,
                sourceHash: hash(f.url), functionHash: hash(f.functionName) }];
    });
}
function trace() {
    const tail = [];
    let started = Infinity, incident;
    const onEvent = (method, raw) => {
        if (incident || !object(raw) || !stamp(raw.timestamp) || raw.timestamp < started)
            return;
        const at = raw.timestamp;
        if (method === 'Runtime.consoleAPICalled') {
            const kind = raw.type;
            if (typeof kind !== 'string' || !['log', 'info', 'warning', 'debug', 'error', 'assert', 'trace'].includes(kind))
                return;
            const args = Array.isArray(raw.args) ? raw.args : [];
            tail.push({ kind, at, arguments: args.length, messageHash: hash(args[0]?.value ?? args[0]?.description) });
            if (tail.length > 15)
                tail.shift();
            if (kind === 'error')
                incident = { kind: 'console.error', at, stack: frames(raw) };
        }
        else if (method === 'Runtime.exceptionThrown' && object(raw.exceptionDetails)) {
            const detail = raw.exceptionDetails;
            const name = object(detail.exception) ? detail.exception.className : undefined;
            const promise = typeof detail.text === 'string' && /\(in promise\)/.test(detail.text);
            incident = { kind: promise ? 'unhandledrejection' : 'error', at, stack: frames(detail),
                errorClass: typeof name === 'string' && /^(?:Type|Range|Syntax|Reference|URI|Eval|Aggregate)?Error$/.test(name) ? name : undefined };
        }
    };
    return { onEvent, start: (at) => { started = at; }, tail, get incident() { return incident; } };
}
// Treat material returned by the page as data. Project only the fields which
// belong in a private incident, even if the page replaces browser prototypes.
function sample(raw) {
    const invalid = () => local.fail('WATCH_PROBE');
    if (!object(raw) || !stamp(raw.started) || !Array.isArray(raw.steps) || raw.steps.length > 15)
        throw invalid();
    const steps = raw.steps.map((s) => {
        if (!object(s) || typeof s.kind !== 'string' || !['click', 'input', 'change', 'keydown', 'submit'].includes(s.kind) ||
            !stamp(s.at) || typeof s.trusted !== 'boolean' || typeof s.tag !== 'string' ||
            !/^(?:button|input|select|textarea|option|a|span|div|svg|label|form|summary|canvas|other)$/.test(s.tag) ||
            !Array.isArray(s.path) || s.path.length > 6 || s.path.some(n => !index(n) || n > 255))
            throw invalid();
        return { kind: s.kind, at: s.at, trusted: s.trusted, tag: s.tag, path: s.path };
    });
    const item = raw.trigger;
    let trigger;
    if (item !== undefined) {
        if (!object(item) || !stamp(item.at) || typeof item.kind !== 'string' || !['error', 'unhandledrejection', 'blank', 'overflow'].includes(item.kind) ||
            !Array.isArray(item.stack) || item.stack.length > 1)
            throw invalid();
        const stack = item.stack.map((f) => {
            if (!object(f) || !index(f.line) || !index(f.column))
                throw invalid();
            return { line: f.line, column: f.column };
        });
        trigger = { at: item.at, kind: item.kind, stack };
    }
    return { trigger, steps, started: raw.started };
}
async function record(page, out, trigger, steps, tail) {
    local.directory(out);
    const incident = local.save(path.join(out, 'incident.json'), { schemaVersion: 1, trigger,
        steps: steps.filter(step => step.at <= Math.ceil(trigger.at)), console: tail.filter(entry => entry.at <= Math.ceil(trigger.at)),
        timings: 'page-wall-ms', classification: 'symptom', stackCoordinates: 'one-based' });
    let screenshot;
    try {
        screenshot = await local.screenshot(page, path.join(out, 'screenshot.png'));
    }
    catch { }
    const status = screenshot ? 'captured' : 'partial';
    local.save(path.join(out, 'manifest.json'), { schemaVersion: 1, kind: 'watch', status, documentHash: page.documentHash,
        trigger: trigger.kind, incident, screenshot: screenshot ?? null, requiresPrivacyReview: true, automaticReplay: false });
    if (!screenshot)
        throw local.fail('WATCH_INCOMPLETE');
    return { status: 'captured', trigger: trigger.kind, automaticReplay: false };
}
async function monitor(page, log, duration, work) {
    const objectGroup = 'watch-' + (0, node_crypto_1.randomUUID)();
    const invalid = () => local.fail('WATCH_PROBE');
    const raw = await page.send('Runtime.evaluate', { expression: '(' + probe.install.toString() + ')(' + duration + ')',
        returnByValue: false, objectGroup });
    const objectId = raw.result?.objectId;
    if (raw.exceptionDetails || typeof objectId !== 'string')
        throw invalid();
    const read = async (stop) => {
        const result = await page.send('Runtime.callFunctionOn', { objectId, functionDeclaration: 'function(stop){return this(stop)}',
            arguments: [{ value: stop }], returnByValue: true });
        if (result.exceptionDetails)
            throw invalid();
        return result.result?.value;
    };
    try {
        const first = sample(await read(false));
        log.start(first.started);
        return await work(async () => {
            const current = sample(await read(false));
            const a = log.incident, b = current.trigger;
            const trigger = a && (!b || a.at <= b.at || a.kind === b.kind) ? a : b;
            return { trigger, steps: current.steps, tail: log.tail };
        });
    }
    finally {
        try {
            const reply = await read(true);
            if (!object(reply) || reply.stopped !== true)
                throw invalid();
        }
        finally {
            await page.send('Runtime.releaseObjectGroup', { objectGroup });
        }
    }
}
async function run(o, ready) {
    if (o['test-environment'] !== 'yes')
        throw local.fail('TEST_ONLY');
    if (o.seconds !== undefined && (!/^[1-9]\d{0,3}$/.test(o.seconds) || Number(o.seconds) > 3600))
        throw local.fail('WATCH_SECONDS');
    const duration = Number(o.seconds ?? 60) * 1000;
    const out = local.fresh(o.out);
    const log = trace();
    const wake = new AbortController();
    const notify = (method, params) => {
        log.onEvent(method, params);
        if (log.incident)
            wake.abort();
    };
    let owner;
    try {
        if (o.goal !== undefined) {
            if (!o.goal || o.host || o.serial || o.package || o['target-id'] || o['webview-socket'])
                throw local.fail('WATCH_GOAL');
            try {
                owner = require('./game-goal.cjs').watchTarget(o.goal);
                await owner.check();
            }
            catch (error) {
                if (['SESSION_STORE_UNAVAILABLE', 'GAMEPLAY_RUNTIME_UNAVAILABLE'].includes(error.code || ''))
                    throw error;
                throw local.fail('WATCH_GOAL');
            }
        }
        return await pages.use(owner?.options ?? o, page => monitor(page, log, duration, async (check) => {
            let stopped = false;
            const stop = () => { stopped = true; wake.abort(); };
            process.once('SIGINT', stop);
            process.once('SIGTERM', stop);
            try {
                const end = node_perf_hooks_1.performance.now() + duration;
                ready({ status: 'watching', seconds: duration / 1000, documentHash: page.documentHash });
                for (;;) {
                    const remaining = end - node_perf_hooks_1.performance.now();
                    if (remaining > 0 && !stopped && !log.incident)
                        await (0, promises_1.setTimeout)(Math.min(420, remaining), undefined, { signal: wake.signal }).catch(e => { if (!wake.signal.aborted)
                            throw e; });
                    const { trigger, steps, tail } = await check();
                    if (trigger) {
                        await owner?.check();
                        return await record(page, out, trigger, steps, tail);
                    }
                    if (stopped || node_perf_hooks_1.performance.now() >= end)
                        return { status: 'quiet', stoppedBy: stopped ? 'signal' : 'timer' };
                }
            }
            finally {
                process.off('SIGINT', stop);
                process.off('SIGTERM', stop);
            }
        }), { onDocumentEvent: notify });
    }
    finally {
        owner?.close();
    }
}
const watch = { run, record, trace };
module.exports = watch;
