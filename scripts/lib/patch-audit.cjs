// Generated from patch-audit.cts by TypeScript 6.0.2; source-lf-sha256=67f7975773ef1dd1150d961f1fab16cfa3f2c14791f6e9114094087b048bca7a
"use strict";
const path = require("node:path");
const vm = require("node:vm");
const pages = require("./bound-page.cjs");
const local = require("./local-evidence.cjs");
const query = require("./browser/patch-audit.cjs");
const bridge = require("./browser/integration-patch-observation.cjs");
const { fail, sha } = local;
const object = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const view = (v) => object(v) ? v : {};
const digest = (v) => typeof v === 'string' && /^[a-f0-9]{64}$/.test(v) ? v : null;
const count = (v) => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0 ? v : null;
const choice = (v, allowed) => typeof v === 'string' && allowed.includes(v) ? v : 'unknown';
function rules(v) {
    if (!Array.isArray(v) || v.length < 1 || v.length > 32)
        throw fail('PATCH_RULES');
    return v.map(row => {
        if (!object(row))
            throw fail('PATCH_RULES');
        const regex = Object.hasOwn(row, 'findRegex');
        const pattern = regex ? row.findRegex : row.findString;
        const flags = row.flags === undefined ? '' : row.flags;
        if (Object.keys(row).some(k => !(regex ? ['findRegex', 'flags'] : ['findString']).includes(k)) ||
            typeof pattern !== 'string' || !pattern.length || pattern.length > 256 ||
            typeof flags !== 'string' || !/^[gimsu]{0,5}$/.test(flags))
            throw fail('PATCH_RULES');
        if (regex)
            try {
                new RegExp(pattern, flags);
            }
            catch {
                throw fail('PATCH_RULES');
            }
        return { kind: regex ? 'regex' : 'literal', pattern, flags };
    });
}
// Fixed code only. User data crosses as strings, never interpolated source.
// Timeout is for pathological regular expressions, not a sandbox for JS inputs.
const occurrenceScript = new vm.Script(`
  const re=new RegExp(pattern,flags.includes('g')?flags:flags+'g');
  let total=0;
  for(const item of text.matchAll(re)){if(++total>4096)break}
  total;
`);
function scan(text, checks) {
    const deadline = performance.now() + 1000;
    return checks.map(({ kind, pattern, flags }, index) => {
        const record = { index, kind, executionMatches: null, queryHash: pages.digest({ kind, pattern, flags }) };
        if (text === null)
            return { ...record, status: 'no-input', occurrences: null };
        let amount = 0;
        if (kind === 'regex') {
            const remaining = Math.floor(deadline - performance.now());
            if (remaining < 1)
                return { ...record, status: 'budget-exhausted', occurrences: null };
            try {
                amount = occurrenceScript.runInNewContext({ pattern, flags, text }, { timeout: Math.min(200, remaining), contextCodeGeneration: { strings: false, wasm: false } });
            }
            catch (error) {
                return { ...record, status: error.code === 'ERR_SCRIPT_EXECUTION_TIMEOUT' ? 'timeout' : 'scan-failed', occurrences: null };
            }
        }
        else {
            let pos = 0;
            while ((pos = text.indexOf(pattern, pos)) !== -1) {
                if (++amount > 4096)
                    break;
                pos += pattern.length;
            }
        }
        return amount > 4096 ? { ...record, status: 'match-limit', occurrences: null } : { ...record, status: 'counted', occurrences: amount };
    });
}
function resource(snapshots, name) {
    if (!Array.isArray(snapshots) || snapshots.length > 2)
        return null;
    const selected = snapshots.filter(s => object(s) && s.resource === name);
    return selected.length === 1 && selected[0].status === 'captured' ? digest(selected[0].sha256) : null;
}
function chain(value, name, current) {
    const capture = view(value), r = view(capture.record), o = view(r.observation), doc = view(r.document), identity = view(o.identity);
    const actual = view(r.actual), reviewed = view(r.reviewed);
    const gaps = new Set();
    const events = [];
    const result = { completeHistory: false, events, lastPublicationMatches: null,
        dropped: count(o.dropped), filtered: count(o.filtered), observerErrors: count(o.observerErrors) };
    const missing = (reason) => ({ ...result, gaps: [reason] });
    if (capture.status !== 'available')
        return missing(capture.status === 'unavailable' ? 'observer-unavailable' : 'observer-unsupported');
    if (r.schemaVersion !== 1 || o.schemaVersion !== 1 || typeof doc.nonce !== 'string' || !doc.nonce || doc.nonce.length > 160 ||
        doc.nonce !== identity.documentId || !Number.isFinite(doc.timeOrigin) ||
        !Array.isArray(o.events) || o.events.length > 16)
        return missing('record-unverified');
    if (!digest(actual.patchSha256) || !digest(actual.publicationSha256) || actual.patchSha256 !== identity.sourceSha256 ||
        reviewed.patchSha256 !== actual.patchSha256 || reviewed.publicationSha256 !== actual.publicationSha256 ||
        (r.status !== 'stopped' && r.status !== 'collecting'))
        return missing('method-unverified');
    if (result.dropped !== 0)
        gaps.add('dropped');
    if (result.filtered !== 0)
        gaps.add(result.filtered === null ? 'filter-unknown' : 'filtered');
    if (result.observerErrors !== 0)
        gaps.add('observer-errors');
    if (r.ownAfterPatchHookReached !== true || r.status !== 'stopped' || o.active !== false || o.stopReason !== 'explicit')
        gaps.add('window-unconfirmed');
    if (view(o.cleanup).patch !== 'restored' || view(o.cleanup).publication !== 'restored')
        gaps.add('cleanup-unconfirmed');
    if (o.firstFailure)
        gaps.add('method-failed');
    let prior = 0, publication = null, previousAfter = null;
    for (const raw of o.events) {
        const e = view(raw), kind = choice(e.kind, ['do_patch', 'publication']);
        const phase = choice(e.phase, ['resolved', 'rejected', 'threw', 'returned', 'started', 'returned-unsettled', 'stopped-unsettled']);
        const sequence = count(e.sequence);
        if (!sequence || sequence !== prior + 1)
            gaps.add('sequence-invalid');
        prior = sequence ?? 0;
        const before = resource(e.before, name), after = resource(e.after, name);
        if (!before || !after)
            gaps.add('resource-unavailable');
        if (previousAfter && before && previousAfter !== before)
            gaps.add('noncontiguous-bytes');
        previousAfter = after;
        if (phase === 'threw' || phase === 'rejected')
            gaps.add('method-failed');
        else if (kind === 'unknown' || phase !== (kind === 'publication' ? 'returned' : 'resolved'))
            gaps.add('phase-unconfirmed');
        const modNameHash = typeof e.mod === 'string' ? sha(e.mod.slice(0, 160)) : digest(e.modNameHash);
        if (kind === 'do_patch' && !modNameHash)
            gaps.add('owner-unavailable');
        events.push({ sequence, kind, phase, modNameHash, before, after, bytesChanged: before && after ? before !== after : null,
            matchesCurrentText: current && after ? current === after : null, executionMatches: null });
        if (kind === 'publication')
            publication = phase === 'returned' ? after : null;
    }
    if (!publication)
        gaps.add('publication-unavailable');
    // Method entry order is not a total order of completion. Even a match only
    // describes the bytes at this one observed publication boundary.
    if (publication && current && !gaps.has('sequence-invalid'))
        result.lastPublicationMatches = publication === current;
    if (result.lastPublicationMatches === false)
        gaps.add('publication-differs');
    return { ...result, gaps: [...gaps], windowHash: pages.digest([doc.nonce, doc.timeOrigin]),
        patchSha256: digest(actual.patchSha256), publicationSha256: digest(actual.publicationSha256) };
}
function selectedWidget(text, widget, registered, handlerHash) {
    let declarations = null;
    if (text !== null) {
        declarations = 0;
        for (const match of text.matchAll(/<<widget\s+(['"])([A-Za-z][\w-]*)\1(?:\s+container)?\s*>>/g))
            if (match[2] === widget)
                declarations++;
    }
    return { nameHash: sha(widget), declarations, registered, handlerHash, definitionBinding: 'unknown' };
}
async function patch(o) {
    const out = o.out === undefined ? null : local.fresh(o.out), name = o.passage, widget = o.widget ?? null;
    if (!name || name.trim() !== name || name.length > 160 || /[\u0000-\u001f\u007f]/.test(name) ||
        widget !== null && !/^[A-Za-z][\w-]{0,79}$/.test(widget))
        throw fail('PATCH_QUERY');
    const checks = o.rules === undefined ? [] : rules(local.json(o.rules, 32768, 'PATCH_RULES'));
    let doc = null, record = null, registered = null, text = null, source = 'bound-story', inputHash = null;
    let status = 'not-read', handlerHash = null;
    if (o.input !== undefined) {
        if (checks.length || widget || o.file !== undefined)
            throw fail('INVALID_CLI_ARGUMENTS');
        const raw = local.text(o.input, 262144, 'PATCH_AUDIT_INPUT');
        let value;
        try {
            value = JSON.parse(raw);
        }
        catch {
            throw fail('PATCH_AUDIT_INPUT');
        }
        record = view(value).schemaVersion === 1 ? view(value).data : value;
        if (!object(record) || choice(record.status, ['available', 'unsupported', 'unavailable', 'failed']) === 'unknown' ||
            record.status === 'available' && !object(record.record))
            throw fail('PATCH_AUDIT_INPUT');
        source = 'integration-record';
        inputHash = sha(raw);
    }
    else if (o.file !== undefined) {
        if (!checks.length)
            throw fail('PATCH_RULES');
        text = local.text(o.file, 131072, 'PATCH_AUDIT_INPUT');
        status = 'read';
        source = 'reviewed-text';
        inputHash = sha(text);
    }
    else {
        if (o.host !== 'chrome' && !o['target-id'])
            throw fail('INVALID_TARGET');
        await pages.use(o, async (page) => {
            doc = page.documentHash;
            const r = await page.evaluate('(' + query.passage.toString() + ')(' + JSON.stringify(name) + ',' + JSON.stringify(widget) + ',(' + bridge.probe.toString() + '))');
            status = choice(r?.status, ['read', 'content-limit', 'absent', 'ambiguous', 'unavailable']);
            text = typeof r?.text === 'string' && r.text.length <= 131072 ? r.text : null;
            registered = typeof r?.registered === 'boolean' ? r.registered : null;
            record = r?.record;
            if (registered && typeof r?.handler === 'string' && r.handler.length <= 32768)
                handlerHash = sha(r.handler);
        });
    }
    const textHash = text === null ? null : sha(text);
    const history = source === 'reviewed-text' ? null : chain(record, name, textHash);
    const widgetResult = widget ? selectedWidget(text, widget, registered, handlerHash) : null;
    const tests = scan(text, checks);
    const partial = (source !== 'integration-record' && text === null) || history?.gaps.length || tests.some(v => v.occurrences === null) ||
        (widgetResult && (widgetResult.declarations !== 1 || source === 'bound-story' && widgetResult.registered !== true));
    const calls = history && 'windowHash' in history ? history.events.filter(e => e.kind === 'do_patch') : undefined;
    const observations = {
        patchCalls: calls?.length ?? null,
        changedAtBoundary: calls?.filter(e => e.bytesChanged).length ?? null,
        unknownBoundaries: calls?.filter(e => e.bytesChanged === null).length ?? null,
        differentFromStory: textHash ? calls?.filter(e => e.matchesCurrentText === false).length ?? null : null,
        ruleExecutions: null, lastPublicationMatches: history?.lastPublicationMatches ?? null,
        ...(widgetResult ? { declarations: widgetResult.declarations, registered, handlerObserved: !!handlerHash } : {})
    };
    const result = { status: partial ? 'partial' : 'observed', events: history?.events.length ?? 0, observations, ...(out ? { evidence: 'patch.json' } : {}),
        zeroOnSelectedText: tests.filter(t => t.occurrences === 0).map(t => t.index) };
    if (!out)
        return result;
    local.directory(out);
    local.save(path.join(out, 'patch.json'), { schemaVersion: 1, ...result, source, documentHash: doc, inputHash,
        passage: { nameHash: sha(name), status, textHash }, chain: history, widget: widgetResult, rules: tests, requiresPrivacyReview: true });
    return result;
}
async function cascade(o) {
    const out = o.out === undefined ? null : local.fresh(o.out);
    if (!o.scope || o.scope.length > 512)
        throw fail('AUDIT_SCOPE');
    if (!o.property || !/^[a-z][a-z-]{0,63}$/.test(o.property))
        throw fail('CASCADE_PROPERTY');
    if (o.host !== 'chrome' && !o['target-id'])
        throw fail('INVALID_TARGET');
    const { documentHash, data } = await pages.use(o, async (page) => ({
        documentHash: page.documentHash,
        data: await page.evaluate('(' + query.cascade.toString() + ')(' + JSON.stringify(o.scope) + ',' + JSON.stringify(o.property) + ')')
    }));
    if (!data)
        throw fail('AUDIT_SCOPE');
    if (data.unsupported)
        throw fail('CASCADE_PROPERTY');
    const candidates = data.candidates.map(({ owner, sheetId, ...c }) => ({ ...c, ownerHash: owner ? sha(owner) : null, sheetIdHash: sheetId ? sha(sheetId) : null }));
    const { hasArea, cssVisible, inViewport, centerHit } = data.surface;
    const flag = (v) => typeof v === 'boolean' ? v : null;
    const surface = { hasArea: flag(hasArea), cssVisible: flag(cssVisible), inViewport: flag(inViewport), centerHit: flag(centerHit) };
    const result = { status: data.gaps.length ? 'partial' : 'observed', candidates: candidates.length,
        property: o.property, computed: data.computed, gaps: data.gaps,
        likelyDeclaration: data.likelyDeclaration, surface, ...(out ? { evidence: 'cascade.json' } : {}) };
    if (!out)
        return result;
    local.directory(out);
    local.save(path.join(out, 'cascade.json'), { schemaVersion: 1, ...result, scopeHash: sha(o.scope), documentHash,
        candidates, responsibleMod: null, requiresPrivacyReview: true });
    return result;
}
const audit = { rules, scan, chain, patch, cascade };
module.exports = audit;
