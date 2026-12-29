// Generated from host-options.cts by TypeScript 6.0.2; source-lf-sha256=255f9d25cbedbbefbd56f45897aad73c396ac06c1bed7a497c896a9cd5529d9b
"use strict";
'use strict';
const records = new WeakSet();
function chrome(options) {
    if (options.host !== 'chrome' || (!options['host-file'] && !records.has(options.chromeRecord)) || options.serial !== undefined || options.package !== undefined ||
        options.userId !== undefined || options.expectedUserId !== undefined || options['target-id'] !== undefined || options.targetId !== undefined || options['webview-socket'] !== undefined || options.webviewSocket !== undefined || options['authorization-file'] !== undefined || options['test-app'] !== undefined)
        throw Object.assign(Error('Chrome requires its owned host file and no Android target options'), { code: 'PC_INPUT_INVALID' });
    const record = records.has(options.chromeRecord) ? options.chromeRecord : require('./pc-session.cjs').record(options['host-file']);
    records.add(record);
    return record;
}
function publicIdentity(t) { const hash = (v) => require('node:crypto').createHash('sha256').update(JSON.stringify(v)).digest('hex'); return { host: 'chrome', profileId: t.profileId, browserId: t.browserId, processId: t.processId, targetId: t.targetId, originHash: hash(t.origin), documentHash: hash(t.document), identityNotSaveProof: true }; }
const hostOptions = { chrome, publicIdentity };
module.exports = hostOptions;
