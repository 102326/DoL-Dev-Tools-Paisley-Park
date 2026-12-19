// Generated from step-diff.cts by TypeScript 6.0.2; source-lf-sha256=3932f5ecd7a99612c9f408bddc28d0a91c226f51447432b25d4ac30011e4063e
"use strict";
const action_diff_cjs_1 = require("./browser/action-diff.cjs");
async function before(client, capture, documentHash) {
    const response = await client.send('Runtime.evaluate', {
        expression: `(${action_diff_cjs_1.begin.toString()})()`, returnByValue: false,
    });
    return {
        id: !response.exceptionDetails && response.result?.type === 'function' ? response.result.objectId : undefined,
        counts: capture.errorCounts(), documentHash, startedAt: new Date().toISOString(),
    };
}
async function after(client, capture, sample, file = 'diff.json') {
    let data;
    if (sample.id) {
        const result = await client.send('Runtime.callFunctionOn', {
            objectId: sample.id, functionDeclaration: 'function(){return this()}', returnByValue: true,
        });
        if (!result.exceptionDetails)
            data = result.result?.value;
    }
    const counts = capture.errorCounts();
    const consoleErrors = counts.consoleErrors - sample.counts.consoleErrors;
    const exceptions = counts.exceptions - sample.counts.exceptions;
    const newErrorSites = counts.sites - sample.counts.sites;
    const unlocatedErrors = counts.unlocated - sample.counts.unlocated;
    const warnings = [];
    if (data?.focus.fellBackToBody)
        warnings.push('focus-returned-to-body');
    if (newErrorSites || unlocatedErrors || data?.macroErrors.added)
        warnings.push('errors-observed');
    if (data?.variables.nonFinite)
        warnings.push('non-finite-value');
    const status = data ? 'observed' : 'unavailable';
    // Keep site-specific IDs in the local diff. A redrawn button can have the
    // same tag as its predecessor, so retain the actual node identity flags.
    const tag = (name) => name?.split('#', 1)[0] || null;
    const focus = data ? {
        before: tag(data.focus.before), after: tag(data.focus.after),
        changed: data.focus.changed, previousDetached: data.focus.previousDetached,
        fellBackToBody: data.focus.fellBackToBody,
    } : null;
    const summary = {
        file, status, warnings, changedVariables: data?.variables.changed ?? null,
        focus, macroErrorsAdded: data?.macroErrors.added ?? null, consoleErrors, exceptions,
    };
    return {
        summary,
        detail: {
            schemaVersion: 1, ...summary, ...data, newErrorSites, unlocatedErrors,
            documentHash: sample.documentHash, startedAt: sample.startedAt, finishedAt: new Date().toISOString(),
            window: 'Received during this action window; not proof of causation or business completion',
        },
    };
}
async function release(client, sample) {
    if (sample.id)
        await client.send('Runtime.releaseObject', { objectId: sample.id });
}
const stepDiff = { before, after, release };
module.exports = stepDiff;
