// Generated from stage.cts by TypeScript 6.0.2; source-lf-sha256=f5b7f7aa7a9b43f31f500b92e8b3369e2e58b72cb14b883a8cf39e90aad106b0
"use strict";
const path = require("node:path");
const node_crypto_1 = require("node:crypto");
const local = require("./local-evidence.cjs");
const pages = require("./bound-page.cjs");
const state = require("./state-diff.cjs");
const capsule = require("./capsule.cjs");
const { fail } = local;
const object = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
function fields(value) {
    if (value === undefined)
        return [];
    if (!object(value) || Object.keys(value).length > 32)
        throw fail('STAGE_RECIPE');
    const keys = Object.keys(value);
    if (keys.length)
        try {
            state.paths(keys);
        }
        catch {
            throw fail('STAGE_RECIPE');
        }
    return keys.map(key => {
        const v = value[key];
        if (/password|passcode|pwd|token|secret|credent|session|auth|cookie|email|account|save|storage|cloud|input|username|api_?key|private/i.test(key) ||
            typeof v !== 'boolean' && !(typeof v === 'string' && v.length <= 128 && !/[\u0000-\u001f\u007f]/.test(v)) &&
                !(typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= Number.MAX_SAFE_INTEGER && !Object.is(v, -0)))
            throw fail('STAGE_RECIPE');
        return { tokens: key.slice(1).replace(/\[(\d+)\]/g, '.$1').split('.'), value: v };
    });
}
function recipe(raw) {
    if (!object(raw) || Object.keys(raw).some(k => !['passage', 'set', 'expect'].includes(k)) ||
        typeof raw.passage !== 'string' || raw.passage.length > 256 || !raw.passage.trim() ||
        raw.passage !== raw.passage.trim() || /[\u0000-\u001f\u007f]/.test(raw.passage))
        throw fail('STAGE_RECIPE');
    return { passage: raw.passage, assignments: fields(raw.set), expect: fields(raw.expect) };
}
function matches(active, field) {
    let x = active;
    for (const key of field.tokens) {
        if (!x || typeof x !== 'object' || !Object.hasOwn(x, key))
            return false;
        x = x[key];
    }
    return Object.is(x, field.value);
}
function plan(input, verify) {
    return { schemaVersion: 1, kind: 'stage', recipeHash: pages.digest(input), assignments: input.assignments.length,
        checks: input.expect.length, verifyReturn: verify, automaticReplay: false, requiresPrivacyReview: true };
}
function guard(reply) {
    if (reply.reason === 'stage-passage')
        throw fail('STAGE_PASSAGE');
    if (reply.reason === 'stage-field')
        throw fail('STAGE_FIELD');
    return capsule.checked(reply);
}
// The original page pin owns both writes and the readback. A failure after
// entering the renderer never causes a second play() or a guessed rollback.
async function enter(page, input, out, verify = false, keys = []) {
    const attempt = (0, node_crypto_1.randomUUID)(), scene = { passage: input.passage, assignments: input.assignments };
    const dir = local.fresh(out);
    local.directory(dir);
    const meta = { ...plan(input, verify), documentHash: page.documentHash, attempt };
    const report = { ...meta, status: 'not-dispatched', stage: 'preflight', roundTrip: 'not-run', assertionsPassed: 0 };
    let succeeded = false;
    try {
        await capsule.handle(page, async (call) => {
            const pre = await capsule.observation(call, { mode: 'arm', scene, keys });
            if (pre.reason === 'stage-field')
                report.fieldIndex = pre.index;
            const baseline = guard(pre);
            local.save(path.join(dir, 'intent.json'), { ...meta, beforeHash: pages.digest(baseline.snapshot), status: 'dispatch-may-follow' });
            report.stage = 'enter';
            report.status = 'unknown';
            const result = await call({ mode: 'stage', attempt, scene, keys });
            if (result.status === 'diagnostic') {
                report.status = 'not-dispatched';
                if (result.reason === 'stage-field')
                    report.fieldIndex = result.index;
                guard(result);
            }
            if (result.status !== 'dispatched')
                throw fail('STAGE_UNKNOWN');
            report.stage = 'readback';
            const seen = capsule.checked(await capsule.observation(call, { mode: 'verify', attempt, keys }));
            if (seen.secret !== baseline.secret || seen.snapshot.story !== baseline.snapshot.story ||
                seen.snapshot.engine !== baseline.snapshot.engine)
                throw fail('STAGE_UNKNOWN');
            const failed = input.expect.flatMap((field, i) => matches(seen.snapshot.active, field) ? [] : [i]);
            const destination = seen.snapshot.passage === input.passage;
            const observation = { metPassage: destination, failedExpectations: failed, assertionsPassed: input.expect.length - failed.length,
                stateHash: pages.digest(seen.snapshot), renderHash: seen.snapshot.renderHash };
            local.save(path.join(dir, 'readback.json'), observation);
            Object.assign(report, observation);
            if ((await call({ mode: 'finish', attempt, keys })).status !== 'confirmed')
                throw fail('STAGE_UNKNOWN');
            if (!destination || failed.length) {
                report.status = 'expectation-failed';
                throw fail('STAGE_EXPECTATION');
            }
            report.status = 'entered';
            report.stage = 'freeze';
            report.capsule = capsule.seal(page, path.join(dir, 'capsule.json'), seen);
        });
        if (verify) {
            report.stage = 'return';
            report.roundTrip = 'unconfirmed';
            const stored = capsule.read(path.join(dir, 'capsule.json'));
            await capsule.jump(page, path.join(dir, 'return'), stored);
            report.roundTrip = 'restored';
        }
        report.stage = 'complete';
        report.status = 'verified';
        succeeded = true;
        return { status: 'verified', roundTrip: report.roundTrip, assertionsPassed: report.assertionsPassed };
    }
    catch (error) {
        if (report.status === 'unknown')
            throw fail('STAGE_UNKNOWN');
        if (report.status === 'entered' && report.stage === 'freeze')
            throw fail('STAGE_CAPTURE');
        throw error;
    }
    finally {
        try {
            local.save(path.join(dir, 'manifest.json'), report);
        }
        catch {
            if (succeeded)
                throw fail('STAGE_CAPTURE');
        }
    }
}
async function run(o) {
    const out = local.fresh(o.out);
    const input = recipe(local.json(o.file, 32768, 'STAGE_RECIPE')), keys = capsule.preferences(o.prefs);
    if (o['verify-return'] !== undefined && o['verify-return'] !== 'yes')
        throw fail('STAGE_RECIPE');
    const verify = o['verify-return'] === 'yes';
    if (o.plan) {
        local.directory(out);
        const report = { ...plan(input, verify), status: 'planned' };
        local.save(path.join(out, 'manifest.json'), report);
        return report;
    }
    if (o['test-environment'] !== 'yes')
        throw fail('TEST_ONLY');
    return pages.use(o, page => enter(page, input, out, verify, keys));
}
const stage = { run, recipe, enter, fields, matches, plan };
module.exports = stage;
