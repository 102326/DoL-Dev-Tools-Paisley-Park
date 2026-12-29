import fs = require('node:fs');
import { createHash } from 'node:crypto';
import type { Adb, Options } from './collectors.cjs';
import local = require('./local-evidence.cjs');

// A local declaration comes from a trusted dedicated test build, never from
// whichever app happens to be connected. Keep serial/paths out of public output.
interface TestApp {
  schemaVersion: 1;
  dedicatedTestApp: true;
  serial: string;
  package: string;
  userId: string;
  apkSha256: string;
}
function invalid(code = 'TEST_APP_REQUIRED'): never {
  throw Object.assign(Error(code), { code, notDispatched: true });
}
function valid(o: Options, v: unknown): v is TestApp {
  const d = v as Partial<TestApp> | null;
  return d?.schemaVersion === 1 && d.dedicatedTestApp === true &&
    Object.keys(d).sort().join() === 'apkSha256,dedicatedTestApp,package,schemaVersion,serial,userId' &&
    typeof d.serial === 'string' && /^[\w.:-]{1,128}$/.test(d.serial) && d.serial === o.serial &&
    typeof d.package === 'string' && /^[A-Za-z][\w]*(?:\.[A-Za-z][\w]*)+$/.test(d.package) && d.package === o.package &&
    typeof d.userId === 'string' && /^(0|[1-9]\d{0,9})$/.test(d.userId) &&
    typeof d.apkSha256 === 'string' && /^[a-f0-9]{64}$/.test(d.apkSha256);
}
function declaration(o: Options): Readonly<TestApp> {
  const file = o['test-app'] ?? process.env.GE_TEST_APP;
  const value = local.json(file, 8192, 'TEST_APP_REQUIRED');
  if (!valid(o, value)) invalid();
  return Object.freeze(value);
}
async function declare(o: Options) {
  if (typeof o.apk !== 'string' || typeof o.out !== 'string' || o['dedicated-test-app'] !== 'yes' ||
      !fs.lstatSync(o.apk, {throwIfNoEntry:false})?.isFile()) invalid('TEST_BUILD_INVALID');
  const digest = createHash('sha256');
  for await (const chunk of fs.createReadStream(o.apk)) digest.update(chunk);
  const value = {schemaVersion:1, dedicatedTestApp:true, serial:o.serial, package:o.package,
    userId:o.user, apkSha256:digest.digest('hex')};
  if (!valid(o, value)) invalid('TEST_BUILD_INVALID');
  local.save(local.fresh(o.out), value);
  return {status:'declared', installed:'not-checked', apkSha256:value.apkSha256};
}
async function verify(o: Options, adb: Adb, app = declaration(o)) {
  if (!valid(o, app)) invalid();
  const shell = async (...args:string[]) => (await adb('shell',...args)).toString().trim();
  const user = await shell('am','get-current-user');
  if (user !== app.userId) invalid('TEST_APP_CHANGED');
  // The current contract covers one monolithic APK. Do not silently ignore splits.
  const installed = await shell('pm','path','--user',user,app.package);
  const path = /^package:(\/data\/app\/[A-Za-z0-9_./~+=-]+\/base\.apk)$/.exec(installed)?.[1];
  if (!path || path.split('/').some(p=>p === '.' || p === '..')) invalid('TEST_APP_UNVERIFIED');
  const proof = await shell('sha256sum', path);
  const match = /^([a-f0-9]{64})[ \t]+(\S+)$/.exec(proof);
  if (!match || match[2] !== path) invalid('TEST_APP_UNVERIFIED');
  if (match[1] !== app.apkSha256 || await shell('am','get-current-user') !== user) invalid('TEST_APP_CHANGED');
  return app;
}
// pidof alone can return the only running process of the same package
// in a different Android user. Bind the selected PID to the package UID.
async function verifyProcess(adb:Adb, pkg:string, user:string, pid:string) {
  if(!/^[1-9]\d*$/.test(pid) || !/^\d+$/.test(user) || !/^[\w.]+$/.test(pkg)) invalid('TEST_APP_UNVERIFIED');
  const packages=(await adb('shell','pm','list','packages','-U','--user',user,pkg)).toString().trim().split(/\r?\n/);
  const matches=packages.map(s=>/^package:(\S+)\s+uid:(\d+)$/.exec(s.trim())).filter(m=>m?.[1]===pkg);
  if(matches.length!==1)invalid('TEST_APP_UNVERIFIED');
  const lines=(await adb('shell','ps','-p',pid,'-o','UID,PID')).toString().trim().split(/\r?\n/);
  if(lines.length!==2||!/^UID\s+PID$/.test(lines[0].trim()))invalid('TEST_APP_UNVERIFIED');
  const current=/^(\d+)\s+(\d+)$/.exec(lines[1].trim());
  if(!current)invalid('TEST_APP_UNVERIFIED');
  if(current[1]!==matches[0]![2]||current[2]!==pid)invalid('TEST_APP_CHANGED');
}
// Bind a session to the reviewed declaration, including the Android user.
// File paths and JSON key order have no role in this identity.
function identity(app:Readonly<TestApp>) {
  return createHash('sha256').update(JSON.stringify([app.serial,app.package,app.userId,app.apkSha256])).digest('hex');
}
const testApp = {declaration,declare,verify,verifyProcess,identity};
export = testApp;
