// Generated from test-app.cts by TypeScript 6.0.2; source-lf-sha256=b425df671cbc692d1bf2fcad433a7fd623a2a6b4f7488542cd7aa60f2a62c7ee
"use strict";
const fs = require("node:fs");
const node_crypto_1 = require("node:crypto");
const local = require("./local-evidence.cjs");
function invalid(code = 'TEST_APP_REQUIRED') {
    throw Object.assign(Error(code), { code, notDispatched: true });
}
function valid(o, v) {
    const d = v;
    return d?.schemaVersion === 1 && d.dedicatedTestApp === true &&
        Object.keys(d).sort().join() === 'apkSha256,dedicatedTestApp,package,schemaVersion,serial,userId' &&
        typeof d.serial === 'string' && /^[\w.:-]{1,128}$/.test(d.serial) && d.serial === o.serial &&
        typeof d.package === 'string' && /^[A-Za-z][\w]*(?:\.[A-Za-z][\w]*)+$/.test(d.package) && d.package === o.package &&
        typeof d.userId === 'string' && /^(0|[1-9]\d{0,9})$/.test(d.userId) &&
        typeof d.apkSha256 === 'string' && /^[a-f0-9]{64}$/.test(d.apkSha256);
}
function declaration(o) {
    const file = o['test-app'] ?? process.env.GE_TEST_APP;
    const value = local.json(file, 8192, 'TEST_APP_REQUIRED');
    if (!valid(o, value))
        invalid();
    return Object.freeze(value);
}
async function declare(o) {
    if (typeof o.apk !== 'string' || typeof o.out !== 'string' || o['dedicated-test-app'] !== 'yes' ||
        !fs.lstatSync(o.apk, { throwIfNoEntry: false })?.isFile())
        invalid('TEST_BUILD_INVALID');
    const digest = (0, node_crypto_1.createHash)('sha256');
    for await (const chunk of fs.createReadStream(o.apk))
        digest.update(chunk);
    const value = { schemaVersion: 1, dedicatedTestApp: true, serial: o.serial, package: o.package,
        userId: o.user, apkSha256: digest.digest('hex') };
    if (!valid(o, value))
        invalid('TEST_BUILD_INVALID');
    local.save(local.fresh(o.out), value);
    return { status: 'declared', installed: 'not-checked', apkSha256: value.apkSha256 };
}
async function verify(o, adb, app = declaration(o)) {
    if (!valid(o, app))
        invalid();
    const shell = async (...args) => (await adb('shell', ...args)).toString().trim();
    const user = await shell('am', 'get-current-user');
    if (user !== app.userId)
        invalid('TEST_APP_CHANGED');
    // The current contract covers one monolithic APK. Do not silently ignore splits.
    const installed = await shell('pm', 'path', '--user', user, app.package);
    const path = /^package:(\/data\/app\/[A-Za-z0-9_./~+=-]+\/base\.apk)$/.exec(installed)?.[1];
    if (!path || path.split('/').some(p => p === '.' || p === '..'))
        invalid('TEST_APP_UNVERIFIED');
    const proof = await shell('sha256sum', path);
    const match = /^([a-f0-9]{64})[ \t]+(\S+)$/.exec(proof);
    if (!match || match[2] !== path)
        invalid('TEST_APP_UNVERIFIED');
    if (match[1] !== app.apkSha256 || await shell('am', 'get-current-user') !== user)
        invalid('TEST_APP_CHANGED');
    return app;
}
// pidof alone can return the only running process of the same package
// in a different Android user. Bind the selected PID to the package UID.
async function verifyProcess(adb, pkg, user, pid) {
    if (!/^[1-9]\d*$/.test(pid) || !/^\d+$/.test(user) || !/^[\w.]+$/.test(pkg))
        invalid('TEST_APP_UNVERIFIED');
    const packages = (await adb('shell', 'pm', 'list', 'packages', '-U', '--user', user, pkg)).toString().trim().split(/\r?\n/);
    const matches = packages.map(s => /^package:(\S+)\s+uid:(\d+)$/.exec(s.trim())).filter(m => m?.[1] === pkg);
    if (matches.length !== 1)
        invalid('TEST_APP_UNVERIFIED');
    const lines = (await adb('shell', 'ps', '-p', pid, '-o', 'UID,PID')).toString().trim().split(/\r?\n/);
    if (lines.length !== 2 || !/^UID\s+PID$/.test(lines[0].trim()))
        invalid('TEST_APP_UNVERIFIED');
    const current = /^(\d+)\s+(\d+)$/.exec(lines[1].trim());
    if (!current)
        invalid('TEST_APP_UNVERIFIED');
    if (current[1] !== matches[0][2] || current[2] !== pid)
        invalid('TEST_APP_CHANGED');
}
// Bind a session to the reviewed declaration, including the Android user.
// File paths and JSON key order have no role in this identity.
function identity(app) {
    return (0, node_crypto_1.createHash)('sha256').update(JSON.stringify([app.serial, app.package, app.userId, app.apkSha256])).digest('hex');
}
const testApp = { declaration, declare, verify, verifyProcess, identity };
module.exports = testApp;
