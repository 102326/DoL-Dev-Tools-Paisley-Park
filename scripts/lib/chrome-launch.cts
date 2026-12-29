import type {ChildProcess} from 'node:child_process';
import type pcSession from './pc-session.cjs';
import type targetTypes from './runtime-target.cjs';
declare namespace launcher {
 interface Options {out:string;executable:string;url:string;mode:'visible'|'headless';resourceDigest:string;resume?:pcSession.OwnedRecord;allowResourceUpdate?:boolean}
 interface Started {record:pcSession.OwnedRecord;hostFile:string;browser:ChildProcess;isClosed():boolean;stop():Promise<void>}
}
'use strict';
// Owned-browser startup adapted from the MIT ACT4 host, fixed history 52a8893.
const fs:typeof import('node:fs')=require('node:fs'),path:typeof import('node:path')=require('node:path'),{spawn}:typeof import('node:child_process')=require('node:child_process'),{createHash}:typeof import('node:crypto')=require('node:crypto');
const {targets}:typeof import('./cdp.cjs')=require('./cdp.cjs'),{ChromeHost}:typeof import('./chrome-host.cjs')=require('./chrome-host.cjs');
const pause=(ms:number)=>new Promise(r=>setTimeout(r,ms));
function fail(code:string){return Object.assign(Error(code),{code})}
function pcCleanup(errors:unknown[]){return Object.assign(new AggregateError(errors,'Owned PC cleanup unconfirmed',{cause:errors[0]}),{code:'PC_CLEANUP_UNCONFIRMED'})}
function portStamp(file:string){
 const s=fs.statSync(file,{bigint:true,throwIfNoEntry:false});
 return s && [s.ino,s.size,s.mtimeNs,s.ctimeNs].join(':');
}
function portContents(file:string,previous:string|undefined){
 // Opening the previous session's file in a poll can block Chrome's writer
 // on Windows. Metadata only gates the read; it never authenticates a target.
 try{
  const current=portStamp(file);
  if(current && current!==previous)return fs.readFileSync(file,'utf8');
 }catch(error){
  const code=(error as NodeJS.ErrnoException)?.code;
  if(code!=='ENOENT' && code!=='EBUSY')throw error;
 }
}
// Refuse legacy or hand-written records pointing at another profile. This
// guards against mistakes, not a malicious local user with write access.
function isolated(profile:string, id:unknown):string {
 const file=path.join(profile,'.ge-test-profile');
 try {
  const stat=fs.lstatSync(file);
  if(typeof id==='string'&&/^[a-f0-9]{32}$/.test(id)&&stat.isFile()&&stat.size===32&&
      fs.readFileSync(file,'utf8')===id&&fs.realpathSync(profile)===profile)return id;
 } catch { /* Return one stable error without leaking the profile path. */ }
 throw fail('PC_TEST_PROFILE_REQUIRED');
}
async function launch(options:launcher.Options){
 if(!options.out||!path.isAbsolute(options.executable||'')||!fs.statSync(options.executable).isFile()||!['visible','headless'].includes(options.mode))throw fail('PC_LAUNCH_INVALID');
 const url=new URL(options.url);if(url.protocol!=='http:'||url.hostname!=='127.0.0.1'||!url.port||url.username||url.password||url.hash)throw fail('PC_LAUNCH_INVALID');
 const output=path.resolve(options.out);fs.mkdirSync(output,{mode:0o700});
 let profile=path.join(output,'browser-profile');
 if(options.resume){
  const old=options.resume;
  if(old.resourceDigest!==options.resourceDigest&&!options.allowResourceUpdate||old.target.origin!==url.origin)throw fail('PC_RESUME_IDENTITY_CHANGED');
  try{process.kill(old.target.processId,0);throw fail('PC_PROFILE_IN_USE')}catch(e){if((e as {code?:unknown}|null|undefined)?.code!=='ESRCH')throw e}
  let live=false;try{await targets(old.target.endpoint,500);live=true}catch{}if(live)throw fail('PC_PROFILE_IN_USE');
  profile=fs.realpathSync(old.profilePath);
 }else fs.mkdirSync(profile,{mode:0o700});
 profile=fs.realpathSync(profile);
 const isolationId=options.resume?isolated(profile,options.resume.isolationId):require('node:crypto').randomBytes(16).toString('hex');
 if(!options.resume)fs.writeFileSync(path.join(profile,'.ge-test-profile'),isolationId,{flag:'wx',mode:0o600});
 const active=path.join(profile,'DevToolsActivePort');
 const previous=options.resume?portStamp(active):undefined;
 const logs:number[]=[];let browser:ChildProcess|undefined,host:InstanceType<typeof ChromeHost>|undefined,closed=false;
 function closeLogs(){const errors:unknown[]=[];for(const fd of logs.splice(0))try{fs.closeSync(fd)}catch(error){errors.push(error)}return errors}
 async function stop(){if(!browser||closed)return;let timer:ReturnType<typeof setTimeout>|undefined;const end=new Promise(resolve=>browser!.once('close',resolve));try{browser.kill();await Promise.race([end,new Promise(resolve=>{timer=setTimeout(resolve,5000)})]);if(!closed)throw fail('PC_STOP_UNCONFIRMED')}finally{clearTimeout(timer)}}
 let launchFailed=false,failure:unknown,started:launcher.Started|undefined;
 try{
  for(const name of ['chrome-stdout.log','chrome-stderr.log'])logs.push(fs.openSync(path.join(output,name),'wx',0o600));
  browser=spawn(options.executable,[...(options.mode==='headless'?['--headless=new']:[]),'--enable-automation','--no-first-run','--no-default-browser-check','--disable-extensions','--disable-background-networking','--remote-debugging-address=127.0.0.1','--remote-debugging-port=0','--user-data-dir='+profile,url.href],{windowsHide:options.mode==='headless',stdio:['ignore',logs[0],logs[1]]});
  let failed=false;browser.on('error',()=>{failed=true});browser.once('close',()=>{closed=true});
  fs.writeFileSync(path.join(output,'launch.json'),JSON.stringify({processId:browser.pid,profilePath:profile,executable:options.executable,resourceDigest:options.resourceDigest,scope:'Owned launch; preserve on unconfirmed termination'}),{flag:'wx',mode:0o600});
  const logErrors=closeLogs();if(logErrors.length)throw pcCleanup(logErrors);
  let endpoint,socket;
  const deadline=Date.now()+15000;
  while(Date.now()<deadline&&!failed&&!closed){
   const contents=portContents(active,previous);
   if(contents){
    const [port,websocket]=contents.trim().split(/\r?\n/);
    if(/^\d{1,5}$/.test(port)&&Number(port)>0&&Number(port)<=65535&&websocket?.startsWith('/devtools/browser/')&&websocket!=='/devtools/browser/'+options.resume?.target.browserId){endpoint='http://127.0.0.1:'+port;socket=websocket;break}
   }
   await pause(50);
  }
  if(!endpoint||failed||closed)throw fail('PC_LAUNCH_FAILED');
  let pages:Record<string,unknown>[]=[];
  while(Date.now()<deadline&&!closed){
   // Only retry a read-only readiness timeout, within the original launch deadline.
   // No page action, alternate endpoint or existing Session is resumed here.
   try{pages=(await targets(endpoint,Math.max(1,Math.min(3000,deadline-Date.now()))) as Record<string,unknown>[]).filter(p=>p.type==='page'&&p.url===url.href)}
   catch(error){const e=error as {code?:unknown;cdpStage?:unknown}|null|undefined;if(e?.code!=='CDP_DISCOVERY_TIMEOUT'&&!(e?.code==='ETIMEDOUT'&&e.cdpStage==='cdp.discovery')||Date.now()>=deadline)throw error}
   if(pages.length===1)break;
   await pause(50);
  }
  if(pages.length!==1||closed)throw fail('PC_TARGET_UNAVAILABLE');
  const target:targetTypes.Chrome={host:'chrome',profileId:createHash('sha256').update(profile).digest('hex'),browserId:socket!.slice('/devtools/browser/'.length),processId:browser.pid!,endpoint,targetId:pages[0].id as string,origin:url.origin,profilePath:profile};
  host=await new ChromeHost(target).open();
  const record:pcSession.OwnedRecord={format:'paisley-owned-chrome',version:1,isolationId,executable:options.executable,profilePath:profile,mode:options.mode,createdAt:new Date().toISOString(),browserVersion:await host.verifyBrowser(),resourceDigest:options.resourceDigest,...(options.resume&&options.resume.resourceDigest!==options.resourceDigest?{previousResourceDigest:options.resume.resourceDigest,resourceUpdateReviewed:true}:{}),target:{...target,document:host.binding!}};
  if(closed||failed)throw fail('PC_LAUNCH_FAILED');
  const hostFile=path.join(output,'host.json');fs.writeFileSync(hostFile,JSON.stringify(record,null,2),{flag:'wx',mode:0o600});
  started={record,hostFile,browser,isClosed:()=>closed,stop};
 }catch(error){launchFailed=true;failure=error}
 const cleanup=closeLogs();try{host?.close()}catch(error){cleanup.push(error)}
 if(launchFailed||cleanup.length){
  try{await stop()}catch(error){cleanup.push(error)}
  if(cleanup.length)throw pcCleanup([...(launchFailed?[failure]:[]),...cleanup]);
  throw failure;
 }
 return started!;
}
const launcher={launch,isolated};
export = launcher;
