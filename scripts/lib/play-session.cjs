// Generated from play-session.cts by TypeScript 6.0.2; source-lf-sha256=f92a5da773b89449c3257c5af00a395b8fdb1d574ab5d301f0c4f3fe433d70ed
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.inbox = inbox;
exports.run = run;
const node_crypto_1 = require("node:crypto");
const node_readline_1 = require("node:readline");
const cli_common_cjs_1 = require("./cli-common.cjs");
const pages = require("./bound-page.cjs");
const action = require("./action.cjs");
const journey = require("./journey.cjs");
const tasks = require("./play-task.cjs");
const controls = require("./browser/live-controls.cjs");
const region = require("./browser/live-region.cjs");
const local_evidence_cjs_1 = require("./local-evidence.cjs");
const input = () => (0, cli_common_cjs_1.invalid)('PLAY_SESSION_INPUT');
const own = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const integer = (n, max) => typeof n === 'number' && Number.isSafeInteger(n) && n >= 0 && n <= max;
const scopeName = (v) => typeof v === 'string' && !!v.trim() && v.length <= 256;
const validLimit = (n) => n === undefined || integer(n, 4096) && n > 0;
// The CDP binding forwards only runtime events in the selected main world.
// Record time of receipt, not cause. Do not retain message text or input.
function inbox() {
    const pending = [];
    let dropped = 0;
    const onEvent = (method, raw) => {
        const kind = method === 'Page.javascriptDialogOpening' ? 'dialog' :
            method === 'Runtime.exceptionThrown' ? 'exception' :
                method === 'Runtime.consoleAPICalled' && own(raw) && raw.type === 'error' ? 'console.error' : null;
        if (!kind)
            return;
        if (pending.length >= 24) {
            pending.shift();
            dropped++;
        }
        pending.push({ kind, receivedAt: Date.now() });
    };
    function drain() {
        const result = { events: pending.splice(0), dropped };
        dropped = 0;
        return result;
    }
    return { onEvent, drain };
}
// Only return bounded, typed data even if a script has changed a DOM API.
function project(summary, labels, prefix) {
    if (!summary || !Array.isArray(summary.rows) || summary.rows.length > 24 ||
        typeof summary.bounded !== 'boolean' || summary.more !== null && !integer(summary.more, 3000))
        throw input();
    const controls = summary.rows.map((r, i) => {
        if (!r || !['button', 'link', 'tab', 'switch', 'checkbox', 'option', 'a', 'summary', 'select', 'textarea', 'input', 'control'].includes(r.role) ||
            !['hit', 'disabled', 'outside', 'covered'].includes(r.center) || !Number.isSafeInteger(r.x) || !Number.isSafeInteger(r.y))
            throw input();
        return { ref: prefix + (i + 1), role: r.role, center: r.center, xy: [r.x, r.y],
            ...(r.shadow === true ? { shadow: true } : {}), ...(r.active === true ? { active: true } : {}), ...(r.focused === true ? { focused: true } : {}),
            ...(labels && typeof r.label === 'string' ? { label: r.label.slice(0, 60).replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, ' ') } : {}) };
    });
    return { controls, more: summary.more, bounded: summary.bounded };
}
function operator(page, o) {
    const verify = o.delivery ? require('./dev-delivery.cjs').sessionVerifier() : undefined;
    const counts = { clickRequests: 0, pageClicks: 0, reads: 0, completeReads: 0 };
    let held;
    let refs = [];
    async function read(scope, limit = 1024) {
        counts.reads++;
        const document = page.documentHash;
        const value = await page.evaluate('(' + region.toString() + ')(' + JSON.stringify(scope) + ',' + limit + ')');
        if (typeof value === 'string' && ['selector', 'missing', 'ambiguous', 'hidden', 'editable', 'unsupported', 'unavailable'].includes(value))
            return { ok: false, complete: false, document, reason: value, field: 'scope' };
        if (!own(value) || typeof value.text !== 'string' || value.text.length > limit || typeof value.truncated !== 'boolean' ||
            typeof value.focused !== 'boolean' || typeof value.focusWithin !== 'boolean' ||
            !integer(value.width, 100000) || !integer(value.height, 100000))
            throw (0, local_evidence_cjs_1.fail)('PLAY_OBSERVATION');
        if (!value.truncated)
            counts.completeReads++;
        return { ok: !value.truncated, complete: !value.truncated, document,
            ...(value.truncated ? { reason: 'truncated', field: 'limit' } : {}), truncated: value.truncated,
            text: value.text.replace(/[\p{Cc}\u2028-\u202e\u2066-\u2069]/gu, c => c === '\n' || c === '\t' ? c : ' '),
            focused: value.focused, focusWithin: value.focusWithin, viewport: [value.width, value.height] };
    }
    async function look(scope, offset, labels) {
        refs = [];
        if (held) {
            const previous = held;
            held = undefined;
            await page.send('Runtime.releaseObject', { objectId: previous });
        }
        const expression = '(' + controls.toString() + ')(' + [JSON.stringify(scope), offset, labels].join(',') + ')';
        const reply = await page.send('Runtime.evaluate', { expression, returnByValue: false });
        if (reply.exceptionDetails || !reply.result?.objectId) {
            const why = reply.result?.value;
            if (why === 'missing' || why === 'selector' || why === 'ambiguous')
                return { ok: false, reason: why, field: 'scope' };
            throw (0, local_evidence_cjs_1.fail)('PLAY_OBSERVATION');
        }
        held = reply.result.objectId;
        const summary = await page.send('Runtime.callFunctionOn', { objectId: held,
            functionDeclaration: 'function(){return this.summary}', returnByValue: true });
        if (summary.exceptionDetails)
            throw (0, local_evidence_cjs_1.fail)('PLAY_OBSERVATION');
        const data = project(summary.result?.value, labels, (0, node_crypto_1.randomBytes)(5).toString('hex') + '.');
        refs = data.controls.map(c => c.ref);
        return { ok: true, ...data };
    }
    async function inspect(ref) {
        const index = refs.indexOf(ref);
        if (!held || index < 0)
            return { ok: false, reason: 'stale-ref', next: 'look' };
        const resolve = async () => page.send('Runtime.callFunctionOn', { objectId: held, arguments: [{ value: index }],
            functionDeclaration: 'function(i){const r=this.get(i);return r.valid()?r.element:null}', returnByValue: false });
        const selected = await resolve();
        const objectId = selected.result?.objectId;
        if (!objectId || selected.exceptionDetails)
            return { ok: false, reason: 'changed', next: 'look' };
        try {
            const data = await page.send('Accessibility.getPartialAXTree', { objectId, fetchRelatives: false });
            const node = data.nodes?.length === 1 ? data.nodes[0] : null;
            const valid = await page.send('Runtime.callFunctionOn', { objectId: held, arguments: [{ value: index }],
                functionDeclaration: 'function(i){return this.get(i).valid()}', returnByValue: true });
            if (valid.result?.value !== true)
                return { ok: false, reason: 'changed', next: 'look' };
            if (!own(node) || node.ignored !== false)
                return { ok: false, reason: 'ax-unavailable' };
            const clean = (field) => own(field) && typeof field.value === 'string' ?
                field.value.slice(0, 96).replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, ' ') : null;
            return { ok: true, ref, role: clean(node.role), name: clean(node.name), source: 'single-ax-node' };
        }
        catch (error) {
            // Older targets can lack the optional AX method. Never mask disconnection.
            if (error?.code !== 'CDP_COMMAND_REJECTED')
                throw error;
            await page.assertBound();
            return { ok: false, reason: 'ax-unavailable' };
        }
        finally {
            await page.send('Runtime.releaseObject', { objectId });
        }
    }
    async function click(ref, reveal) {
        counts.clickRequests++;
        const i = refs.indexOf(ref);
        if (!held || i < 0)
            return { ok: false, reason: 'stale-ref', dispatch: 'not-started', next: 'look' };
        const step = action.heldClick(ref, held, i, reveal);
        const loaded = { plan: { schemaVersion: 1, steps: [step] }, sha256: (0, local_evidence_cjs_1.sha)(JSON.stringify(step)) };
        const context = page.context;
        const report = await tasks.exclusive(o, async () => {
            await page.assertBound();
            const taskLog = o.task === undefined ? undefined : await tasks.begin(o, 1, verify);
            try {
                return await journey.run({ ...o, out: taskLog?.out, taskLog }, loaded, { session: context });
            }
            finally {
                taskLog?.close();
            }
        });
        const first = report.steps[0];
        if (first?.page === 'click' && first.receipt === 'release')
            counts.pageClicks++;
        const ok = report.status === 'complete' && first?.page === 'click';
        const reason = first?.diagnostic?.reason ?? first?.diagnostic?.code ?? report.targetError ?? 'inspect-current-page';
        if (!ok)
            refs = [];
        return { ok, dispatch: first?.dispatch ?? 'not-started', receipt: first?.receipt, page: first?.page ?? 'unknown',
            ...(first?.scrolled === true ? { scrolled: true } : {}),
            ...(report.segment ? { segment: report.segment, step: report.firstStep } : {}),
            ...(ok ? {} : { reason, next: reason === 'outside' && first?.dispatch === 'not-started' ?
                    'look, then click with reveal:true to scroll the same control into view' : 'inspect, then look', automaticReplay: false }) };
    }
    async function request(line) {
        let q;
        if (line.length > 2048)
            throw input();
        try {
            q = JSON.parse(line);
        }
        catch {
            throw input();
        }
        if (!own(q))
            throw input();
        const keys = (...allowed) => Object.keys(q).every(k => k === 'op' || allowed.includes(k));
        if (q.op === 'close' && keys())
            return { ok: true, closing: true };
        if (q.op === 'events' && keys('waitMs') && (q.waitMs === undefined || integer(q.waitMs, 5000))) {
            if (q.waitMs)
                await page.context.pause(q.waitMs);
            return { ok: true, observation: 'received-only' };
        }
        if (q.op === 'look' && keys('scope', 'offset', 'labels') &&
            (q.scope === undefined || scopeName(q.scope)) &&
            (q.offset === undefined || integer(q.offset, 2999)) &&
            (q.labels === undefined || typeof q.labels === 'boolean'))
            return look(q.scope ?? null, q.offset ?? 0, !!q.labels);
        if (q.op === 'inspect' && keys('ref') && typeof q.ref === 'string')
            return inspect(q.ref);
        if (q.op === 'read' && keys('scope', 'limit') && scopeName(q.scope) && validLimit(q.limit))
            return read(q.scope, q.limit);
        if (q.op === 'click' && keys('ref', 'reveal', 'read', 'limit') && typeof q.ref === 'string' &&
            (q.reveal === undefined || typeof q.reveal === 'boolean') &&
            validLimit(q.limit) && (q.read === undefined ? q.limit === undefined : scopeName(q.read))) {
            const result = await click(q.ref, q.reveal === true);
            if (!result.ok || typeof q.read !== 'string')
                return result;
            // A failed observation cannot erase the already witnessed dispatch.
            try {
                return { ...result, after: await read(q.read, q.limit), automaticReplay: false };
            }
            catch {
                return { ...result, after: { ok: false, complete: false, reason: 'unavailable' }, automaticReplay: false };
            }
        }
        throw input();
    }
    return { request, counts };
}
async function run(options) {
    if (options['test-environment'] !== 'yes' || options.task !== undefined &&
        (typeof options.task !== 'string' || !options.task.trim()) ||
        options.task === undefined && (options.delivery !== undefined || options.round !== undefined))
        throw input();
    if (!options.host && !options.serial && options.task)
        tasks.fromTask(options);
    if (!options.host && !options.serial)
        throw (0, cli_common_cjs_1.invalid)('INVALID_TARGET');
    const box = inbox();
    await pages.use(options, async (page) => {
        const o = { ...options, targetId: options['target-id'], webviewSocket: options['webview-socket'],
            testEnvironment: true, chromeRecord: page.context.options.chromeRecord };
        const { request, counts } = operator(page, o);
        const lines = (0, node_readline_1.createInterface)({ input: process.stdin, crlfDelay: Infinity, terminal: false });
        const started = performance.now();
        const notices = { errors: 0, exceptions: 0, dialogs: 0, dropped: 0 };
        const send = (response) => {
            const drained = box.drain();
            for (const event of drained.events) {
                if (event.kind === 'console.error')
                    notices.errors++;
                else if (event.kind === 'exception')
                    notices.exceptions++;
                else
                    notices.dialogs++;
            }
            notices.dropped += drained.dropped;
            const closing = 'closing' in response && response.closing === true;
            console.log(JSON.stringify({ ...response, ...drained, ...(closing ? { summary: { ...counts, notices,
                        scope: 'received-only', businessResult: 'not-inferred', elapsedMs: Math.round(performance.now() - started) } } : {}) }));
        };
        const stop = () => lines.close();
        process.once('SIGINT', stop);
        process.once('SIGTERM', stop);
        const timeout = () => { send({ ok: false, reason: 'idle', closing: true }); stop(); };
        const idle = setTimeout(timeout, 300000);
        send({ ok: true, ready: true, host: page.host, document: page.documentHash, recording: !!o.task, ops: ['look', 'inspect', 'click', 'read', 'events', 'close'] });
        try {
            for await (const line of lines) {
                idle.refresh();
                try {
                    const result = await request(line);
                    if (page.interrupted?.()) {
                        send({ ...result, ok: false, closing: true, gap: 'binding-lost', automaticReplay: false });
                        process.exitCode = 1;
                        break;
                    }
                    send(result);
                    if ('closing' in result)
                        break;
                }
                catch (error) {
                    const code = error?.code;
                    const detail = require('./diagnostics.cjs').describe(error);
                    const message = require('./cli-errors.cjs').errorMessage(error);
                    const recoverable = code === 'PLAY_SESSION_INPUT' || code === 'PLAY_BUSY';
                    send({ ok: false, diagnostic: detail ?? message, closing: !recoverable,
                        ...(page.interrupted?.() ? { gap: 'binding-lost' } : {}), automaticReplay: false });
                    if (!recoverable) {
                        process.exitCode = 1;
                        break;
                    }
                }
            }
        }
        finally {
            process.off('SIGINT', stop);
            process.off('SIGTERM', stop);
            clearTimeout(idle);
            lines.close();
            process.stdin.pause();
        }
    }, { allowPointer: true, onDocumentEvent: box.onEvent });
}
