// Generated from smoke.cts by TypeScript 6.0.2; source-lf-sha256=87530dcc3129dc504bfaa76c0274cee803396116d035a931158aa3a4e72d2461
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const node_crypto_1 = require("node:crypto");
const promises_1 = require("node:timers/promises");
const pages = require("./bound-page.cjs");
const local = require("./local-evidence.cjs");
const action = require("./action.cjs");
const journey = require("./journey.cjs");
const stage = require("./stage.cjs");
const capsule = require("./capsule.cjs");
const watch = require("./watch.cjs");
const state = require("./state-diff.cjs");
const contact = require("./contact-sheet.cjs");
const receipts = require("./game-receipts.cjs");
const { fail } = local;
const object = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const under = (p, root) => p === root || p.startsWith(root + '.') || p.startsWith(root + '[');
const invalid = () => fail('SMOKE_PLAN');
const casesLimit = 12;
const quietMs = 950;
function referenced(base, name) {
    if (typeof name !== 'string' || !name || name.length > 320 || /[:\\\u0000-\u001f]/.test(name) ||
        path.isAbsolute(name) || name.split('/').includes('..'))
        throw fail('SMOKE_FILE');
    try {
        const input = path.join(base, name);
        if (!fs.lstatSync(input).isFile())
            throw fail('SMOKE_FILE');
        const relative = path.relative(fs.realpathSync(base), fs.realpathSync(input));
        if (path.isAbsolute(relative) || relative.split(path.sep).includes('..'))
            throw fail('SMOKE_FILE');
        return input;
    }
    catch {
        throw fail('SMOKE_FILE');
    }
}
function load(file) {
    const raw = local.json(file, 128 * 1024, 'SMOKE_FILE');
    if (!object(raw) || Object.keys(raw).length !== 1 || !Array.isArray(raw.cases) || !raw.cases.length || raw.cases.length > casesLimit)
        throw invalid();
    const seen = new Set(), base = path.dirname(path.resolve(file));
    return raw.cases.map((entry, i) => {
        let field = 'cases';
        try {
            if (!object(entry) || Object.keys(entry).some(k => !['name', 'stage', 'capsule', 'action', 'paths', 'ignore', 'expect', 'waitFor', 'sheet'].includes(k)) ||
                (entry.stage === undefined) === (entry.capsule === undefined) || typeof entry.name !== 'string' || !/^[A-Za-z0-9_-]{1,48}$/.test(entry.name) ||
                seen.has(entry.name) || entry.sheet !== undefined && typeof entry.sheet !== 'boolean' ||
                entry.paths !== undefined && !Array.isArray(entry.paths) || entry.ignore !== undefined && !Array.isArray(entry.ignore))
                throw invalid();
            seen.add(entry.name);
            field = entry.capsule !== undefined ? 'capsule' : 'stage';
            const scene = entry.capsule !== undefined ? { stored: capsule.read(referenced(base, entry.capsule)) } :
                { recipe: stage.recipe(typeof entry.stage === 'string' ? local.json(referenced(base, entry.stage), 32768, 'SMOKE_FILE') : entry.stage) };
            field = 'action';
            const operation = entry.action === undefined ? undefined : action.validate(entry.action);
            if (operation && operation.type !== 'web-click' && operation.type !== 'web-input')
                throw invalid();
            field = 'paths';
            const scope = state.selection({ paths: entry.paths, ignore: entry.ignore });
            field = 'expect';
            stage.fields(entry.expect);
            const expect = (entry.expect ?? {});
            const keys = Object.keys(expect);
            if (keys.some(k => scope.ignore.some(r => under(k, r) || under(r, k)) || scope.paths.length && !scope.paths.some(r => under(k, r))))
                throw invalid();
            let signal;
            if (entry.waitFor !== undefined) {
                field = 'waitFor';
                if (!object(entry.waitFor) || 'type' in entry.waitFor || 'milliseconds' in entry.waitFor)
                    throw invalid();
                journey.validate({ schemaVersion: 1, steps: [{ type: 'wait', ...entry.waitFor }] });
                signal = entry.waitFor;
            }
            if (!signal && !keys.length && (operation || !entry.sheet)) {
                field = 'expect';
                throw invalid();
            }
            return { name: entry.name, entry: scene, operation, scope, expect, signal, sheet: entry.sheet === true };
        }
        catch (e) {
            const localCode = e?.code === 'SMOKE_FILE' ? 'SMOKE_FILE' : 'SMOKE_PLAN';
            throw Object.assign(fail(localCode), { caseIndex: i + 1, caseField: field });
        }
    });
}
function describe(cases, prefs) {
    return { schemaVersion: 1, kind: 'smoke', sha256: pages.digest({ cases, prefs }), automaticReplay: false, requiresPrivacyReview: true,
        requiresMetrics: cases.some(c => c.sheet), quietMs, cases: cases.map((c, i) => ({
            index: i + 1, nameHash: local.sha(c.name), entry: 'recipe' in c.entry ? 'stage' : 'capsule', entryHash: pages.digest(c.entry),
            action: c.operation ? action.summary(c.operation) : null, wait: !!c.signal, checks: Object.keys(c.expect).length,
            selected: c.scope.paths.length || 'all', ignored: c.scope.ignore.length, sheet: c.sheet
        })) };
}
function unmatched(snapshot, expect) {
    const rows = new Map(snapshot.rows);
    return Object.entries(expect).flatMap(([k, v], index) => {
        const found = rows.get(k);
        const ok = typeof v === 'string' ? object(found) && found.type === 'text' && found.sha256 === local.sha(v) : Object.is(found, v);
        return ok ? [] : [index];
    });
}
async function signal(page, check) {
    const value = await page.evaluate('(' + journey.waitProbe.toString() + ')(' + JSON.stringify(check.selector) + ',' +
        JSON.stringify(check.condition) + ')');
    if (typeof value?.satisfied !== 'boolean')
        throw fail('SMOKE_SIGNAL');
    return value.satisfied;
}
async function verifyAction(page, c, dir, keys, report, check, retain) {
    return capsule.handle(page, async (call, objectId) => {
        const inspected = capsule.checked(await capsule.observation(call, { mode: 'inspect', keys }));
        const before = await state.capture(page, page.documentHash, c.scope);
        report.baseline = { sha256: before.sha256, gaps: before.gaps, ignored: before.ignored };
        if (!state.compare(before, before).complete)
            throw fail('STATE_INCOMPLETE');
        retain(before);
        if (!c.operation)
            return before;
        let already = false;
        if (c.signal)
            already = await signal(page, c.signal);
        if ((!c.signal || already) && !unmatched(before, c.expect).length)
            throw fail('SMOKE_ALREADY');
        const attempt = (0, node_crypto_1.randomUUID)();
        await check();
        report.step = 'action';
        local.save(path.join(dir, 'action-intent.json'), { attempt, status: 'dispatch-may-follow', before: before.sha256,
            documentHash: page.documentHash, summary: action.summary(c.operation), automaticReplay: false });
        page.context.resetSideEffect();
        const webGuard = {
            objectId, source: 'if(!observedRoot.beginAction(...observedInputs,node,' + JSON.stringify(c.operation.type) + '))return {ok:false,guardRejected:true};',
            arguments: [{ value: attempt }, { value: keys }, { value: receipts.namespace }]
        };
        try {
            report.dispatch = 'unknown';
            await action.execute(Object.assign(Object.create(page.context), { webGuard }), c.operation);
            report.dispatch = 'acknowledged';
        }
        catch (e) {
            if (e?.notDispatched || !page.context.actionDispatched) {
                report.dispatch = 'not-dispatched';
                throw fail('SMOKE_REJECTED');
            }
            throw fail('SMOKE_UNKNOWN');
        }
        report.step = 'action-readback';
        try {
            const observed = capsule.checked(await capsule.observation(call, { mode: 'verify', attempt, keys }));
            if (inspected.secret !== observed.secret || observed.snapshot.story !== inspected.snapshot.story ||
                inspected.snapshot.engine !== observed.snapshot.engine)
                throw fail('SMOKE_UNKNOWN');
            local.save(path.join(dir, 'action-readback.json'), { attempt, after: pages.digest(observed.snapshot),
                documentHash: page.documentHash, dispatch: report.dispatch, businessOutcome: 'not-inferred' });
            if ((await call({ mode: 'finish', attempt, keys })).status !== 'confirmed')
                throw fail('SMOKE_UNKNOWN');
        }
        catch {
            throw fail('SMOKE_UNKNOWN');
        }
        return before;
    });
}
const findings = ['SMOKE_ALREADY', 'SMOKE_WAIT', 'SMOKE_REJECTED', 'SMOKE_INCIDENT', 'SMOKE_UNEXPECTED', 'SMOKE_EXPECT', 'STATE_INCOMPLETE', 'STAGE_EXPECTATION'];
const uncertain = ['SMOKE_UNKNOWN', 'CAPSULE_UNKNOWN', 'STAGE_UNKNOWN', 'STAGE_CAPTURE'];
function reason(error) {
    const code = error?.code;
    return typeof code === 'string' && [...findings, ...uncertain, 'CAPSULE_GOAL', 'CAPSULE_DOCUMENT', 'CAPSULE_INTEGRITY',
        'CAPSULE_UNSAFE', 'CAPSULE_ENVIRONMENT', 'STAGE_FIELD', 'STAGE_PASSAGE', 'WATCH_INCOMPLETE', 'WATCH_PROBE',
        'PC_DOCUMENT_CHANGED', 'PC_TARGET_CHANGED', 'STATE_MISMATCH', 'STATE_UNAVAILABLE', 'SHEET_INCOMPLETE', 'SHEET_SCALE',
        'SHEET_VIEWPORT', 'SHEET_CLEANUP', 'SHEET_COMPOSE', 'SHEET_PILLOW', 'SMOKE_SIGNAL', 'OUTPUT_EXISTS', 'PAGE_CLEANUP_UNKNOWN'].includes(code)
        ? code : 'SMOKE_CAPTURE';
}
async function quiet(check) {
    const until = performance.now() + quietMs;
    await check();
    do {
        await (0, promises_1.setTimeout)(Math.max(1, Math.min(250, until - performance.now())));
        await check();
    } while (performance.now() < until);
}
async function confirm(page, c, before, dir, report, afterSheet) {
    const after = await state.capture(page, page.documentHash, c.scope);
    const delta = state.compare(before, after);
    const prefix = afterSheet ? 'sheet-' : '';
    const unexpected = delta.changes.filter(x => !Object.hasOwn(c.expect, x.path));
    const unmet = unmatched(after, c.expect);
    report[afterSheet ? 'afterSheet' : 'delta'] = state.summary(delta);
    report.unexpected = unexpected.length;
    report.unmet = unmet;
    local.save(path.join(dir, prefix + 'state-diff.json'), { ...delta, unexpected: unexpected.map(v => v.path), unmet });
    if (!delta.complete)
        throw fail('STATE_INCOMPLETE');
    if (unexpected.length)
        throw fail('SMOKE_UNEXPECTED');
    if (unmet.length)
        throw fail('SMOKE_EXPECT');
    if (c.signal && !await signal(page, c.signal)) {
        report.wait = 'lost';
        throw fail('SMOKE_WAIT');
    }
}
async function exercise(page, c, dir, prefs, log, index) {
    local.directory(dir);
    const report = { schemaVersion: 1, kind: 'smoke-case', index, documentHash: page.documentHash,
        status: 'not-run', step: 'monitor', watch: 'not-started', dispatch: 'not-dispatched', wait: 'not-run', automaticReplay: false,
        requiresPrivacyReview: true };
    const keys = 'stored' in c.entry ? c.entry.stored.keys : prefs;
    let baseline;
    let primary;
    try {
        await watch.monitor(page, log, 120000, async (sample) => {
            report.watch = 'watching';
            const check = async () => {
                if (report.watch === 'incident')
                    throw fail('SMOKE_INCIDENT');
                const current = await sample();
                if (!current.trigger)
                    return;
                report.watch = 'incident';
                report.trigger = current.trigger.kind;
                await watch.record(page, path.join(dir, 'incident'), current.trigger, current.steps, current.tail, keys);
                throw fail('SMOKE_INCIDENT');
            };
            try {
                await check();
                const entryDir = path.join(dir, 'entry');
                if ('stored' in c.entry) {
                    report.step = 'jump';
                    report.entry = await capsule.jump(page, entryDir, c.entry.stored);
                }
                else {
                    report.step = 'stage';
                    report.entry = await stage.enter(page, c.entry.recipe, entryDir, false, keys);
                }
                await check();
                report.step = 'baseline';
                const before = await verifyAction(page, c, dir, keys, report, check, value => { baseline = value; });
                await check();
                if (c.signal) {
                    report.step = 'wait';
                    const until = performance.now() + c.signal.timeoutMs;
                    for (;;) {
                        const satisfied = performance.now() < until && await signal(page, c.signal);
                        // CDP can return a true sample after the browser was blocked.
                        // Count the response against the same monotonic deadline.
                        if (performance.now() >= until) {
                            report.wait = 'timeout';
                            throw fail('SMOKE_WAIT');
                        }
                        if (satisfied) {
                            report.wait = 'satisfied';
                            break;
                        }
                        await (0, promises_1.setTimeout)(Math.min(120, Math.max(1, until - performance.now())));
                        await check();
                    }
                }
                report.step = 'state';
                await quiet(check);
                await confirm(page, c, before, dir, report, false);
                await check();
                if (c.sheet) {
                    report.step = 'sheet';
                    const print = await contact.onPage(page, path.join(dir, 'sheet'), check);
                    report.sheet = { sha256: print.sheet?.sha256, observedViewportRestored: print.observedViewportRestored,
                        samples: print.profiles.flatMap(p => p.samples?.map(s => ({ name: p.name, percent: s.percent, overflowPx: s.overflowPx })) ?? []) };
                    report.step = 'sheet-readback';
                    await quiet(check);
                    await confirm(page, c, before, dir, report, true);
                }
                report.step = 'final-readback';
                await capsule.handle(page, async (call) => { capsule.checked(await capsule.observation(call, { mode: 'inspect', keys })); });
                await check();
                report.watch = 'quiet';
            }
            catch (error) {
                // A failed business check can coincide with a renderer incident.
                // Preserve both and never overwrite an unknown dispatch classification.
                primary = error;
                if (report.watch === 'watching') {
                    try {
                        await check();
                        report.watch = 'stopped-early';
                    }
                    catch (incident) {
                        report.watchReason = reason(incident);
                        if (!uncertain.includes(reason(error))) {
                            primary = incident;
                            throw incident;
                        }
                    }
                }
                if (report.watch === 'incident' && reason(error) === 'SHEET_INCOMPLETE') {
                    primary = fail('SMOKE_INCIDENT');
                    throw primary;
                }
                throw error;
            }
        });
        report.status = 'passed';
        report.step = 'complete';
    }
    catch (error) {
        // Releasing a CDP handle may fail after a document change. Keep the
        // original action outcome and record any cleanup problem separately.
        if (primary && primary !== error)
            report.watchCleanup = reason(error);
        const code = reason(primary ?? error);
        report.reason = code;
        if (baseline && report.dispatch !== 'not-dispatched' && !report.delta) {
            try {
                const observed = await state.capture(page, page.documentHash, c.scope);
                const delta = state.compare(baseline, observed);
                report.unsettled = local.save(path.join(dir, 'unsettled-state-diff.json'), { ...delta, settled: false, businessOutcome: 'unknown' });
            }
            catch {
                report.unsettled = 'unavailable';
            }
        }
        report.status = uncertain.includes(code) || report.dispatch === 'unknown' ? 'unknown' : 'failed';
    }
    const evidence = local.save(path.join(dir, 'manifest.json'), report);
    return { status: report.status, step: report.step, reason: report.reason, sha256: evidence.sha256 };
}
async function run(o) {
    const out = local.fresh(o.out);
    if (!o.file)
        throw fail('SMOKE_FILE');
    const cases = load(o.file), prefs = capsule.preferences(o.prefs);
    const plan = describe(cases, prefs);
    if (o.plan) {
        local.directory(out);
        local.save(path.join(out, 'manifest.json'), { ...plan, status: 'planned' });
        return { status: 'planned', cases: cases.length, requiresMetrics: plan.requiresMetrics, automaticReplay: false };
    }
    if (o['test-environment'] !== 'yes')
        throw fail('TEST_ONLY');
    if (plan.requiresMetrics ? o['exclusive-metrics'] !== 'yes' : o['exclusive-metrics'] !== undefined)
        throw fail('SMOKE_METRICS');
    if (o.endpoint !== undefined || o.host !== 'chrome' && !o['target-id'])
        throw fail('INVALID_TARGET');
    if (plan.requiresMetrics)
        contact.preflight(out);
    local.directory(out);
    local.save(path.join(out, 'plan.json'), plan);
    const summary = { ...plan, cases: plan.cases.map(c => ({ ...c, status: 'not-run' })), documentHash: null,
        status: 'not-started', completed: 0, reason: undefined, stoppedAt: undefined };
    let active;
    try {
        await pages.use(o, async (page) => {
            summary.documentHash = page.documentHash;
            // Validate all signed inputs before the first mutable case. Recheck at use.
            for (const c of cases)
                if ('stored' in c.entry)
                    await capsule.preflight(page, c.entry.stored);
            for (const [index, c] of cases.entries()) {
                const log = watch.trace();
                active = log.onEvent;
                summary.stoppedAt = index + 1;
                const result = await exercise(page, c, path.join(out, 'case-' + (index + 1)), prefs, log, index + 1);
                active = undefined;
                Object.assign(summary.cases[index], result);
                if (result.status !== 'passed') {
                    summary.status = result.status;
                    summary.reason = result.reason;
                    return;
                }
                summary.completed++;
            }
            summary.stoppedAt = undefined;
        }, { allowMetrics: plan.requiresMetrics, onDocumentEvent: (method, params) => active?.(method, params) });
        if (summary.completed === cases.length)
            summary.status = 'passed';
    }
    catch (error) {
        summary.reason = reason(error);
        if (summary.status !== 'unknown')
            summary.status = 'failed';
        throw error;
    }
    finally {
        local.save(path.join(out, 'manifest.json'), summary);
    }
    return { status: summary.status, completed: summary.completed, total: cases.length, stoppedAt: summary.stoppedAt,
        reason: summary.reason, automaticReplay: false };
}
const smoke = { run, findings };
module.exports = smoke;
