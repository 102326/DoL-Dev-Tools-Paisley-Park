import {setTimeout as wait} from 'node:timers/promises';
import path = require('node:path');
import {randomUUID,createHmac,timingSafeEqual} from 'node:crypto';
import pages = require('./bound-page.cjs');
import local = require('./local-evidence.cjs');
import receipts = require('./game-receipts.cjs');
import probe = require('./browser/capsule.cjs');

type Goal=ReturnType<typeof import('./game-goal.cjs').rehearsal>;
interface Options extends pages.Options {out?:string;goal?:string;capsule?:unknown;prefs?:unknown}
type Data=Record<string,unknown>;
type Command=(input:Data)=>Promise<Data>;
const object=(v:unknown):v is Data=>!!v&&typeof v==='object'&&!Array.isArray(v);
const digest=(v:unknown):v is string=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const fail=local.fail;
const format='gold-experience-capsule';
const allowed=['theme','fontScale','fontSize','uiTheme','uiScale','colorScheme','highContrast','reducedMotion'];
function preferences(raw:unknown){
  if(raw===undefined)return [];
  if(typeof raw!=='string')throw fail('CAPSULE_PREFERENCES');
  const keys=raw.split(',');
  if(new Set(keys).size!==keys.length||!keys.every(k=>allowed.includes(k)))throw fail('CAPSULE_PREFERENCES');
  return keys;
}
function signature(secret:string,body:Data){
  return createHmac('sha256',Buffer.from(secret,'hex')).update(JSON.stringify(body)).digest('hex');
}
async function handle<T>(page:pages.Page,run:(call:Command,objectId:string)=>Promise<T>){
  const objectGroup='star-'+randomUUID();
  const remote=await page.send('Runtime.evaluate',{expression:'('+probe.handle.toString()+')()',returnByValue:false,objectGroup}) as {result?:{objectId?:unknown};exceptionDetails?:unknown};
  const objectId=remote?.result?.objectId;
  if(remote.exceptionDetails||typeof objectId!=='string')throw fail('CAPSULE_UNSAFE');
  let primary=false;
  try{
    return await run(async input=>{
      // The capsule is passed as data only, never as a script or a reviver.
      const response=await page.send('Runtime.callFunctionOn',{objectId,functionDeclaration:'function(input){return this(input)}',
        arguments:[{value:{...input,receiptKey:receipts.namespace}}],awaitPromise:true,returnByValue:true}) as {result?:{value?:unknown};exceptionDetails?:unknown};
      const reply=response.result?.value;
      if(response.exceptionDetails||!object(reply))throw fail('CAPSULE_UNSAFE');
      return reply;
    },objectId);
  }catch(error){primary=true;throw error}
  finally{
    try{await page.send('Runtime.releaseObjectGroup',{objectGroup})}
    catch(error){if(!primary)throw error}
  }
}
function checked(reply:Data){
  if(reply.status==='diagnostic'&&reply.reason==='goal-required')throw fail('CAPSULE_GOAL');
  if(reply.status==='diagnostic'&&reply.reason==='jump-pending')throw fail('CAPSULE_UNKNOWN');
  if(reply.status==='diagnostic'&&reply.reason==='document-changed')throw fail('CAPSULE_DOCUMENT');
  if(reply.status!=='ready'||!object(reply.snapshot)||!digest(reply.secret)||typeof reply.visible!=='string')throw fail('CAPSULE_UNSAFE');
  return {secret:reply.secret,snapshot:{...reply.snapshot,renderHash:local.sha(reply.visible)} as Data};
}
async function observation(call:Command,input:Data){
  // Only an observation may repeat. An idle engine can still be in the
  // middle of a fade. A missing or changed state is never repaired by replay.
  const end=performance.now()+1500;
  for(;;){
    const reply=await call(input);
    if(reply.status!=='diagnostic'||!['render-unavailable','engine-busy'].includes(String(reply.reason))||
        performance.now()>=end)return reply;
    await wait(75);
  }
}
async function withGoal<T>(o:Options,run:(options:pages.Options,goal?:Goal)=>Promise<T>){
  if(o.goal===undefined)return run(o);
  if(!o.goal||o.host||o.serial||o.package||o['target-id']||o['webview-socket'])throw fail('CAPSULE_GOAL');
  let owner:Goal;
  try{owner=(require('./game-goal.cjs') as typeof import('./game-goal.cjs')).rehearsal(o.goal)}
  catch(error){
    if(['SESSION_STORE_UNAVAILABLE','GAMEPLAY_RUNTIME_UNAVAILABLE'].includes((error as {code?:string}).code||''))throw error;
    throw fail('CAPSULE_GOAL');
  }
  try{await checkGoal(owner);return await run(owner.options,owner)}finally{owner.close()}
}
async function checkGoal(owner?:Goal){
  if(owner)try{await owner.check()}catch{throw fail('CAPSULE_GOAL')}
}
function seal(page:pages.Page,file:string,observed:ReturnType<typeof checked>,goal:unknown=null){
  const body={format,schemaVersion:1,id:randomUUID(),createdAt:new Date().toISOString(),
    host:page.host,documentHash:page.documentHash,requiresPrivacyReview:true,
    status:'ready' as const,snapshot:observed.snapshot,goal};
  const capsule=JSON.stringify({...body,seal:signature(observed.secret,body)})+'\n';
  if(Buffer.byteLength(capsule)>2*1024*1024)throw fail('CAPSULE_LIMIT');
  return {status:body.status,...local.write(file,capsule)};
}
async function freeze(page:pages.Page,file:string,keys:string[],owner?:Goal){
  return handle(page,async call=>{
    const reply=await observation(call,{mode:'freeze',keys,linked:!!owner});
    const meta={format,schemaVersion:1,id:randomUUID(),createdAt:new Date().toISOString(),
      host:page.host,documentHash:page.documentHash,requiresPrivacyReview:true};
    if(owner&&reply.status==='ready'){
      try{
        await checkGoal(owner);
        if(!object(reply.snapshot)||!owner.passage||owner.passage!==reply.snapshot.passage)throw fail('CAPSULE_GOAL');
      }catch{
        return {status:'diagnostic' as const,reason:'goal-unsafe',...local.save(file,{...meta,status:'diagnostic',reason:'goal-unsafe'})};
      }
    }
    if(reply.status==='diagnostic'){
      const reason=typeof reply.reason==='string'&&[
        'engine-unavailable','engine-busy','saves-enabled','persistence','preference-value','render-unavailable',
        'unsupported-state','state-too-large','document-changed','jump-pending','goal-required'
      ].includes(reply.reason)?reply.reason:'unsupported-state';
      const data={...meta,status:'diagnostic' as const,reason,environment:reply.environment};
      return {status:data.status,reason,...local.save(file,data)};
    }
    return seal(page,file,checked(reply),owner?.binding??null);
  });
}
function read(file:unknown){
  const raw=local.json(file,2*1024*1024,'CAPSULE_INPUT');
  if(!object(raw)||raw.format!==format||raw.schemaVersion!==1)throw fail('CAPSULE_INPUT');
  if(raw.status==='diagnostic')throw fail('CAPSULE_DIAGNOSTIC');
  const {seal,...body}=raw;
  const snapshot=body.snapshot;
  if(raw.status!=='ready'||!digest(seal)||!digest(raw.documentHash)||!object(snapshot)||!object(snapshot.state)||
      !object(snapshot.active)||!object(snapshot.preferences)||!digest(snapshot.renderHash))throw fail('CAPSULE_INPUT');
  const names=Object.keys(snapshot.preferences);
  const keys=preferences(names.length?names.join(','):undefined);
  return {body,seal,snapshot,keys};
}
async function preflight(page:pages.Page,stored:ReturnType<typeof read>,owner?:Goal,call?:Command):Promise<ReturnType<typeof checked>>{
  const {body,seal,snapshot,keys}=stored;
  if(pages.digest(body.goal??null)!==pages.digest(owner?.binding??null))throw fail('CAPSULE_GOAL');
  if(body.host!==page.host||body.documentHash!==page.documentHash)throw fail('CAPSULE_DOCUMENT');
  await checkGoal(owner);
  if(!call)return handle(page,raw=>preflight(page,stored,owner,input=>raw({...input,linked:!!owner})));
  const before=checked(await observation(call,{mode:'inspect',keys}));
  if(!timingSafeEqual(Buffer.from(signature(before.secret,body),'hex'),Buffer.from(seal,'hex')))throw fail('CAPSULE_INTEGRITY');
  if(before.snapshot.story!==snapshot.story||before.snapshot.engine!==snapshot.engine||
     pages.digest(before.snapshot.environment)!==pages.digest(snapshot.environment))throw fail('CAPSULE_ENVIRONMENT');
  return before;
}
async function jump(page:pages.Page,out:string,stored:ReturnType<typeof read>,owner?:Goal){
  const {body,keys,snapshot}=stored;
  return handle(page,async raw=>{
    const call:Command=input=>raw({...input,linked:!!owner});
    const before=await preflight(page,stored,owner,call);
    const attempt=randomUUID();
    const expectedHash=pages.digest(snapshot);
    const meta={schemaVersion:1,kind:'star-jump',attempt,documentHash:page.documentHash,capsuleId:body.id,
      goal:owner?.binding??null,beforeHash:pages.digest(before.snapshot),expectedHash,automaticReplay:false,businessOutcome:'not-inferred'};
    await checkGoal(owner);
    local.directory(out);
    local.save(path.join(out,'intent.json'),{...meta,status:'dispatch-may-follow'});
    try{owner?.begin(attempt)}
    catch{
      local.save(path.join(out,'manifest.json'),{...meta,status:'not-dispatched',reason:'goal-changed'});
      throw fail('CAPSULE_GOAL');
    }
    let observedHash:string|undefined,refused=false,confirmed=false;
    let stage='dispatch';
    try{
      const dispatch=await call({mode:'restore',keys,attempt,
        expected:{state:snapshot.state,passage:snapshot.passage,preferences:snapshot.preferences}});
      if(dispatch.status==='diagnostic')refused=true;
      else if(dispatch.status==='dispatched'){
        // Independent second read of history, current variables, rendered
        // passage, preferences and the save policy. No second restore.
        stage='readback';
        const after=checked(await observation(call,{mode:'verify',keys,attempt}));
        observedHash=pages.digest(after.snapshot);
        stage='compare';
        if(observedHash===expectedHash&&before.secret===after.secret){
          stage='confirmation';
          local.save(path.join(out,'readback.json'),{...meta,observedHash,renderHash:after.snapshot.renderHash});
          confirmed=(await call({mode:'finish',keys,attempt})).status==='confirmed';
        }
      }
    }catch{/* Losing the acknowledgement cannot establish a zero-effect rejection. */}
    if(confirmed||refused){
      try{owner?.finish(attempt,confirmed)}
      catch{stage='goal';confirmed=false;refused=false}
    }
    const status=confirmed?'restored':refused?'not-dispatched':'unknown';
    try{local.save(path.join(out,'manifest.json'),{...meta,observedHash:observedHash??null,stage:confirmed?'complete':stage,status})}
    catch{throw fail('CAPSULE_UNKNOWN')}
    if(status!=='restored')throw fail(refused?'CAPSULE_UNSAFE':'CAPSULE_UNKNOWN');
    return {status,automaticReplay:false,businessOutcome:'not-inferred'};
  });
}
async function run(o:Options,mode:'freeze'|'jump'){
  if(o['test-environment']!=='yes')throw fail('TEST_ONLY');
  const out=local.fresh(o.out);
  if(mode==='freeze'){
    const keys=preferences(o.prefs);
    const result=await withGoal(o,(options,goal)=>pages.use(options,page=>freeze(page,out,keys,goal)));
    if(result.status==='diagnostic')return {status:result.status,reason:result.reason};
    return {status:'ready',sha256:result.sha256};
  }
  const stored=read(o.capsule);
  if(Boolean(stored.body.goal)!==Boolean(o.goal))throw fail('CAPSULE_GOAL');
  return withGoal(o,(options,goal)=>pages.use(options,page=>jump(page,out,stored,goal)));
}

const capsule={run,freeze,preflight,preferences,read,jump,withGoal,handle,observation,checked,seal};
export = capsule;
