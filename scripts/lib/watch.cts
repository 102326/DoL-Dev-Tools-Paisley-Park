import path = require('node:path');
import {randomUUID} from 'node:crypto';
import {setTimeout as pause} from 'node:timers/promises';
import {performance} from 'node:perf_hooks';
import pages = require('./bound-page.cjs');
import local = require('./local-evidence.cjs');
import probe = require('./browser/watch.cjs');
import type cdp from './cdp.cjs';

interface Options extends pages.Options {out?:string;seconds?:string;goal?:string}
interface Frame {line:number;column:number;scriptId?:string;sourceHash?:string;functionHash?:string}
interface Signal {kind:string;at:number;stack:Frame[];errorClass?:string}
interface Entry {kind:string;at:number;arguments:number;messageHash?:string}
interface Step {kind:string;at:number;trusted:boolean;tag:string;path:number[]}
const object=(v:unknown):v is Record<string,unknown>=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const index=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0;
const stamp=(v:unknown):v is number=>typeof v==='number'&&Number.isFinite(v)&&v>0;
const hash=(v:unknown)=>typeof v==='string'&&v?local.sha(v.slice(0,4096)):undefined;
function frames(source:unknown):Frame[]{
  if(!object(source))return [];
  const stack=object(source.stackTrace)?source.stackTrace:null;
  const list=Array.isArray(stack?.callFrames)?stack.callFrames:[source];
  return list.slice(0,12).flatMap((f:unknown)=>{
    if(!object(f)||!index(f.lineNumber)||!index(f.columnNumber))return [];
    return [{line:f.lineNumber+1,column:f.columnNumber+1,
      scriptId:typeof f.scriptId==='string'&&/^\d{1,12}$/.test(f.scriptId)?f.scriptId:undefined,
      sourceHash:hash(f.url),functionHash:hash(f.functionName)}];
  });
}
function trace(){
  const tail:Entry[]=[];
  let started=Infinity,incident:Signal|undefined;
  const onEvent:cdp.OnEvent=(method,raw)=>{
    if(incident||!object(raw)||!stamp(raw.timestamp)||raw.timestamp<started)return;
    const at=raw.timestamp;
    if(method==='Runtime.consoleAPICalled'){
      const kind=raw.type;
      if(typeof kind!=='string'||!['log','info','warning','debug','error','assert','trace'].includes(kind))return;
      const args=Array.isArray(raw.args)?raw.args:[];
      tail.push({kind,at,arguments:args.length,messageHash:hash(args[0]?.value??args[0]?.description)});
      if(tail.length>15)tail.shift();
      if(kind==='error')incident={kind:'console.error',at,stack:frames(raw)};
    }else if(method==='Runtime.exceptionThrown'&&object(raw.exceptionDetails)){
      const detail=raw.exceptionDetails;
      const name=object(detail.exception)?detail.exception.className:undefined;
      const promise=typeof detail.text==='string'&&/\(in promise\)/.test(detail.text);
      incident={kind:promise?'unhandledrejection':'error',at,stack:frames(detail),
        errorClass:typeof name==='string'&&/^(?:Type|Range|Syntax|Reference|URI|Eval|Aggregate)?Error$/.test(name)?name:undefined};
    }
  };
  return {onEvent,start:(at:number)=>{started=at},tail,get incident(){return incident}};
}

// Treat material returned by the page as data. Project only the fields which
// belong in a private incident, even if the page replaces browser prototypes.
function sample(raw:unknown){
  const invalid=()=>local.fail('WATCH_PROBE');
  if(!object(raw)||!stamp(raw.started)||!Array.isArray(raw.steps)||raw.steps.length>15)throw invalid();
  const steps:Step[]=raw.steps.map((s:unknown)=>{
    if(!object(s)||typeof s.kind!=='string'||!['click','input','change','keydown','submit'].includes(s.kind)||
      !stamp(s.at)||typeof s.trusted!=='boolean'||typeof s.tag!=='string'||
      !/^(?:button|input|select|textarea|option|a|span|div|svg|label|form|summary|canvas|other)$/.test(s.tag)||
      !Array.isArray(s.path)||s.path.length>6||s.path.some(n=>!index(n)||n>255))throw invalid();
    return {kind:s.kind,at:s.at,trusted:s.trusted,tag:s.tag,path:s.path};
  });
  const item=raw.trigger;
  let trigger:Signal|undefined;
  if(item!==undefined){
    if(!object(item)||!stamp(item.at)||typeof item.kind!=='string'||!['error','unhandledrejection','blank','overflow'].includes(item.kind)||
       !Array.isArray(item.stack)||item.stack.length>1)throw invalid();
    const stack=item.stack.map((f:unknown)=>{
      if(!object(f)||!index(f.line)||!index(f.column))throw invalid();
      return {line:f.line,column:f.column};
    });
    trigger={at:item.at,kind:item.kind,stack};
  }
  return {trigger,steps,started:raw.started};
}

async function record(page:pages.Page,out:string,trigger:Signal,steps:Step[],tail:Entry[]){
  local.directory(out);
  const incident=local.save(path.join(out,'incident.json'),{schemaVersion:1,trigger,
    steps:steps.filter(step=>step.at<=Math.ceil(trigger.at)),console:tail.filter(entry=>entry.at<=Math.ceil(trigger.at)),
    timings:'page-wall-ms',classification:'symptom',stackCoordinates:'one-based'});
  let screenshot;
  try{screenshot=await local.screenshot(page,path.join(out,'screenshot.png'))}catch{}
  const status=screenshot?'captured':'partial';
  local.save(path.join(out,'manifest.json'),{schemaVersion:1,kind:'watch',status,documentHash:page.documentHash,
    trigger:trigger.kind,incident,screenshot:screenshot??null,requiresPrivacyReview:true,automaticReplay:false});
  if(!screenshot)throw local.fail('WATCH_INCOMPLETE');
  return {status:'captured' as const,trigger:trigger.kind,automaticReplay:false};
}

type Monitor=()=>Promise<{trigger:Signal|undefined;steps:Step[];tail:Entry[]}>;
async function monitor<T>(page:pages.Page,log:ReturnType<typeof trace>,duration:number,work:(check:Monitor)=>Promise<T>){
  const objectGroup='watch-'+randomUUID();
  const invalid=()=>local.fail('WATCH_PROBE');
  const raw=await page.send('Runtime.evaluate',{expression:'('+probe.install.toString()+')('+duration+')',
    returnByValue:false,objectGroup}) as {result?:{objectId?:unknown};exceptionDetails?:unknown};
  const objectId=raw.result?.objectId;
  if(raw.exceptionDetails||typeof objectId!=='string')throw invalid();
  const read=async(stop:boolean)=>{
    const result=await page.send('Runtime.callFunctionOn',{objectId,functionDeclaration:'function(stop){return this(stop)}',
      arguments:[{value:stop}],returnByValue:true}) as {result?:{value?:unknown};exceptionDetails?:unknown};
    if(result.exceptionDetails)throw invalid();
    return result.result?.value;
  };
  try{
    const first=sample(await read(false));
    log.start(first.started);
    return await work(async()=>{
      const current=sample(await read(false));
      const a=log.incident,b=current.trigger;
      const trigger=a&&(!b||a.at<=b.at||a.kind===b.kind)?a:b;
      return {trigger,steps:current.steps,tail:log.tail};
    });
  }finally{
    try{
      const reply=await read(true);
      if(!object(reply)||reply.stopped!==true)throw invalid();
    }finally{await page.send('Runtime.releaseObjectGroup',{objectGroup})}
  }
}
async function run(o:Options,ready:(value:unknown)=>void){
  if(o['test-environment']!=='yes')throw local.fail('TEST_ONLY');
  if(o.seconds!==undefined&&(!/^[1-9]\d{0,3}$/.test(o.seconds)||Number(o.seconds)>3600))throw local.fail('WATCH_SECONDS');
  const duration=Number(o.seconds??60)*1000;
  const out=local.fresh(o.out);
  const log=trace();
  const wake=new AbortController();
  const notify:cdp.OnEvent=(method,params)=>{
    log.onEvent(method,params);
    if(log.incident)wake.abort();
  };
  let owner:ReturnType<typeof import('./game-goal.cjs').watchTarget>|undefined;
  try{
    if(o.goal!==undefined){
      if(!o.goal||o.host||o.serial||o.package||o['target-id']||o['webview-socket'])throw local.fail('WATCH_GOAL');
      try{
        owner=(require('./game-goal.cjs') as typeof import('./game-goal.cjs')).watchTarget(o.goal);
        await owner.check();
      }catch(error){
        if(['SESSION_STORE_UNAVAILABLE','GAMEPLAY_RUNTIME_UNAVAILABLE'].includes((error as {code?:string}).code||''))throw error;
        throw local.fail('WATCH_GOAL');
      }
    }
    return await pages.use(owner?.options??o,page=>monitor(page,log,duration,async check=>{
      let stopped=false;
      const stop=()=>{stopped=true;wake.abort()};
      process.once('SIGINT',stop);
      process.once('SIGTERM',stop);
      try{
        const end=performance.now()+duration;
        ready({status:'watching',seconds:duration/1000,documentHash:page.documentHash});
        for(;;){
          const remaining=end-performance.now();
          if(remaining>0&&!stopped&&!log.incident)
            await pause(Math.min(420,remaining),undefined,{signal:wake.signal}).catch(e=>{if(!wake.signal.aborted)throw e});
          const {trigger,steps,tail}=await check();
          if(trigger){
            await owner?.check();
            return await record(page,out,trigger,steps,tail);
          }
          if(stopped||performance.now()>=end)
            return {status:'quiet' as const,stoppedBy:stopped?'signal':'timer'};
        }
      }finally{
        process.off('SIGINT',stop);
        process.off('SIGTERM',stop);
      }
    }),{onDocumentEvent:notify});
  }finally{owner?.close()}
}
const watch={run,record,trace};
export = watch;
