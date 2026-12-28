// Generated from watch.cts by TypeScript 6.0.2; source-lf-sha256=9aa6c371000a6cebef68cd086cc3791d64845b43cd2a76d801010acddc36d3bb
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
const hash = (v) => (typeof v === 'string' && v ? local.sha(v.slice(0, 4096)) : undefined);
function frames(source) {
    if (!object(source))
        return [];
    const stack = object(source.stackTrace) ? source.stackTrace : null;
    const list = Array.isArray(stack?.callFrames) ? stack.callFrames : [source];
    const result = [];
    for (const f of list.slice(0, 12)) {
        if (!object(f) || !index(f.lineNumber) || !index(f.columnNumber))
            break;
        result.push({
            line: f.lineNumber + 1,
            column: f.columnNumber + 1,
            scriptId: typeof f.scriptId === 'string' && /^\d{1,12}$/.test(f.scriptId) ? f.scriptId : undefined,
            sourceHash: hash(f.url),
            functionHash: hash(f.functionName),
        });
    }
    return result;
}
// Only report A -> B -> A from consecutive frames in one synchronous
// stack. Never infer nesting from alternating logs or DOM activity.
function repeatedSite(frames = []) {
    const same = (a, b) => a.scriptId === b.scriptId && a.line === b.line && a.column === b.column;
    for (let i = 2; i < frames.length; i++) {
        const a = frames[i], b = frames[i - 1], c = frames[i - 2];
        if (a.scriptId && b.scriptId && same(a, c) && !same(a, b))
            return [a, b, c];
    }
}
function trace() {
    const tail = [];
    const interrupted = new AbortController();
    let started = Infinity, incident, dialog;
    const onEvent = (method, raw) => {
        if (!object(raw) || !Number.isFinite(started))
            return;
        if (method === 'Page.javascriptDialogOpening' && !dialog) {
            const t = raw.type;
            const dialogType = t === 'alert' || t === 'confirm' || t === 'prompt' || t === 'beforeunload' ? t : 'unknown';
            dialog = { kind: 'page-dialog-opened', clock: 'node', at: Date.now(), dialogType, stack: [] };
            incident ??= dialog;
            interrupted.abort(local.fail('WATCH_DIALOG_OPENED'));
            return;
        }
        if (incident || !stamp(raw.timestamp) || raw.timestamp < started)
            return;
        const at = raw.timestamp;
        if (method === 'Runtime.consoleAPICalled') {
            const kind = raw.type;
            if (typeof kind !== 'string' ||
                !['log', 'info', 'warning', 'debug', 'error', 'assert', 'trace'].includes(kind))
                return;
            const args = Array.isArray(raw.args) ? raw.args : [];
            const repeat = ['warning', 'assert', 'trace', 'error'].includes(kind) ? repeatedSite(frames(raw)) : undefined;
            tail.push({
                kind,
                at,
                arguments: args.length,
                messageHash: hash(args[0]?.value ?? args[0]?.description),
                repeat,
            });
            if (tail.length > 15)
                tail.shift();
            if (kind === 'error')
                incident = { kind: 'console.error', at, stack: frames(raw) };
        }
        else if (method === 'Runtime.exceptionThrown' && object(raw.exceptionDetails)) {
            const detail = raw.exceptionDetails;
            const name = object(detail.exception) ? detail.exception.className : undefined;
            const promise = typeof detail.text === 'string' && /\(in promise\)/.test(detail.text);
            incident = {
                kind: promise ? 'unhandledrejection' : 'error',
                at,
                stack: frames(detail),
                errorClass: typeof name === 'string' && /^(?:Type|Range|Syntax|Reference|URI|Eval|Aggregate)?Error$/.test(name)
                    ? name
                    : undefined,
            };
        }
    };
    return {
        onEvent,
        start: (at) => {
            started = at;
        },
        tail,
        interrupted: interrupted.signal,
        get dialog() { return dialog; },
        get incident() {
            return incident;
        },
    };
}
const tag = (s) => typeof s === 'string' &&
    /^(?:body|button|input|select|textarea|option|a|span|div|svg|label|form|summary|canvas|other)$/.test(s);
const invalid = () => local.fail('WATCH_PROBE');
function scene(s) {
    if (!object(s) ||
        !stamp(s.at) ||
        typeof s.navigation !== 'string' ||
        !['navigate', 'back_forward', 'reload', 'prerender', 'unknown'].includes(s.navigation) ||
        !index(s.passage) ||
        !object(s.focus) ||
        !index(s.focus.id) ||
        !tag(s.focus.tag) ||
        typeof s.mutations !== 'boolean' ||
        !Array.isArray(s.windows) ||
        s.windows.length > 12)
        throw invalid();
    const windows = s.windows.map((w) => {
        if (!object(w) ||
            !index(w.slot) ||
            !index(w.styles) ||
            !index(w.children) ||
            w.styles + w.children > 1024 ||
            typeof w.limited !== 'boolean' ||
            !Array.isArray(w.targets) ||
            w.targets.length > 4 ||
            !w.targets.every(index))
            throw invalid();
        return { slot: w.slot, styles: w.styles, children: w.children, targets: w.targets, limited: w.limited };
    });
    return {
        at: s.at,
        navigation: s.navigation,
        passage: s.passage,
        focus: { id: s.focus.id, tag: s.focus.tag },
        mutations: s.mutations,
        windows,
    };
}
// Treat material returned by the page as data. Project only the fields which
// belong in a private incident, even if the page replaces browser prototypes.
function sample(raw) {
    if (!object(raw) || !stamp(raw.started) || !Array.isArray(raw.steps) || raw.steps.length > 15)
        throw invalid();
    const steps = raw.steps.map((s) => {
        if (!object(s) ||
            typeof s.kind !== 'string' ||
            !['click', 'input', 'change', 'keydown', 'submit'].includes(s.kind) ||
            !stamp(s.at) ||
            typeof s.trusted !== 'boolean' ||
            !tag(s.tag) ||
            !index(s.focus) ||
            !index(s.passage) ||
            (s.center !== undefined &&
                (typeof s.center !== 'string' || !['within', 'other', 'outside', 'unknown'].includes(s.center))) ||
            !Array.isArray(s.path) ||
            s.path.length > 6 ||
            s.path.some((n) => !index(n) || n > 255))
            throw invalid();
        return {
            kind: s.kind,
            at: s.at,
            trusted: s.trusted,
            tag: s.tag,
            path: s.path,
            focus: s.focus,
            passage: s.passage,
            center: s.center,
        };
    });
    const item = raw.trigger;
    let trigger;
    if (item !== undefined) {
        if (!object(item) ||
            !stamp(item.at) ||
            typeof item.kind !== 'string' ||
            !['error', 'unhandledrejection', 'blank', 'overflow', 'mutation-burst'].includes(item.kind) ||
            !Array.isArray(item.stack) ||
            item.stack.length > 1)
            throw invalid();
        const stack = item.stack.map((f) => {
            if (!object(f) || !index(f.line) || !index(f.column))
                throw invalid();
            return { line: f.line, column: f.column };
        });
        trigger = { at: item.at, kind: item.kind, stack };
    }
    return { trigger, steps, started: raw.started, scene: scene(raw.scene) };
}
function problem(error) {
    const code = error?.code;
    return typeof code === 'string' &&
        [
            'PC_DOCUMENT_CHANGED',
            'PC_TARGET_UNAVAILABLE',
            'PC_BROWSER_IDENTITY_CHANGED',
            'ANDROID_DOCUMENT_CHANGED',
            'ANDROID_TARGET_CHANGED',
            'CDP_CONNECTION_CLOSED',
            'ETIMEDOUT',
            'CDP_TIMEOUT',
            'SCREENSHOT_INVALID',
            'CDP_RESPONSE_TOO_LARGE',
            'CDP_COMMAND_REJECTED',
            'WATCH_PROBE',
        ].includes(code)
        ? code
        : 'unavailable';
}
function lastRepeat(items, at) {
    for (let i = items.length - 1; i >= 0; i--) {
        if (items[i].repeat && items[i].at <= at)
            return items[i];
    }
}
// The renderer may stop responding while a prompt is open. Race only
// the transport call so a late response cannot write evidence after exit.
async function untilDialog(signal, request) {
    signal.throwIfAborted();
    let interrupt;
    const blocked = new Promise((_, reject) => { interrupt = () => reject(signal.reason); });
    signal.addEventListener('abort', interrupt, { once: true });
    try {
        return await Promise.race([request(), blocked]);
    }
    finally {
        signal.removeEventListener('abort', interrupt);
    }
}
async function record(page, out, trigger, steps, tail, context = {}, log) {
    local.directory(out);
    // Device and host wall clocks need not agree. Retain only the last
    // confirmed pre-incident page sample for a host-side observation.
    const limit = trigger.clock === 'node' ? (context.before?.at ?? 0) : Math.ceil(trigger.at);
    const stepsBefore = steps.filter((step) => step.at <= limit);
    const before = context.before && context.before.at <= limit ? context.before : null;
    const after = context.after && (trigger.clock === 'node' || context.after.at >= Math.floor(trigger.at))
        ? context.after
        : null;
    const events = tail.filter((entry) => entry.at <= limit);
    const direct = repeatedSite(trigger.stack);
    // A burst can evict every pre-trigger console row between two polls.
    // A single retained stack from the prior sample can still be cited.
    const prior = lastRepeat(events, limit) ??
        (context.priorRepeat && context.priorRepeat.at <= limit ? context.priorRepeat : undefined);
    const reentry = direct
        ? { event: trigger.kind, at: trigger.at, frames: direct, responsibleMod: null }
        : prior
            ? { event: prior.kind, at: prior.at, frames: prior.repeat, responsibleMod: null }
            : null;
    const clues = {
        ...(reentry ? { repeatedCallSite: true } : {}),
        focusChanged: before && after ? before.focus.id !== after.focus.id : null,
        passageChanged: before?.passage && after?.passage ? before.passage !== after.passage : null,
        centerMisses: stepsBefore.filter((s) => s.center === 'other').length,
        ...(trigger.elapsedMs === undefined ? {} : { elapsedMs: trigger.elapsedMs }),
    };
    const incident = local.save(path.join(out, 'incident.json'), {
        schemaVersion: 1,
        trigger,
        ...(context.dialog && context.dialog !== trigger ? { dialog: context.dialog } : {}),
        steps: stepsBefore,
        console: events.map(({ repeat, ...event }) => event),
        before,
        after,
        clues,
        reentry,
        timings: 'page-wall-ms', // A signal marked clock: node uses host receipt time.
        classification: 'symptom',
        stackCoordinates: 'one-based',
    });
    let screenshot, screenshotReason = context.lost;
    if (!screenshotReason) {
        try {
            const source = log
                ? { send: (...args) => untilDialog(log.interrupted, () => page.send(...args)) }
                : page;
            screenshot = await local.screenshot(source, path.join(out, 'screenshot.png'));
        }
        catch (e) {
            screenshotReason = log?.dialog ? 'WATCH_DIALOG_OPENED' : problem(e);
        }
    }
    const status = screenshot ? 'captured' : 'partial';
    local.save(path.join(out, 'manifest.json'), {
        schemaVersion: 1,
        kind: 'watch',
        status,
        documentHash: page.documentHash,
        trigger: trigger.kind,
        incident,
        screenshot: screenshot ?? null,
        screenshotReason,
        // An event received after incident.json was saved belongs to the capture.
        ...(log?.dialog && !context.dialog && !screenshot ? { dialog: log.dialog } : {}),
        requiresPrivacyReview: true,
        automaticReplay: false,
    });
    if (!screenshot)
        throw local.fail(context.lost ?? (log?.dialog ? 'WATCH_DIALOG_OPENED' : 'WATCH_INCOMPLETE'));
    return {
        status: 'captured',
        trigger: trigger.kind,
        automaticReplay: false,
        clues,
        evidence: incident.filename,
    };
}
async function monitor(page, log, duration, work) {
    const objectGroup = 'watch-' + (0, node_crypto_1.randomUUID)();
    const raw = (await page.send('Runtime.evaluate', {
        expression: '(' + probe.install.toString() + ')(' + duration + ')',
        returnByValue: false,
        objectGroup,
    }));
    const objectId = raw.result?.objectId;
    if (raw.exceptionDetails || typeof objectId !== 'string')
        throw invalid();
    const request = async (stop) => {
        const result = (await page.send('Runtime.callFunctionOn', {
            objectId,
            functionDeclaration: 'function(stop){return this(stop)}',
            arguments: [{ value: stop }],
            returnByValue: true,
        }));
        if (result.exceptionDetails)
            throw invalid();
        return result.result?.value;
    };
    const read = (stop) => untilDialog(log.interrupted, () => request(stop));
    let failed = false;
    try {
        let prior = sample(await read(false));
        log.start(prior.started);
        let retained;
        return await work(async () => {
            const start = node_perf_hooks_1.performance.now();
            let lag;
            // No second command while one is outstanding. This timer runs outside
            // the renderer. Its delay includes transport and binding checks.
            const delayed = () => {
                lag = { kind: 'probe-lag', clock: 'node', at: Date.now(), stack: [] };
            };
            const timer = setTimeout(delayed, 1250);
            try {
                const current = sample(await read(false));
                const elapsedMs = Math.round(node_perf_hooks_1.performance.now() - start);
                if (!lag && elapsedMs >= 1250)
                    delayed();
                if (lag)
                    lag.elapsedMs = elapsedMs;
                const a = log.incident, b = current.trigger;
                const trigger = (a && (!b || a.at <= b.at || a.kind === b.kind) ? a : b) ?? lag;
                const before = prior.scene;
                const steps = trigger?.clock === 'node' ? prior.steps : current.steps;
                const priorRepeat = retained;
                retained = lastRepeat(log.tail, current.scene.at);
                prior = current;
                return { trigger, steps, tail: log.tail, before, after: current.scene, priorRepeat };
            }
            catch (e) {
                const dialog = log.dialog;
                if (dialog)
                    return {
                        trigger: log.incident ?? dialog, dialog, lost: 'WATCH_DIALOG_OPENED',
                        steps: prior.steps, tail: log.tail, before: prior.scene, priorRepeat: retained,
                    };
                const lost = problem(e);
                if (!lag && !log.incident && ['unavailable', 'WATCH_PROBE'].includes(lost))
                    throw e;
                if (lag)
                    lag.elapsedMs = Math.round(node_perf_hooks_1.performance.now() - start);
                const kind = lost.endsWith('_CHANGED') ? 'binding-lost' : 'probe-lost';
                const trigger = log.incident ?? lag ?? { kind, clock: 'node', at: Date.now(), stack: [] };
                return { trigger, lost, steps: prior.steps, tail: log.tail, before: prior.scene, priorRepeat: retained };
            }
            finally {
                clearTimeout(timer);
            }
        });
    }
    catch (e) {
        failed = true;
        throw e;
    }
    finally {
        // The page-side expiry remains armed when a dialog blocks teardown.
        if (!log.dialog) {
            try {
                try {
                    const reply = await read(true);
                    if (!object(reply) || reply.stopped !== true)
                        throw invalid();
                }
                finally {
                    if (!log.dialog)
                        await page.send('Runtime.releaseObjectGroup', { objectGroup });
                }
            }
            catch (e) {
                if (!failed)
                    throw e;
            } // preserve the first failure and any partial capture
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
        return await pages.use(owner?.options ?? o, (page) => monitor(page, log, duration, async (check) => {
            let stopped = false;
            const stop = () => {
                stopped = true;
                wake.abort();
            };
            process.once('SIGINT', stop);
            process.once('SIGTERM', stop);
            try {
                const end = node_perf_hooks_1.performance.now() + duration;
                ready({ status: 'watching', seconds: duration / 1000, documentHash: page.documentHash });
                for (;;) {
                    const remaining = end - node_perf_hooks_1.performance.now();
                    if (remaining > 0 && !stopped && !log.incident)
                        await (0, promises_1.setTimeout)(Math.min(420, remaining), undefined, { signal: wake.signal }).catch((e) => {
                            if (!wake.signal.aborted)
                                throw e;
                        });
                    const reading = await check();
                    const { trigger, steps, tail } = reading;
                    if (trigger) {
                        await owner?.check();
                        return await record(page, out, trigger, steps, tail, reading, log);
                    }
                    if (stopped || node_perf_hooks_1.performance.now() >= end)
                        return {
                            status: 'quiet',
                            stoppedBy: stopped ? 'signal' : 'timer',
                            mutations: reading.after?.mutations,
                        };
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
