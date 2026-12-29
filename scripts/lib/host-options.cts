import type targetTypes from './runtime-target.cjs';
declare namespace hostOptions {
 interface Record {target:targetTypes.Chrome}
 interface Options {host?:unknown;chromeRecord?:unknown;[key:string]:unknown}
}
'use strict';
const records=new WeakSet<object>();
function chrome(options:hostOptions.Options):hostOptions.Record {
  if (options.host !== 'chrome' || (!options['host-file']&&!records.has(options.chromeRecord as object)) || options.serial !== undefined || options.package !== undefined ||
      options.userId !== undefined || options.expectedUserId !== undefined || options['target-id'] !== undefined || options.targetId !== undefined || options['webview-socket'] !== undefined || options.webviewSocket !== undefined || options['authorization-file'] !== undefined || options['test-app'] !== undefined)
    throw Object.assign(Error('Chrome requires its owned host file and no Android target options'),{code:'PC_INPUT_INVALID'});
  const record=records.has(options.chromeRecord as object)?options.chromeRecord as hostOptions.Record:(require('./pc-session.cjs') as typeof import('./pc-session.cjs')).record(options['host-file'] as string);
  records.add(record);return record;
}
function publicIdentity(t:targetTypes.Chrome){const hash=(v:unknown)=>require('node:crypto').createHash('sha256').update(JSON.stringify(v) as string).digest('hex');return {host:'chrome',profileId:t.profileId,browserId:t.browserId,processId:t.processId,targetId:t.targetId,originHash:hash(t.origin),documentHash:hash(t.document),identityNotSaveProof:true}}
const hostOptions={chrome,publicIdentity};
export = hostOptions;
