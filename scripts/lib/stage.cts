import path = require('node:path');
import {randomUUID} from 'node:crypto';
import local = require('./local-evidence.cjs');
import pages = require('./bound-page.cjs');
import state = require('./state-diff.cjs');
import capsule = require('./capsule.cjs');

type Atom=string|number|boolean;
type Field={tokens:string[];value:Atom};
type Data=Record<string,unknown>;
type Recipe={passage:string;assignments:Field[];expect:Field[]};
interface Options extends pages.Options {file?:string;out?:string;plan?:boolean;prefs?:unknown;'verify-return'?:unknown}
const {fail}=local;
const object=(x:unknown):x is Data=>!!x&&typeof x==='object'&&!Array.isArray(x);
function fields(value:unknown):Field[]{
  if(value===undefined)return [];
  if(!object(value)||Object.keys(value).length>32)throw fail('STAGE_RECIPE');
  const keys=Object.keys(value);
  if(keys.length)try{state.paths(keys)}catch{throw fail('STAGE_RECIPE')}
  return keys.map(key=>{
    const v=value[key];
    if(/password|passcode|pwd|token|secret|credent|session|auth|cookie|email|account|save|storage|cloud|input|username|api_?key|private/i.test(key)||
       typeof v!=='boolean'&&!(typeof v==='string'&&v.length<=128&&!/[\u0000-\u001f\u007f]/.test(v))&&
       !(typeof v==='number'&&Number.isFinite(v)&&Math.abs(v)<=Number.MAX_SAFE_INTEGER&&!Object.is(v,-0)))throw fail('STAGE_RECIPE');
    return {tokens:key.slice(1).replace(/\[(\d+)\]/g,'.$1').split('.'),value:v as Atom};
  });
}
function recipe(raw:unknown):Recipe{
  if(!object(raw)||Object.keys(raw).some(k=>!['passage','set','expect'].includes(k))||
     typeof raw.passage!=='string'||raw.passage.length>256||!raw.passage.trim()||
     raw.passage!==raw.passage.trim()||/[\u0000-\u001f\u007f]/.test(raw.passage))throw fail('STAGE_RECIPE');
  return {passage:raw.passage,assignments:fields(raw.set),expect:fields(raw.expect)};
}
function matches(active:unknown,field:Field):boolean{
  let x=active;
  for(const key of field.tokens){
    if(!x||typeof x!=='object'||!Object.hasOwn(x,key))return false;
    x=(x as Data)[key];
  }
  return Object.is(x,field.value);
}
function plan(input:Recipe,verify:boolean){
  return {schemaVersion:1,kind:'stage',recipeHash:pages.digest(input),assignments:input.assignments.length,
    checks:input.expect.length,verifyReturn:verify,automaticReplay:false,requiresPrivacyReview:true};
}
function guard(reply:Data){
  if(reply.reason==='stage-passage')throw fail('STAGE_PASSAGE');
  if(reply.reason==='stage-field')throw fail('STAGE_FIELD');
  return capsule.checked(reply);
}

// The original page pin owns both writes and the readback. A failure after
// entering the renderer never causes a second play() or a guessed rollback.
async function enter(page:pages.Page,input:Recipe,out:string,verify=false,keys:string[]=[]){
  const attempt=randomUUID(),scene={passage:input.passage,assignments:input.assignments};
  const dir=local.fresh(out);
  local.directory(dir);
  const meta={...plan(input,verify),documentHash:page.documentHash,attempt};
  const report:Data={...meta,status:'not-dispatched',stage:'preflight',roundTrip:'not-run',assertionsPassed:0};
  let succeeded=false;
  try{
    await capsule.handle(page,async call=>{
      const pre=await capsule.observation(call,{mode:'arm',scene,keys});
      if(pre.reason==='stage-field')report.fieldIndex=pre.index;
      const baseline=guard(pre);
      local.save(path.join(dir,'intent.json'),{...meta,beforeHash:pages.digest(baseline.snapshot),status:'dispatch-may-follow'});
      report.stage='enter';
      report.status='unknown';
      const result=await call({mode:'stage',attempt,scene,keys});
      if(result.status==='diagnostic'){
        report.status='not-dispatched';
        if(result.reason==='stage-field')report.fieldIndex=result.index;
        guard(result);
      }
      if(result.status!=='dispatched')throw fail('STAGE_UNKNOWN');
      report.stage='readback';
      const seen=capsule.checked(await capsule.observation(call,{mode:'verify',attempt,keys}));
      if(seen.secret!==baseline.secret||seen.snapshot.story!==baseline.snapshot.story||
         seen.snapshot.engine!==baseline.snapshot.engine)throw fail('STAGE_UNKNOWN');
      const failed=input.expect.flatMap((field,i)=>matches(seen.snapshot.active,field)?[]:[i]);
      const destination=seen.snapshot.passage===input.passage;
      const observation={metPassage:destination,failedExpectations:failed,assertionsPassed:input.expect.length-failed.length,
        stateHash:pages.digest(seen.snapshot),renderHash:seen.snapshot.renderHash};
      local.save(path.join(dir,'readback.json'),observation);
      Object.assign(report,observation);
      if((await call({mode:'finish',attempt,keys})).status!=='confirmed')throw fail('STAGE_UNKNOWN');
      if(!destination||failed.length){
        report.status='expectation-failed';throw fail('STAGE_EXPECTATION');
      }
      report.status='entered';report.stage='freeze';
      report.capsule=capsule.seal(page,path.join(dir,'capsule.json'),seen);
    });
    if(verify){
      report.stage='return';report.roundTrip='unconfirmed';
      const stored=capsule.read(path.join(dir,'capsule.json'));
      await capsule.jump(page,path.join(dir,'return'),stored);
      report.roundTrip='restored';
    }
    report.stage='complete';report.status='verified';succeeded=true;
    return {status:'verified' as const,roundTrip:report.roundTrip,assertionsPassed:report.assertionsPassed};
  }catch(error){
    if(report.status==='unknown')throw fail('STAGE_UNKNOWN');
    if(report.status==='entered'&&report.stage==='freeze')throw fail('STAGE_CAPTURE');
    throw error;
  }finally{
    try{local.save(path.join(dir,'manifest.json'),report)}
    catch{if(succeeded)throw fail('STAGE_CAPTURE')}
  }
}
async function run(o:Options){
  const out=local.fresh(o.out);
  const input=recipe(local.json(o.file,32768,'STAGE_RECIPE')),keys=capsule.preferences(o.prefs);
  if(o['verify-return']!==undefined&&o['verify-return']!=='yes')throw fail('STAGE_RECIPE');
  const verify=o['verify-return']==='yes';
  if(o.plan){
    local.directory(out);
    const report={...plan(input,verify),status:'planned'};
    local.save(path.join(out,'manifest.json'),report);
    return report;
  }
  if(o['test-environment']!=='yes')throw fail('TEST_ONLY');
  return pages.use(o,page=>enter(page,input,out,verify,keys));
}
const stage={run,recipe,enter,fields,matches,plan};
export = stage;
