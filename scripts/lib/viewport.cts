import local = require('./local-evidence.cjs');
import type cdp from './cdp.cjs';
declare namespace viewportAPI {
 interface Profile {name:string;width:number;height:number;deviceScaleFactor:number;mobile:boolean}
 interface Plan {schemaVersion:1;baseline:'none';scope:string;profiles:Profile[]}
 interface Loaded {plan:unknown;sha256:string}
 interface Options {out:string;plan?:boolean;endpoint?:string;targetId?:unknown;testEnvironment?:boolean;exclusiveMetrics?:boolean}
 type Client=Pick<cdp.Client,'send'|'evaluate'|'close'>;
 type ReviewReason='centerMiss'|'clipped'|'scroll'|'outside';
 interface Controls {
   checked:number;clipped:number;centerMiss:number;scroll:number;outside:number;
   unknown:number;truncated:boolean;changed:boolean;
   details:{address:string;reason:ReviewReason;rect:number[]}[];
 }
 interface FontSample {
   controls?:Controls;
   percent:number;requestedRootPx:number;status:'pending'|'complete'|'failed';cleanup:'none'|'unknown'|'restored';
   width?:number;height?:number;rootPx?:number;bodyPx?:number;overflowPx?:number;filename?:string;sha256?:string;
 }
 interface Sheet {
   scales:readonly number[];
   documentHash?:string;
   sample(entry:Entry & {artifacts:Artifact[]},save:()=>void):Promise<void>;
   compose(entries:Entry[]):Promise<Artifact>;
 }
 interface Overrides {sheet?:Sheet;bound?:Pick<Client,'send'|'evaluate'>;connect?(endpoint:string,timeout:number,event:cdp.OnEvent,targetId:unknown):Promise<Client>}
 interface Viewport {width:number;height:number;devicePixelRatio:number}
 interface Artifact {filename:string;sha256:string;dimensions?:number[];requiresPrivacyReview?:true}
 interface Entry extends Profile {samples?:FontSample[];status:'failed'|'planned'|'complete';artifacts?:Artifact[];observedViewport?:Viewport;layoutWidthMatchesRequest?:boolean}
 interface Cleanup {command?:string;status:'unknown'|'acknowledged';reason?:string;baseline?:string}
 interface Report {fontScales?:readonly number[];documentHash?:string;sheet?:Artifact;schemaVersion:number;incidentId:string;source:string;planSha256:string;captureStart:string;status:'failed'|'planned'|'complete'|'partial';scopeHash:string;profiles:Entry[];cleanup:Cleanup[];baseline:string;deviceEquivalence:string;appAssociation:string;automaticCompatibilityVerdict:string;captureEnd?:string;originalObservedViewport?:Viewport;afterClearObservedViewport?:Viewport;observedViewportRestored?:boolean;observedScrollRestored?:boolean;reason?:string}
}
const fs=require('node:fs'),path=require('node:path'),{createHash,randomUUID}=require('node:crypto');
const {connect}:typeof import('./cdp.cjs')=require('./cdp.cjs'),dom:typeof import('./dom.cjs')=require('./dom.cjs'),css:typeof import('./css.cjs')=require('./css.cjs');
const {redact}:typeof import('./privacy.cjs')=require('./privacy.cjs');
const hash=(value:string|Buffer)=>createHash('sha256').update(value).digest('hex');
function validate(raw:unknown):viewportAPI.Plan{
 const p=raw as viewportAPI.Plan|null|undefined;
 if(!p||p.schemaVersion!==1||Object.keys(p).some(k=>!['schemaVersion','baseline','scope','profiles'].includes(k))||p.baseline!=='none'||typeof p.scope!=='string'||!p.scope.trim()||p.scope.length>128||!Array.isArray(p.profiles)||p.profiles.length<1||p.profiles.length>6)throw Error('Invalid viewport plan');
 const seen=new Set();for(const c of p.profiles){if(!c||Object.keys(c).some(k=>!['name','width','height','deviceScaleFactor','mobile'].includes(k))||typeof c.name!=='string'||!/^[a-z0-9][a-z0-9-]{0,63}$/.test(c.name)||/^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])$/.test(c.name)||seen.has(c.name)||[c.width,c.height].some(n=>!Number.isInteger(n)||n<240||n>2560)||!Number.isFinite(c.deviceScaleFactor)||c.deviceScaleFactor<0.5||c.deviceScaleFactor>3||c.width*c.height*c.deviceScaleFactor**2>8000000||typeof c.mobile!=='boolean')throw Error('Invalid viewport profile');seen.add(c.name)}return p;
}
function read(file:string){if(fs.statSync(file).size>65536)throw Error('Viewport plan too large');const raw=fs.readFileSync(file);return {plan:validate(JSON.parse(raw.toString())),sha256:hash(raw)}}
function viewport(raw:unknown):viewportAPI.Viewport{const v=raw as viewportAPI.Viewport|null|undefined;if(!v||[v.width,v.height,v.devicePixelRatio].some(n=>!Number.isFinite(n)||n<=0||n>16384))throw Error('Viewport unavailable');return {width:v.width,height:v.height,devicePixelRatio:v.devicePixelRatio}}
async function run(options:viewportAPI.Options,loaded:viewportAPI.Loaded,overrides:viewportAPI.Overrides={}):Promise<viewportAPI.Report>{
 const plan=validate(loaded.plan);if(!options.out||typeof loaded.sha256!=='string'||!/^[a-f0-9]{64}$/.test(loaded.sha256)||!options.plan&&(!options.endpoint&&!overrides.bound||options.testEnvironment!==true||options.exclusiveMetrics!==true))throw Error('Explicit test target and exclusive neutral metrics required');
 const output=path.resolve(options.out);local.directory(output);const report:viewportAPI.Report={schemaVersion:1,incidentId:randomUUID(),source:'CDP viewport matrix',planSha256:loaded.sha256,captureStart:new Date().toISOString(),status:'failed',scopeHash:hash(plan.scope),profiles:[],cleanup:[],baseline:'caller declares no existing device metrics override',deviceEquivalence:'not inferred; browser metrics only',appAssociation:overrides.bound?'bound document':'caller-selected endpoint; unverified',automaticCompatibilityVerdict:'not-inferred'};
 const sheet=overrides.sheet;
 if(sheet){
   report.fontScales=sheet.scales;
   report.documentHash=sheet.documentHash;
   report.planSha256=hash(JSON.stringify({viewport:loaded.sha256,fontScales:sheet.scales}));
 }
 let initialScroll:readonly [number,number]|undefined;
 const save=()=>{fs.writeFileSync(path.join(output,'manifest.pending'),JSON.stringify(report,null,2),{flag:'wx'});fs.renameSync(path.join(output,'manifest.pending'),path.join(output,'manifest.json'))};save();
 const json=(name:string,source:string,data:unknown):viewportAPI.Artifact=>{const raw=JSON.stringify({schemaVersion:1,incidentId:report.incidentId,capturedAt:new Date().toISOString(),source,data:redact(data)},null,2);fs.writeFileSync(path.join(output,name),raw,{flag:'wx'});return {filename:name,sha256:hash(raw)}};
 if(options.plan){report.profiles=plan.profiles.map(c=>({...c,status:'planned'}));report.status='planned';report.captureEnd=new Date().toISOString();save();return report}
 let client:viewportAPI.Client|undefined,dispatched=false;const probe='({width:innerWidth,height:innerHeight,devicePixelRatio})';
 try{
  client=overrides.bound?{send:overrides.bound.send.bind(overrides.bound),evaluate:overrides.bound.evaluate.bind(overrides.bound),close(){}}:await (overrides.connect||connect)(options.endpoint!,1500,()=>{},options.targetId||null);report.originalObservedViewport=viewport(await client.evaluate(probe));
  if(sheet && overrides.bound){
    const pos=await client.evaluate('[window.scrollX,window.scrollY]');
    if(!Array.isArray(pos)||pos.length!==2||!pos.every(Number.isFinite))throw Error('Scroll unavailable');
    initialScroll=[pos[0],pos[1]];
  }
  save();
  for(const p of plan.profiles){
   const entry:viewportAPI.Entry & {artifacts:viewportAPI.Artifact[]}={...p,status:'failed',artifacts:[]};report.profiles.push(entry);dispatched=true;report.cleanup=[{command:'Emulation.clearDeviceMetricsOverride',status:'unknown',reason:'restore-not-yet-performed'}];save();
   const {name,...metrics}=p;await client.send('Emulation.setDeviceMetricsOverride',metrics);
   entry.observedViewport=viewport(await client.evaluate(probe));entry.layoutWidthMatchesRequest=entry.observedViewport.width===p.width;
   if(sheet){
     await sheet.sample(entry,save);
   }else{
     entry.artifacts.push(json(name+'-dom.json','Viewport scoped DOM', {...dom.contract(await client.evaluate(dom.expression(plan.scope))),scopeHash:report.scopeHash}));
     entry.artifacts.push(json(name+'-css.json','Viewport scoped CSS', {...css.contract(await client.evaluate(css.expression(plan.scope))),scopeHash:report.scopeHash}));
     const shot=await local.screenshot(client,path.join(output,name+'.png'));
     entry.artifacts.push({...shot,dimensions:[shot.width,shot.height]});
   }
   entry.status='complete';save();
  }
  report.status='complete';
 }catch(error){
  const code=(error as {code?:string}|null)?.code;
  report.reason=code&&['SHEET_SCALE','SHEET_CONTROLS','SHEET_VIEWPORT','SHEET_CLEANUP','PC_DOCUMENT_CHANGED','ANDROID_DOCUMENT_CHANGED'].includes(code)
    ?code:dispatched?'viewport-collection-failed; remote changes may have occurred':'viewport-session-unavailable';
  report.status=report.profiles.some(p=>p.status==='complete'||p.artifacts!.length)?'partial':'failed';
 }finally{
  if(dispatched){
   try{
    await client!.send('Emulation.clearDeviceMetricsOverride');
    report.cleanup=[{command:'Emulation.clearDeviceMetricsOverride',status:'acknowledged',baseline:'declared neutral; original override was not read'}];
    report.afterClearObservedViewport=viewport(await client!.evaluate(probe));
    report.observedViewportRestored=JSON.stringify(report.afterClearObservedViewport)===JSON.stringify(report.originalObservedViewport);
    if(!report.observedViewportRestored&&report.status==='complete')report.status='partial';
    // A taller profile can clamp a scrolled page. Only the bound sheet owns
    // this restoration. Never write into a replacement document.
    if(initialScroll){
      const [x,y]=initialScroll;
      try{
        report.observedScrollRestored=await client!.evaluate(`(()=>{
          if(window.scrollX!==${x} || window.scrollY!==${y})
            window.scrollTo({left:${x},top:${y},behavior:'instant'});
          return window.scrollX===${x} && window.scrollY===${y}
        })()`)===true;
      }catch{ report.observedScrollRestored=false }
      if(!report.observedScrollRestored){
        if(report.status==='complete')report.status='partial';
        report.reason??='sheet-scroll-restore-unconfirmed';
      }
    }
   }catch{
    report.cleanup=[{command:'Emulation.clearDeviceMetricsOverride',status:'unknown',reason:'original-session-restore-or-observation-unconfirmed'}];
    if(report.status==='complete')report.status='partial';
   }
  }
  try{client?.close()}catch{
   report.cleanup.push({status:'unknown',reason:'session-close-unconfirmed'});
   if(report.status==='complete')report.status='partial';
  }
  report.captureEnd=new Date().toISOString();
  if(sheet&&report.status==='complete'){
    try{report.sheet=await sheet.compose(report.profiles)}
    catch(error){
      report.status='partial';
      report.reason=(error as {code?:unknown})?.code==='SHEET_RENDERER_CLEANUP'?'SHEET_RENDERER_CLEANUP':'SHEET_COMPOSE';
    }
  }
  save();
 }
 return report;
}
const viewportAPI={validate,read,run};
export = viewportAPI;
