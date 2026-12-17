// Generated from game-goal.cts by TypeScript 6.0.2; source-lf-sha256=813aafe24eb0c117715502e70c18b6c023366e29e37562ac1374b4a2809f87dd
"use strict";
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const { randomUUID, createHash } = require('node:crypto');
const semantic = require('./game-semantic.cjs'), site = require('./game-dol-provider.cjs'), collectors = require('./collectors.cjs');
const receipts = require('./game-receipts.cjs');
const capabilities = require('./game-capabilities.cjs');
const { withinSpend, combinedLimit } = require('./game-spend.cjs');
const { validate, provider, probe, candidates } = capabilities;
const hash = (v) => createHash('sha256').update(JSON.stringify(v)).digest('hex');
const keys = (v, allowed) => v && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).every(k => allowed.includes(k));
function readJson(file, max = 65536) { if (!fs.statSync(file).isFile() || fs.statSync(file).size > max)
    throw Error('Invalid or oversized local record'); return JSON.parse(fs.readFileSync(file, 'utf8')); }
function loadLegacy(dir) {
    const state = readJson(path.join(dir, 'goal.json'), 262144);
    validate(state.request);
    if (state.experimental !== true || !/^[a-f0-9-]{36}$/.test(state.id || '') || !Number.isFinite(state.deadline) || !Number.isSafeInteger(state.actions) ||
        !Number.isSafeInteger(state.observations) || state.actions < 0 || state.observations < 0 || state.actions > state.request.budget.maxActions || state.observations > state.request.budget.maxObservations ||
        !Array.isArray(state.events) || state.events.length > 256 || !keys(state.target, ['serial', 'package', 'userId', 'targetId', 'webviewSocket']) ||
        typeof state.target.serial !== 'string' || !/^[\w.:-]{1,128}$/.test(state.target.serial) || !/^[A-Za-z][A-Za-z0-9_]*(?:\.[A-Za-z][A-Za-z0-9_]*)+$/.test(state.target.package || '') ||
        !/^\d+$/.test(state.target.userId || '') || !['active', 'paused', 'completed', 'exhausted', 'needs-result-interpretation'].includes(state.status) ||
        !Number.isFinite(Date.parse(state.startedAt)) || state.deadline !== Date.parse(state.startedAt) + state.request.budget.timeoutMs)
        throw Error('Invalid Goal journal');
    return state;
}
function validateSelection(selected, intent, g) {
    if (!semantic.intents.includes(intent))
        throw Error('Unreviewed Gameplay intent');
    const owner = capabilities.capability({ selected });
    owner.validateAction(selected, intent, g);
    return owner;
}
function loadRuntime() {
    try {
        return require('./game-runtime.cjs').Runtime;
    }
    catch (e) {
        if (e.code === 'ERR_UNKNOWN_BUILTIN_MODULE' || e.code === 'MODULE_NOT_FOUND')
            throw Object.assign(Error('Gameplay Runtime requires XState and Node SQLite. Use Node.js 26+ and run npm ci --ignore-scripts --no-audit --no-fund in the Tools root. Generic diagnostics remain available.'), { code: 'GAMEPLAY_RUNTIME_UNAVAILABLE' });
        throw e;
    }
}
function open(store, overrides = {}) {
    if (!path.isAbsolute(store))
        throw Error('Absolute shared Store required');
    const Runtime = loadRuntime();
    return new Runtime(store, { provider, leaseMs: 120000, ...overrides.runtime });
}
function link(dir) {
    const l = readJson(path.join(path.resolve(dir), 'goal.json'), 262144);
    if (l.format !== 'paisley-session-link')
        throw Error('Foundation history is read-only; start a new scoped Goal. No automatic migration or unknown-result dismissal.');
    if (l.version !== 2 || !path.isAbsolute(l.store) || !/^[-a-f0-9]{36}$/.test(l.sessionId))
        throw Error('Invalid Session link');
    // An existing Goal must not let Runtime initialization replace a missing ledger.
    try {
        const stat = fs.statSync(l.store);
        if (!stat.isFile() || stat.size === 0)
            throw Error('Unavailable Store');
    }
    catch {
        throw Object.assign(Error('Original Session Store unavailable'), { code: 'SESSION_STORE_UNAVAILABLE' });
    }
    return l;
}
function status(dir) { const raw = readJson(path.join(path.resolve(dir), 'goal.json'), 262144); if (raw.format !== 'paisley-session-link')
    return { ...loadLegacy(path.resolve(dir)), readOnly: true }; const l = link(dir), r = open(l.store); try {
    return r.status(l.sessionId);
}
finally {
    r.close();
} }
function decisionView(raw) {
    const decision = raw;
    if (!decision)
        return null;
    return { ...decision, scene: { ...decision.scene, choices: decision.scene.choices.map(capabilities.publicDescriptor), facts: { ...decision.scene.facts, choices: decision.scene.facts.choices.map(({ selector, ...choice }) => choice) } },
        // A stored old request may lack the new envelope. Preserve its historical
        // fields; freshly observed decisions always have a persisted descriptor.
        outcomes: (decision.outcomes ?? []).map(outcome => outcome.descriptor ? capabilities.publicOutcome(outcome) : outcome) };
}
function view(raw) {
    const s = raw;
    if (s.readOnly)
        return { experimental: true, goalId: s.id, status: 'foundation-history', readOnly: true, proof: s.proof || null, pending: !!s.pending, next: 'start-a-new-scoped-goal' };
    const memory = require('./game-runtime.cjs').memoryView(s);
    const combinedProof = capabilities.publicProof(s);
    const effects = s.openEffects ?? [], uuid = (value) => typeof value === 'string' && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(value) ? value : null;
    const pendingEffects = { scope: 'target', count: effects.length, truncated: effects.length > 32, items: effects.slice(0, 32).map(e => ({
            effectId: uuid(e?.id), sessionId: uuid(e?.sessionId), owner: uuid(e?.sessionId) ? e.sessionId === s.id ? 'current-session' : 'other-session' : 'unknown',
            status: ['prepared', 'dispatching', 'acknowledged'].includes(e?.status) ? e.status : 'unknown',
            actionKind: semantic.intents.includes(e?.action?.kind) ? e.action.kind : 'unknown',
            provider: ['native-dol', 'clothing', 'project-experiment'].includes(e?.action?.capability?.provider) ? e.action.capability.provider : 'unknown',
        })) };
    const state = s.machine.value;
    return { experimental: true, runtimeVersion: 2, goalId: s.id, epoch: s.epoch, revision: s.revision, status: state === 'completed' ? 'completed' : s.stopReason === 'checkpoint-failed' ? 'failed' : s.stopReason === 'cancelled' ? 'cancelled' : s.stopReason ? 'exhausted' : state === 'paused' ? 'paused' : state === 'reconciling' ? 'needs-result-interpretation' : 'active', phase: state, actions: s.actions, observations: s.observations, pending: !!effects.length, pendingEffects, resourceGeneration: s.resourceGeneration ?? null, resourceStatus: s.resource?.status ?? null, historicalPendingEffects: (s.historicalOpenEffects ?? []).map(e => ({ effectId: uuid(e.id), sessionId: uuid(e.sessionId), status: e.status, resourceGeneration: e.resourceGeneration ?? null })), proof: combinedProof, reason: s.pauseReason || s.stopReason || null, decision: decisionView(s.decision), budget: { deadline: s.deadline, maxSpend: s.config.budget.maxSpend, spent: s.spent, reserved: s.reserved, actualSpendExceeded: !withinSpend(s.spent, s.config.budget.maxSpend) }, reconciliation: { reads: s.reconciliationReads ?? 0, maxReads: 8, error: s.reconciliationError ?? null }, checkpoints: s.checkpoints, requiredCheckpoints: s.config.requiredCheckpoints || [], routes: s.routes || [], ...memory };
}
async function start(options, rawRequest, overrides = {}) {
    const request = validate(rawRequest);
    if (options.testEnvironment !== true || !options.out)
        throw Error('Explicit tested Goal target required');
    loadRuntime(); // Fail before ADB, output creation or a Session when Gameplay prerequisites are missing.
    const chrome = options.host === 'chrome', chromeRecord = chrome ? require('./host-options.cjs').chrome(options, { gameplay: true }) : null;
    const userId = chrome ? null : (await (overrides.adb || collectors.android(options))('shell', 'am', 'get-current-user')).toString().trim();
    const authorization = request.scope ?? request.goal.scope;
    if (chrome) {
        if (authorization)
            require('./game-scope.cjs').assertSessionTarget(authorization, chromeRecord.target);
        await verifyChrome(chromeRecord.target);
    }
    else if (authorization)
        require('./game-scope.cjs').assertTarget(options, { scope: authorization }, userId, (await (overrides.adb || collectors.android(options))('shell', 'dumpsys', 'package', options.package)).toString());
    const store = options.store || process.env.PAISLEY_PARK_STORE || path.join(process.env.LOCALAPPDATA || os.homedir(), 'PaisleyPark', 'sessions-v2.sqlite');
    const r = open(store, overrides);
    let s;
    try {
        const t = chrome ? chromeRecord.target : { serial: options.serial, package: options.package, userId };
        const resource = chrome ? null : r.resource(hash([t.serial, t.package, t.userId]));
        const resourceProof = resource ? await require('./game-resource.cjs').snapshot(overrides.adb || collectors.android(options), t, authorization, resource) : undefined;
        const nativeIdentityProof = chrome || resource ? undefined : await require('./game-resource.cjs').identity(overrides.adb || collectors.android(options), t, authorization);
        fs.mkdirSync(path.resolve(options.out));
        s = r.start(chrome ? chromeRecord.target : { serial: options.serial, package: options.package, userId, ...(options.targetId ? { targetId: options.targetId } : {}), ...(options.webviewSocket ? { webviewSocket: options.webviewSocket } : {}) }, { mode: request.mode, ...(authorization ? { scope: authorization } : {}), goal: { description: request.description ?? request.name, ...request.goal, ...(request.goal.kind === 'purchase-one' ? { maxSpend: request.goal.maxSpend === undefined ? null : request.goal.maxSpend } : {}) }, ...(request.requiredCheckpoints === undefined ? {} : { requiredCheckpoints: request.requiredCheckpoints }), budget: { ...request.budget, maxReplans: request.budget.maxReplans ?? 192, maxSpend: combinedLimit(request.budget.maxSpend, request.goal.maxSpend) } }, { resourceProof, nativeIdentityProof });
        try {
            fs.writeFileSync(path.join(options.out, 'goal.json'), JSON.stringify({ format: 'paisley-session-link', version: 2, sessionId: s.id, store: path.resolve(store) }, null, 2), { flag: 'wx' });
        }
        catch (e) {
            r.stop(s.id, 'session-link-write-failed');
            throw e;
        }
    }
    finally {
        r.close();
    }
    return advance(options.out, { testEnvironment: true }, overrides);
}
// Watch can attach only to the original Session link. Reuse identity and
// resource validation, including the native user/app generation on Android.
function watchTarget(directory) {
    const l = link(directory), r = open(l.store);
    try {
        const s = r.status(l.sessionId);
        const t = s.target, authorization = s.config.scope ?? s.config.goal.scope;
        if (authorization)
            require('./game-scope.cjs').assertSessionTarget(authorization, t);
        if (t.host !== 'chrome' && (!t.targetId || !t.webviewSocket))
            throw Error('Original Android selectors required');
        const host = require('./host-options.cjs').fromTarget(t);
        const options = { ...host, ...(t.host === 'chrome' ? {} : { 'target-id': t.targetId, 'webview-socket': t.webviewSocket }),
            'test-environment': 'yes', gameplay: true, authorization };
        const check = async () => {
            r.checkWatch(s.id, s.revision);
            if (t.host !== 'chrome')
                await verifyResource(r, s, options, {});
            r.checkWatch(s.id, s.revision);
        };
        return { options, check, close: () => r.close() };
    }
    catch (error) {
        r.close();
        throw error;
    }
}
function rejectionReceipts(raw) { const effects = raw; return effects.filter(e => e.status === 'dispatching' && e.ack?.dispatch === 'not-dispatched').map(e => ({ attemptId: e.id, outcome: 'not-occurred', remoteClosed: true, spent: 0, source: 'reviewed claimed synchronous guard rejection' })); }
async function verifyChrome(target) {
    const host = new (require('./chrome-host.cjs').ChromeHost)(target);
    try {
        await host.open();
        await host.assertBound();
    }
    finally {
        host.close();
    }
}
async function verifyResource(r, s, options, overrides) {
    r.assertResource(s);
    if (s.target.host === 'chrome') {
        if (s.nativeIdentity || s.resourceGeneration)
            throw Error('Chrome Session has Android resource identity');
        if (options.authorization)
            require('./game-scope.cjs').assertSessionTarget(options.authorization, s.target);
        await verifyChrome(s.target);
        return;
    }
    if (!s.resourceGeneration) {
        if (!s.nativeIdentity)
            throw Error('Original native resource identity unavailable for this historical Session');
        const proof = await require('./game-resource.cjs').identity(overrides.adb || collectors.android(options), s.target, options.authorization);
        if (proof.id !== s.nativeIdentity)
            throw Error('Native data generation changed');
        r.assertResource(s);
        return;
    }
    const proof = await require('./game-resource.cjs').snapshot(overrides.adb || collectors.android(options), s.target, options.authorization, r.resource(s.targetKey));
    if (proof.id !== s.resourceGeneration)
        throw Error('Session native data generation changed');
    r.assertResource(s);
}
async function recoverWithMaintenance(r, s, client, dir, effects) {
    const candidates = r.receiptRetirements(s.id);
    if (candidates.length) {
        let summary;
        try {
            const result = await require('./game-receipts.cjs').cleanup(client, candidates);
            r.confirmReceiptRetirements(s.id, result.retired);
            summary = { status: result.available ? 'available' : 'unavailable', candidates: candidates.length, retired: result.retired.length, remaining: result.remaining, capacity: result.capacity };
        }
        catch {
            summary = { status: 'failed', candidates: candidates.length, retired: 0, capacity: 64 };
        }
        // Maintenance is after durable settlement; failure neither settles nor replays.
        fs.writeFileSync(path.join(dir, 'receipt-maintenance-' + randomUUID() + '.json'), JSON.stringify(summary, null, 2), { flag: 'wx' });
    }
    return receipts.recover(client, effects);
}
async function dispatchReady(r, s, dir, overrides = {}) {
    if (s.machine.value !== 'ready' || !s.proposal)
        throw Error('No current accepted Decision');
    const approvedOwner = capabilities.validateDescriptor(s.proposal.action, s.config.goal);
    approvedOwner.assertTerminalSupport?.(s.proposal.action.selected);
    // A visible control is not a declared Outcome producer. Do not create an
    // uncloseable effect merely because the raw Action runner can click it.
    if (!approvedOwner.prepare && typeof overrides.readOutcome !== 'function')
        return view(r.pause(s.id, 'reviewed-action-outcome-unavailable'));
    // Measured native shop attestation takes 84s; retain the existing bounded Journey window.
    const authorization = s.config.scope ?? s.config.goal.scope, executionWindow = require('./game-native-save.cjs').authorized(authorization) ? 120000 : 30000;
    const options = { ...require('./host-options.cjs').fromTarget(s.target), testEnvironment: true, gameplay: true, authorization, ...(s.config.goal.kind === 'project-experiment' ? { projectGoal: s.config.goal } : {}), timeoutMs: Math.max(1, Math.min(executionWindow, s.deadline - Date.now())) };
    await verifyResource(r, s, options, overrides);
    const e = r.prepare(s.id, { expected: s });
    if (!e)
        return view(r.status(s.id));
    const descriptor = e.action, selected = descriptor.selected, intent = descriptor.kind, rawOwner = capabilities.validateDescriptor(descriptor, s.config.goal), scene = s.scene;
    const owner = rawOwner;
    options.projectIntent = intent;
    if (e.sceneRevision !== scene.revision)
        throw Error('Reserved Scene mismatch');
    const postReservation = r.reserveObservation(s.id);
    if (!postReservation)
        return view(r.status(s.id));
    const out = path.join(dir, 'action-' + e.id);
    let report, binding;
    await r.dispatch(e.id, async (attempt, claim) => {
        report = await site.act({ ...options, out }, owner.prepare ? null : selected, intent, { ...overrides,
            bindExecution: value => { binding = r.bindExecution(e.id, value).executionBinding; },
            reserve: () => { const claimed = claim(); if (binding && JSON.stringify(claimed.executionBinding) !== JSON.stringify(binding))
                throw Error('Claimed execution binding changed'); },
            expectedScene: scene.facts, probeGoal: probe(s.config.goal), probeOutcome: client => recoverWithMaintenance(r, s, client, dir, [r.effect(e.id)]),
            probeCapabilities: client => capabilities.observe(client, s.config.goal), authorizeCostedControl: mapped => capabilities.authorizeCostedControl(mapped, descriptor, s.config.goal),
            ...(owner.prepare ? { prepareAction: client => owner.prepare(client, descriptor, s.config.goal, e.id, { scope: options.authorization }) } : {}) });
        return { dispatch: report.dispatch, record: 'action-' + e.id + '/semantic.json', reason: report.reason || report.status };
    }, { deferred: true });
    const actionReport = report;
    // Not-dispatched is an authoritative preflight/guard rejection. Ack alone never closes a business effect.
    const effect = r.effect(e.id), closing = [...rejectionReceipts([effect]), ...(actionReport?.effectReceipts || [])];
    let post = actionReport?.after?.domAgrees && actionReport.goalProof?.status === 'available' ? { gameplay: actionReport.after, goalProof: actionReport.goalProof, capabilities: actionReport.capabilities } : null;
    if (!post) {
        const reread = await site.observe({ ...options, out: path.join(dir, 'observation-' + randomUUID()) }, { ...overrides, probeGoal: probe(s.config.goal), probeOutcome: client => recoverWithMaintenance(r, s, client, dir, [effect]), probeCapabilities: client => capabilities.observe(client, s.config.goal) });
        if (reread.status === 'observed' && reread.gameplay?.domAgrees && reread.goalProof?.status === 'available') {
            post = reread;
            closing.push(...(reread.effectReceipts || []));
        }
    }
    if (!post)
        return view(r.failObservation(s.id, postReservation, 'reliable-post-action-observation-unavailable'));
    const after = { ...scene, revision: s.epoch + 1, choices: capabilities.choicesFrom(post, s.epoch + 1, s.config.goal), facts: post.gameplay, location: post.gameplay.location || 'unknown', goalProof: post.goalProof };
    if (overrides.readOutcome)
        closing.push(...await overrides.readOutcome([effect], report, s));
    await verifyResource(r, s, options, overrides);
    s = r.observe(s.id, after, closing, { reservation: postReservation });
    if (['blocked', 'paused'].includes(actionReport?.status) && !s.stopReason && s.machine.value !== 'completed')
        s = r.pause(s.id, actionReport.reason || 'execution-interrupted');
    return view(s);
}
async function advance(directory, settings, overrides = {}) {
    if (settings.testEnvironment !== true)
        throw Error('Goal execution requires explicit test environment');
    if (settings.reconcile !== undefined || settings.evidence !== undefined)
        throw Error('Model interpretation cannot settle shared effects; a reviewed terminal Outcome reader is required');
    const dir = path.resolve(directory), l = link(dir), r = open(l.store, overrides);
    try {
        let s = r.status(l.sessionId);
        if (s.machine.value === 'completed')
            return view(s);
        const returnRevision = s.starAttempt ? s.revision : undefined;
        if (returnRevision !== undefined) {
            if (!settings.resume || settings.file || settings.intent)
                throw Object.assign(Error('Observe first'), { code: 'CAPSULE_UNKNOWN' });
            r.checkReturn(s.id, returnRevision);
        }
        else if (settings.resume) {
            r.resume(s.id);
            s = r.status(s.id);
        }
        if (s.stopReason)
            return view(s);
        let selected;
        if (settings.file) {
            selected = readJson(settings.file);
            validateSelection(selected, settings.intent, s.config.goal);
        }
        else if (settings.intent)
            throw Error('Intent requires an action');
        const options = { ...require('./host-options.cjs').fromTarget(s.target), testEnvironment: true, gameplay: true, authorization: s.config.scope ?? s.config.goal.scope, timeoutMs: Math.max(1, Math.min(30000, s.deadline - Date.now())) };
        await verifyResource(r, s, options, overrides);
        const reservation = returnRevision === undefined ? r.reserveObservation(s.id) : undefined;
        if (reservation === null)
            return view(r.status(s.id));
        const observed = await site.observe({ ...options, out: path.join(dir, 'observation-' + randomUUID()) }, { ...overrides, probeGoal: probe(s.config.goal), probeOutcome: returnRevision === undefined ? client => recoverWithMaintenance(r, s, client, dir, s.openEffects) : undefined, probeCapabilities: client => capabilities.observe(client, s.config.goal) });
        if (observed.status !== 'observed' || !observed.gameplay?.domAgrees || observed.goalProof?.status !== 'available') {
            if (returnRevision !== undefined)
                throw Object.assign(Error('Original observation unavailable'), { code: 'CAPSULE_UNKNOWN' });
            return view(r.failObservation(s.id, reservation, 'reliable-original-observation-unavailable'));
        }
        const choices = selected ? [capabilities.legacyDescriptor(selected, settings.intent, s.config.goal, hash([selected, settings.intent]))] : capabilities.choicesFrom(observed, s.epoch + 1, s.config.goal);
        const scene = { source: 'original DoL semantic provider', revision: s.epoch + 1, location: observed.gameplay.location || 'unknown', choices, facts: observed.gameplay, goalProof: observed.goalProof };
        // Only reviewed local Outcome readers can close dispatched attempts; CLI model narratives cannot.
        const resolutions = returnRevision !== undefined ? [] : [...rejectionReceipts(s.openEffects), ...(observed.effectReceipts || []), ...(overrides.readOutcome ? await overrides.readOutcome(s.openEffects, observed, s) : [])];
        await verifyResource(r, s, options, overrides);
        s = r.observe(s.id, scene, resolutions, { reservation, returnRevision });
        if (s.machine.value !== 'waitingDecision' || !selected)
            return view(s);
        const d = s.decision, p = { ...Object.fromEntries(['protocol', 'requestId', 'sessionId', 'bindingGeneration', 'epoch', 'revision', 'planRevision', 'memoryRevision'].map(k => [k, d[k]])), actionRef: choices[0].ref, reason: 'Reviewed legacy command adapted to the current Session request', plan: ['Execute selected current action', 'Observe original state and replan'], beliefs: [] };
        s = r.propose(s.id, p);
        return await dispatchReady(r, s, dir, overrides);
    }
    finally {
        r.close();
    }
}
function settledProjectEffect(r, s, attemptId, unavailable, expected) {
    if (typeof attemptId !== 'string')
        throw unavailable();
    let e;
    try {
        e = r.effect(attemptId);
    }
    catch {
        throw unavailable();
    }
    const selected = e.action?.selected;
    if (e.id !== attemptId || e.sessionId !== s.id || e.targetKey !== s.targetKey ||
        (e.resourceGeneration ?? null) !== (s.resourceGeneration ?? null) ||
        !require('./game-project-provider.cjs').validateReceipt(e.result, e, { goal: s.config.goal, expected: expected ?? { intent: e.action.kind, operation: selected.operation, recipeSha256: selected.recipeSha256 } }))
        throw unavailable();
    return e;
}
function operationWitness(r, s, c) {
    const unavailable = () => Object.assign(Error('No matching settled operation in this Session'), { code: 'CHECKPOINT_WITNESS_UNAVAILABLE' });
    const e = settledProjectEffect(r, s, c.attemptId, unavailable, c);
    return { attemptId: e.id, passed: true, source: 'settled project-experiment: ' + c.intent + ' ' + c.operation + ' ' + c.recipeSha256 };
}
// Compare private snapshots inside the existing Session. The decision envelope
// pins this exact selection, then prepare and the page guard reread before acting.
function checkedProposal(r, id, raw) {
    if (!raw || typeof raw !== 'object' || !Object.hasOwn(raw, 'sameStartAs'))
        return raw;
    const { sameStartAs, ...proposal } = raw;
    const s = r.status(id), g = s.config.goal;
    const mismatch = () => Object.assign(Error('Playtest requires a matching settled choice and starting state'), { code: 'PLAYTEST_START_MISMATCH' });
    // A refreshed decision has new action refs even if the scene still matches.
    // Runtime.propose repeats the full envelope check inside its write transaction.
    if (!s.decision || s.decision.requestId !== proposal.requestId)
        throw Error('Stale decision envelope');
    if (s.config.mode !== 'development' || g.kind !== 'project-experiment' || typeof sameStartAs !== 'string' || sameStartAs.length !== 36)
        throw mismatch();
    const next = s.scene?.choices?.find(c => c.ref === proposal.actionRef);
    const prior = settledProjectEffect(r, s, sameStartAs, mismatch).action;
    if (!next || !prior.selected?.recipeSha256 || prior.selected.recipeSha256 !== next.selected?.recipeSha256)
        throw mismatch();
    const project = require('./game-project-provider.cjs');
    const first = project.validateAction(prior.selected, prior.kind, g), second = project.validateAction(next.selected, next.kind, g);
    if (first.playtest?.role !== 'choice' || second.playtest?.role !== 'choice' ||
        first.playtest.location !== second.playtest.location || first.playtest.actor !== second.playtest.actor ||
        first.sources.read !== second.sources.read || JSON.stringify(prior.selected.before) !== JSON.stringify(next.selected.before))
        throw mismatch();
    return proposal;
}
function preflightCheckpoint(directory, c, overrides) {
    const l = link(directory), r = open(l.store, overrides);
    try {
        const s = r.status(l.sessionId);
        if (s.config.mode !== 'development' || !s.config.requiredCheckpoints?.includes(c?.name))
            throw Error('Invalid requested original-state checkpoint');
        if (c.predicate === 'operation-occurred') {
            if (s.config.goal.kind !== 'project-experiment' || !keys(c, ['name', 'predicate', 'intent', 'operation', 'recipeSha256', 'attemptId']) ||
                typeof c.attemptId !== 'string' || !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(c.attemptId) ||
                !semantic.intents.includes(c.intent) ||
                typeof c.operation !== 'string' || !/^[a-z][a-z0-9-]{0,63}$/.test(c.operation) ||
                typeof c.recipeSha256 !== 'string' || !/^[a-f0-9]{64}$/.test(c.recipeSha256))
                throw Error('Invalid requested operation checkpoint');
            // Do not consume an observation or attempt reconciliation for a missing witness.
            operationWitness(r, s, c);
        }
        else if (!(c.predicate === 'goal-satisfied' && keys(c, ['name', 'predicate']) ||
            c.predicate === 'scene-passage' && keys(c, ['name', 'predicate', 'passage']) && typeof c.passage === 'string' && c.passage.length <= 128)) {
            throw Error('Invalid requested original-state checkpoint');
        }
        return l;
    }
    finally {
        r.close();
    }
}
async function session(directory, operation, settings = {}, overrides = {}) {
    if (operation === 'status')
        return view(status(directory));
    if (operation === 'request' || operation === 'resume')
        return advance(directory, { testEnvironment: settings.testEnvironment, resume: operation === 'resume' }, overrides);
    if (settings.testEnvironment !== true)
        throw Error('Session changes require explicit test environment');
    if (operation === 'reconcile') {
        const dir = path.resolve(directory), l = link(dir), r = open(l.store, overrides);
        let reservation;
        try {
            const original = r.status(l.sessionId);
            if (!original.openEffects.some(e => e.sessionId === original.id))
                return view(original);
            reservation = r.reserveReconciliation(original.id);
            const s = r.status(original.id), effects = s.openEffects.filter(e => e.sessionId === s.id);
            const deadline = Date.now() + 30000, options = { ...require('./host-options.cjs').fromTarget(s.target), testEnvironment: true, gameplay: true, authorization: s.config.scope ?? s.config.goal.scope, timeoutMs: 30000, out: path.join(dir, 'reconciliation-' + randomUUID()) };
            if (s.target.host === 'chrome') {
                await verifyResource(r, s, options, overrides);
                if (Date.now() >= deadline)
                    throw Error('Reconciliation deadline');
                options.timeoutMs = Math.max(1, deadline - Date.now());
            }
            const observed = await site.observe(options, { ...overrides, probeOutcome: async (client) => {
                    // A reviewed cleanup reader shares this transport and cannot create a new execution window.
                    let timer;
                    try {
                        if (Date.now() >= deadline)
                            throw Error('Reconciliation deadline');
                        return await Promise.race([
                            (async () => [...await receipts.recover(client, effects), ...(overrides.reconcileOutcome ? await overrides.reconcileOutcome(client, effects, s) : [])])(),
                            new Promise((_, reject) => { timer = setTimeout(() => reject(Error('Reconciliation deadline')), Math.max(1, deadline - Date.now())); }),
                        ]);
                    }
                    finally {
                        clearTimeout(timer);
                    }
                } });
            if (Date.now() >= deadline || observed.status !== 'observed' || !observed.gameplay?.domAgrees)
                throw Error('Reliable reconciliation observation unavailable');
            const closing = [...rejectionReceipts(effects), ...(observed.effectReceipts || [])];
            return view(r.reconcile(s.id, closing, { reservation }));
        }
        catch (error) {
            if (reservation) {
                try {
                    return view(r.failReconciliation(l.sessionId, reservation, 'reviewed-reconciliation-read-or-result-failed'));
                }
                catch { /* A replaced lease/reservation must not accept this late read. */ }
            }
            throw error;
        }
        finally {
            r.close();
        }
    }
    let checkpoint, checkpointObservation;
    if (operation === 'checkpoint') {
        checkpoint = readJson(settings.file);
        const original = preflightCheckpoint(directory, checkpoint, overrides);
        const current = await advance(directory, { testEnvironment: true }, overrides);
        if (!('phase' in current) || current.phase !== 'waitingDecision')
            return current;
        if (current.goalId !== original.sessionId || !current.decision)
            throw Error('Stale checkpoint observation');
        checkpointObservation = { original, revision: current.revision, passed: checkpoint.predicate === 'goal-satisfied' ?
                current.proof.satisfied : checkpoint.predicate === 'scene-passage' && current.decision.scene.facts.passage === checkpoint.passage };
    }
    const dir = path.resolve(directory), l = link(dir), r = open(l.store, overrides);
    try {
        if (operation === 'propose') {
            const raw = readJson(settings.file);
            const proposal = checkedProposal(r, l.sessionId, raw);
            const accepted = view(r.propose(l.sessionId, proposal));
            return proposal === raw ? accepted : { ...accepted, matchedStartAttemptId: raw.sameStartAs };
        }
        if (operation === 'dispatch')
            return await dispatchReady(r, r.status(l.sessionId), dir, overrides);
        if (operation === 'cancel')
            return view({ ...r.stop(l.sessionId), openEffects: r.status(l.sessionId).openEffects });
        if (operation === 'checkpoint') {
            if (l.sessionId !== checkpointObservation.original.sessionId || l.store !== checkpointObservation.original.store)
                throw Error('Stale checkpoint observation');
            const s = r.status(l.sessionId);
            await verifyResource(r, s, { ...s.target, authorization: s.config.scope ?? s.config.goal.scope }, overrides);
            const proof = checkpoint.predicate === 'operation-occurred' ? operationWitness(r, s, checkpoint) :
                { passed: checkpointObservation.passed, source: 'fresh original DoL state: ' + checkpoint.predicate };
            return view(r.checkpoint(l.sessionId, { name: checkpoint.name, ...proof }, { revision: checkpointObservation.revision }));
        }
        throw Error('Unsupported Session operation');
    }
    finally {
        r.close();
    }
}
const api = { open, watchTarget, validate, provider, rejectionReceipts, start, advance, status, view, session, candidates };
// Compatibility for direct local probe callers; new native sessions never load
// the clothing reader or optional integration through this legacy export.
Object.defineProperty(api, 'goalReader', { enumerable: true, get: () => require('./game-goal-reader.cjs').goalReader });
module.exports = api;
