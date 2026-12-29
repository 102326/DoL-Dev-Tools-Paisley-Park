import { maxActionObserveMs } from './cli-common.cjs';
import stepDiff = require('./step-diff.cjs');
import state = require('./state-diff.cjs');
import pagesApi = require('./bound-page.cjs');
import type targetsType from './runtime-target.cjs';
declare namespace pcSession {
 type DiffSummary = Awaited<ReturnType<typeof stepDiff.after>>['summary'];
 interface FixedViewport {width:number;height:number;deviceScaleFactor:1;mobile:false}
 interface OwnedRecord {format:'paisley-owned-chrome';version:1;profilePath:string;executable:string;resourceDigest:string;target:targetsType.Chrome&{document:targetsType.Document};viewport?:FixedViewport;viewportOwner?:{targetId:string;size:FixedViewport};[key:string]:unknown}
 interface Options {stateSelection?:state.Selection;out?:string;file?:string;chrome?:string;mode?:string;port?:string;resources?:string;scope?:string;probe?:string;'host-file'?:string;'resume-from'?:string;'allow-resource-update'?:string;'test-environment'?:string;[key:string]:unknown}
 interface Observation {
  requestedMs:number;
  status:'pending'|'observed'|'unavailable'|'interrupted';
  initial?:DiffSummary;
  laterConsoleErrors?:number;
  laterExceptions?:number;
 }
 interface CaptureReport {pointer?:import('./action.cjs').PointerProgress;page?:'click';observation?:Observation;schemaVersion:number;toolVersion:string;incidentId:string;capturedAt:string;status:'not-dispatched'|'dispatching-unknown'|'dispatch-acknowledged'|'observed'|'failed';identity:unknown;action:unknown;input?:'cdp-mouse'|'dom-activation';businessOutcome:'not-inferred';automaticReplay:false;remoteCancellationGuaranteed:false;probeSha256?:string;artifacts:{file:string;sha256:string}[];diff?:DiffSummary;stateDiff?:ReturnType<typeof state.summary>;privacy:string;failure?:{code:string;cause:string;reason?:string}}
}
'use strict';
const fs:typeof import('node:fs')=require('node:fs'),path:typeof import('node:path')=require('node:path'),{createHash,randomUUID}:typeof import('node:crypto')=require('node:crypto');
const {ChromeHost}:typeof import('./chrome-host.cjs')=require('./chrome-host.cjs'),{target}:typeof import('./runtime-target.cjs')=require('./runtime-target.cjs');
const {targets}:typeof import('./cdp.cjs')=require('./cdp.cjs');
const invalid=()=>Object.assign(Error('Invalid owned PC input'),{code:'PC_INPUT_INVALID'});
function json(file:string|undefined,max=16384):unknown{try{if(!path.isAbsolute(file||'')||!fs.statSync(file!).isFile()||fs.statSync(file!).size>max)throw invalid();return JSON.parse(fs.readFileSync(file!,'utf8'))}catch{throw invalid()}}
function record(file:string|undefined):pcSession.OwnedRecord{
 const r=json(file) as Record<string,unknown>;
 if(!r||typeof r!=='object'||Array.isArray(r)||typeof r.profilePath!=='string'||typeof r.executable!=='string'||typeof r.resourceDigest!=='string'||r.format!=='paisley-owned-chrome'||r.version!==1||!path.isAbsolute((r.profilePath as string)||'')||!path.isAbsolute((r.executable as string)||'')||
    !/^[a-f0-9]{64}$/.test((r.resourceDigest as string)||'')||(r.target as {profilePath?:unknown}|null|undefined)?.profilePath!==fs.realpathSync(r.profilePath as string))throw invalid();
 const validated=target(r.target);r.target=validated;if(validated.host!=='chrome'||!validated.document)throw invalid();
 (require('./chrome-launch.cjs') as typeof import('./chrome-launch.cjs')).isolated(r.profilePath,r.isolationId);
 return r as unknown as pcSession.OwnedRecord;
}
function save(file:string,value:unknown){fs.writeFileSync(file,JSON.stringify(value,null,2),{flag:'wx',mode:0o600})}
function pcCleanup(errors:unknown[]){return Object.assign(new AggregateError(errors,'Owned PC cleanup unconfirmed',{cause:errors[0]}),{code:'PC_CLEANUP_UNCONFIRMED'})}
async function pages(file:string|undefined){
 const r=record(file),h=new ChromeHost(r.target);
 await h.verifyBrowser();
 return (await targets(r.target.endpoint) as Record<string,unknown>[]).filter(p=>p.type==='page').map(p=>({targetId:p.id,url:p.url,title:p.title,sameOrigin:(()=>{try{return new URL(p.url as string).origin===r.target.origin}catch{return false}})()}));
}
async function bind(file:string|undefined,targetId:string,url:string,out:string){
 const r=record(file),wanted=new URL(url);
 if(!targetId||typeof out!=='string'||!path.isAbsolute(out)||wanted.origin!==r.target.origin||wanted.username||wanted.password)throw invalid();
 const candidates=(await pages(file)).filter(p=>p.targetId===targetId&&p.url===wanted.href);
 if(candidates.length!==1)throw Object.assign(Error('Select an exact live target ID and URL from host pages'),{code:'PC_TARGET_UNAVAILABLE'});
 const fresh:targetsType.Chrome={...r.target,targetId};delete fresh.document;
 const h=await new ChromeHost(fresh).open();
 try{
  if(h.binding!.url!==wanted.href)throw invalid();
  const next:pcSession.OwnedRecord={...r,target:{...fresh,document:h.binding!}};
  // A fixed viewport belongs to the starting tab. Preserve its identity
  // across explicit bindings to other tabs in this exact browser.
  if(r.viewport && targetId!==r.target.targetId){
    next.viewportOwner={targetId:r.target.targetId,size:r.viewport};
    delete next.viewport;
  }else if(!r.viewport && r.viewportOwner?.targetId===targetId){
    next.viewport=r.viewportOwner.size;
    delete next.viewportOwner;
  }
  save(out,next);return next;
 }finally{h.close()}
}
async function start(options:pcSession.Options,prepared?:ReturnType<typeof import('./pc-http.cjs').load>){
 const auto=options.port==='auto';
 if(!options.out||!path.isAbsolute(options.file||'')||!path.isAbsolute(options.chrome||'')||!['headless','visible'].includes(options.mode as string)||
    (!auto&&(!/^[0-9]{4,5}$/.test(options.port||'')||Number(options.port)<1024||Number(options.port)>65535))||(auto&&options['resume-from'])||
    options['allow-resource-update']!==undefined&&(options['allow-resource-update']!=='yes'||!options['resume-from']))throw invalid();
 let dimensions:{width:number;height:number}|undefined;
 if(options.viewport!==undefined){
  const spec=typeof options.viewport==='string'&&/^([1-9]\d{2,3})x([1-9]\d{2,3})$/.exec(options.viewport);
  if(!spec||options['resume-from']||[Number(spec[1]),Number(spec[2])].some(v=>v<240||v>2560))
    throw Object.assign(Error('Use a fresh profile for a fixed viewport'),{code:'PC_VIEWPORT_INVALID'});
  dimensions={width:Number(spec[1]),height:Number(spec[2])};
 }
 if(options.asset!==undefined&&(prepared||typeof options.asset!=='string'))throw invalid();
 const bundle=prepared??(require('./pc-http.cjs') as typeof import('./pc-http.cjs')).load(options.file!,options.resources,options.asset);
 const resume=options['resume-from']?record(options['resume-from']):undefined;
 if(resume&&(resume.resourceDigest!==bundle.digest&&options['allow-resource-update']!=='yes'||resume.target.origin!=='http://127.0.0.1:'+Number(options.port)))throw Object.assign(Error('Keep the original origin and review resource changes for a retained profile'),{code:'PC_RESUME_IDENTITY_CHANGED'});
 const output=path.resolve(options.out);fs.mkdirSync(output,{mode:0o700});
 save(path.join(output,'resources.json'),{schemaVersion:1,resourceDigest:bundle.digest,inventory:bundle.inventory});
 const server=await (require('./pc-http.cjs') as typeof import('./pc-http.cjs'))
  .serve(bundle,auto?'auto':Number(options.port),!!dimensions).catch((cause:unknown)=>{
   // Only classify failures from opening the loopback server. A filesystem
   // permission error or a later Chrome launch failure needs different advice.
   const code=(cause as {code?:unknown}|null)?.code;
   if(code==='EPERM'||code==='EACCES')throw Object.assign(Error('Loopback listen refused'),{code:'PC_LOOPBACK_DENIED'});
   if(code==='EADDRINUSE')throw Object.assign(Error('Loopback address busy'),{code:'PC_LOOPBACK_BUSY'});
   throw cause;
  });
 let browser;
 try{browser=await (require('./chrome-launch.cjs') as typeof import('./chrome-launch.cjs')).launch({
   out:path.join(output,'chrome'),executable:options.chrome!,url:server.url,mode:options.mode as 'headless'|'visible',
   resourceDigest:bundle.digest,resume,allowResourceUpdate:options['allow-resource-update']==='yes',
   viewport:dimensions?{...dimensions,setupUrl:server.setupUrl!}:undefined
 });}
 catch(e){
  // Best-effort evidence must neither expose raw errors nor replace the launch
  // failure. Exclusive creation preserves peer files; HTTP cleanup still runs.
  try{save(path.join(output,'startup-failure.json'),{schemaVersion:1,phase:'launch-refused-before-http-shutdown',readyRecordReturned:false,
   diagnostic:(require('./diagnostics.cjs') as typeof import('./diagnostics.cjs')).describe(e)??{code:'PC_START_FAILED',stage:'pc.start'},
   http:server.startupProgress?.()??null,httpDoesNotProveDocumentCommit:true})}catch{/* Original failure and owned cleanup take precedence. */}
  try{await server.close()}catch(cleanup){throw pcCleanup([e,cleanup])}throw e;
 }
 const misses=server.startupProgress?.().scriptOrStyle404s;
 return {...browser,url:server.url,resourceFiles:bundle.inventory.length-1,
  ...(misses?{missingAtReady:{scriptOrStyle404s:misses,hint:'Map the installed file with --asset ABS_FILE, or use --resources ABS_MANIFEST for custom paths or multiple files.'}}:{}),
  async stop(){let failed=false,failure:unknown;try{await browser!.stop()}catch(e){failed=true;failure=e}
  try{await server.close()}catch(cleanup){throw pcCleanup([...(failed?[failure]:[]),cleanup])}if(failed)throw failure}};
}
async function capture(options:pcSession.Options,act=false,onFailure?:(report:pcSession.CaptureReport)=>void){
 const r=(options.chromeRecord?(require('./host-options.cjs') as typeof import('./host-options.cjs')).chrome(options) as pcSession.OwnedRecord:record(options['host-file']));
 const delay=options['observe-ms'];
 if(delay!==undefined&&(!act||typeof delay!=='string'||!/^[1-9][0-9]{0,3}$/.test(delay)||Number(delay)>maxActionObserveMs))throw invalid();
 const scope=options.scope||'body';if(typeof scope!=='string'||!scope.trim()||scope.length>256||!options.out)throw invalid();
 let action:import('./action.cjs').Action|undefined,probe:string|undefined;
 if(act){
  if(options['test-environment']!=='yes')throw invalid();
  action=(require('./action.cjs') as typeof import('./action.cjs')).validate(json(options.file,65536));
  if(!action.type.startsWith('web-'))throw invalid();
 }
 if(options.probe){if(!path.isAbsolute(options.probe)||fs.statSync(options.probe).size>32768)throw invalid();probe=fs.readFileSync(options.probe,'utf8');if(!probe.trim())throw invalid()}
 const output=path.resolve(options.out);fs.mkdirSync(output,{mode:0o700});
 const report:pcSession.CaptureReport={schemaVersion:1,toolVersion:require('../../package.json').version,incidentId:randomUUID(),capturedAt:new Date().toISOString(),status:'not-dispatched',
  identity:{profileId:r.target.profileId,browserId:r.target.browserId,targetId:r.target.targetId,document:r.target.document},
  action:act?(require('./action.cjs') as typeof import('./action.cjs')).summary(action):undefined,businessOutcome:'not-inferred',automaticReplay:false,remoteCancellationGuaranteed:false,
  probeSha256:probe?createHash('sha256').update(probe).digest('hex'):undefined,artifacts:[],privacy:'Local; review screenshots, probe results and document URLs before sharing'};
 const checkpoint=()=>{save(path.join(output,'manifest.pending'),report);fs.renameSync(path.join(output,'manifest.pending'),path.join(output,'manifest.json'))};
 const artifact=(name:string,value:unknown,binary=false)=>{const bytes=binary?value as Buffer:Buffer.from(JSON.stringify(value,null,2));fs.writeFileSync(path.join(output,name),bytes,{flag:'wx',mode:0o600});report.artifacts.push({file:name,sha256:createHash('sha256').update(bytes).digest('hex')})};
 const type=action?.type;
 if(type==='web-click')report.input='cdp-mouse';
 if(type==='web-activate')report.input='dom-activation';
 checkpoint();let host:InstanceType<typeof ChromeHost>|undefined;
 try{
  host=await new ChromeHost(r.target,{allowPointer:type==='web-click'}).open();
  if(probe)artifact('state-before.json',await host.evaluate(probe));
  if(act){
   const baseline=options.stateSelection?await state.capture(host,pagesApi.digest(r.target),options.stateSelection):null;
   const before = await stepDiff.before(host, host.capture, pagesApi.digest(r.target), action?.selector);
   // Durable intent precedes dispatch. Process death here keeps uncertainty, never an instruction to retry.
   await (require('./action.cjs') as typeof import('./action.cjs')).executeWeb({
     assertForeground:()=>host!.assertBound(),ensureWebview:async()=>host,client:host,
     markSideEffect(){report.status='dispatching-unknown';checkpoint()},
     onPointer(phase){
       report.pointer=phase;
       // Keep the single-action status uncertain until the intended click
       // was witnessed. pointer=released still records transport progress.
       if(phase==='clicked')report.status='dispatch-acknowledged';
       if(phase==='clicked')report.page='click';
       checkpoint();
     }
   },action);
   report.status='dispatch-acknowledged';
   if(delay!==undefined)report.observation={requestedMs:Number(delay),status:'pending'};
   checkpoint();
   const observation=report.observation;
   if(observation){
     const checkDialog=()=>{
       if(host?.dialogPending)throw Object.assign(Error('PC_DIALOG_PENDING'),{code:'PC_DIALOG_PENDING'});
     };
     checkDialog();
     const initial=await stepDiff.after(host,host.capture,before,'initial.json');
     artifact(initial.summary.file,initial.detail);
     observation.initial=initial.summary;
     checkpoint();
     await new Promise<void>(resolve=>setTimeout(resolve,observation.requestedMs));
     checkDialog();
     await host.assertBound();
   }
   const { summary, detail } = await stepDiff.after(host, host.capture, before);
   artifact(summary.file,detail);report.diff=summary;
   if(observation?.initial){
     observation.status=summary.status==='observed'&&observation.initial.status==='observed'?'observed':'unavailable';
     observation.laterConsoleErrors=summary.consoleErrors-observation.initial.consoleErrors;
     observation.laterExceptions=summary.exceptions-observation.initial.exceptions;
   }
   checkpoint();
   await stepDiff.release(host, before);
   if(baseline){
     const next=await state.capture(host,pagesApi.digest(r.target),baseline.selection);
     const delta=state.compare(baseline,next);
     artifact('state-diff.json',delta);report.stateDiff=state.summary(delta,'state-diff.json');checkpoint();
   }
  }
  artifact('dom.json',await host.evaluate((require('./dom.cjs') as typeof import('./dom.cjs')).expression(scope)));
  artifact('css.json',await host.evaluate((require('./css.cjs') as typeof import('./css.cjs')).expression(scope)));
  if(probe)artifact('state-after.json',await host.evaluate(probe));
  const shot=await host.send('Page.captureScreenshot',{format:'png'}) as {data:string};artifact('screenshot.png',Buffer.from(shot.data,'base64'),true);
  artifact('events.json',host.capture.snapshot());
  report.status=act?'dispatch-acknowledged':'observed';checkpoint();return report;
 }catch(e){
  if(report.observation?.status==='pending')report.observation.status='interrupted';
  report.failure={code:['PC_DIALOG_PENDING','PC_DOCUMENT_CHANGED','WEB_ACTION_REJECTED','ETIMEDOUT','CDP_CONNECTION_CLOSED'].includes((e as {code?:unknown}|null|undefined)?.code as string)?(e as {code:string}).code:'PC_CAPTURE_FAILED',cause:'See current target and original action evidence; no automatic retry'};
  if (host?.dialogPending && report.failure.code === 'ETIMEDOUT' && e instanceof Error && Object.isExtensible(e)) {
    Object.assign(e, { pcDialogPending: true });
  }
  const diagnostic=(require('./diagnostics.cjs') as typeof import('./diagnostics.cjs')).describe(e);
  if(diagnostic?.reason)report.failure.reason=diagnostic.reason;
  if(!act)report.status='failed';
  checkpoint();
  onFailure?.(report);
  throw e;
 }finally{host?.close()}
}
const pcSession={record,pages,bind,start,capture};
export = pcSession;
