'use strict';
// A developer-owned PC snapshot per build. No install, deployment replay or
// browser supplied by another session. The existing project receipt remains
// authoritative for sources, archives, script loading and behavior.
const fs=require('node:fs');
const path=require('node:path');
const {setTimeout:pause}=require('node:timers/promises');
const pc=require('./pc-session.cjs');
const http=require('./pc-http.cjs');
const local=require('./local-evidence.cjs');
const {failure,append,digest,readBytes,readStage,snapshot}=require('./dev-receipt-store.cjs');

function need(ok,code,field,hint){
  if(!ok)throw failure(code,field,hint);
}
function plan(template,output){
  // Only expand entire path arguments. Never interpolate a shell command.
  const expand=v=>{
    if(v==='@out')return output;
    if(typeof v!=='string'||!v.startsWith('@out/'))return v;
    need(/^@out\/[A-Za-z0-9_-][A-Za-z0-9_.-]{0,127}$/.test(v),'LIVE_OUTPUT_INVALID','recipe','Use @out or @out/basename as a separate argument.');
    return path.join(output,v.slice(5));
  };
  const r=structuredClone(template);
  const list=r.schemaVersion===1?[r]:r.artifacts;
  for(const entry of list){
    need(entry.artifact.startsWith('@out/')&&entry.scriptPath,'LIVE_OUTPUT_INVALID','artifact','Use @out/name.zip and a scriptPath for every artifact.');
    entry.artifact=expand(entry.artifact);
  }
  r.args=r.args.map(expand);
  return r;
}
function contract(o,api){
  const bytes=readBytes(o.recipe,65536);
  let template;
  try{template=JSON.parse(bytes)}catch{/* Same bounded failure as an invalid recipe. */}
  const fields=template?.schemaVersion===1?[template]:template?.artifacts;
  need(Array.isArray(fields)&&fields.every(e=>typeof e?.artifact==='string')&&Array.isArray(template?.args),
    'BUILD_RECIPE_INVALID','recipe','Check the template with project live --help.');
  // Validate through the normal recipe contract before creating an output directory.
  const {r}=api.parseRecipe(Buffer.from(JSON.stringify(plan(template,path.resolve(o.out,'preflight')))));
  const initial=snapshot(r.root,r.inputs);
  const expected=readBytes(o.expect,65536);
  try{JSON.parse(expected.toString('utf8'))}catch{throw failure('HANDOFF_EXPECT_INVALID','expect','Provide the reviewed expected value as JSON.')}
  const probe=readBytes(o.probe,32768);
  need(probe.toString('utf8').trim(),'LIVE_PROBE','probe','Provide a reviewed read-only observation.');
  const files=r.inputs.map(name=>path.resolve(r.root,name));
  const pinned=[[o.recipe,65536,digest(bytes)],[r.driver,1048576,digest(readBytes(r.driver,1048576))],
    [o.expect,65536,digest(expected)],[o.probe,32768,digest(probe)]];
  const verify=()=>{
    for(const [file,max,hash] of pinned)need(digest(readBytes(file,max))===hash,
      'LIVE_CONTRACT_CHANGED','recipe','Review the changed driver, recipe, probe or expected result before starting a new live session.');
  };
  // A directory event can be coalesced or lost. Fall back to cheap metadata
  // checks on the same files, then use the full content hash before acting.
  const stamp=()=>files.map(file=>{
    const s=fs.lstatSync(file,{bigint:true,throwIfNoEntry:false});
    return s?[s.ino,s.size,s.mtimeNs,s.ctimeNs].join('/'):'missing';
  }).join('|');
  return {template,initial,files,verify,stamp,read:()=>snapshot(r.root,r.inputs),
    probeSha256:digest(probe),expectSha256:digest(expected)};
}

function stage(output,round,built){
  const file=path.join(output,'index.html');
  const resources=path.join(output,'resources.json');
  const inside=(p,label)=>{
    let valid=false;
    if(typeof p==='string'&&path.isAbsolute(p)&&path.resolve(p).startsWith(output+path.sep)){
      try{valid=fs.realpathSync(p)===path.resolve(p)&&fs.lstatSync(p).isFile()}
      catch(error){
        if(!['ENOENT','ENOTDIR','ELOOP','EACCES','EPERM'].includes(error.code))throw error;
      }
    }
    // Point to the build contract, never echo a project-supplied path.
    need(valid,'LIVE_RESOURCE_INVALID','resources',
      'Check '+label+'. This build must supply a regular, accessible file in @out without symbolic links.');
  };
  inside(file,'@out/index.html');
  let manifest;
  if(fs.existsSync(resources)){
    inside(resources,'@out/resources.json');
    const raw=readBytes(resources,262144);
    let list;
    try{list=JSON.parse(raw)?.resources}catch{/* Reject the snapshot before serving. */}
    need(Array.isArray(list)&&list.length<=512,'LIVE_RESOURCE_INVALID','resources','Check resources.json in the build output.');
    for(const [index,item] of list.entries())inside(item?.file,`resources.json entry resources[${index}].file`);
    manifest=path.join(round,'resources.json');
    local.write(manifest,raw);
  }
  const bundle=http.load(file,manifest);
  for(const item of built.artifact.artifacts??[built.artifact]){
    const resource=bundle.files.get(item.scriptPath);
    need(resource&&item.scriptPath.endsWith('.js')&&resource.sha256===item.representative.byteSha256,
      'LIVE_SCRIPT_MISMATCH','resources','Map each selected external JS file to the exact ZIP member bytes in this snapshot.');
  }
  return {file,bundle};
}

async function live(o,api,notify){
  const config=contract(o,api);
  let out;
  try{
    const fresh=local.fresh(o.out);
    out=path.join(fs.realpathSync(path.dirname(fresh)),path.basename(fresh));
    local.directory(out);
  }catch(e){
    throw failure(e.code==='OUTPUT_EXISTS'?'OUTPUT_EXISTS':'OUTPUT_PARENT','out','Choose a new output directory under an existing local directory.');
  }
  const seconds=Number(o.watch||0);
  let instance,watcher,round,failed,finish=false,verified=0,cleanup='not-started';
  const stop=()=>{finish=true};
  async function close(){
    if(!instance)return;
    const owned=instance;instance=undefined;cleanup='unknown';
    await owned.stop();
    cleanup='closed';
  }
  function checkOwner(owned){
    const hash=digest(JSON.stringify(owned.record,null,2));
    let matches=false;
    try{matches=digest(readBytes(owned.hostFile,16384))===hash&&
      fs.realpathSync(owned.record.profilePath)===owned.record.profilePath}catch{/* Fail closed. */}
    need(matches,'LIVE_HOST_CHANGED','host','The owned browser record or profile changed. Check the original receipt.');
    return hash;
  }
  const confirm=async()=>{
    if(!instance)return;
    need(!instance.isClosed(),'LIVE_HOST_LOST','host','The owned browser closed. Inspect the last receipt. No automatic relaunch.');
    checkOwner(instance);
    await api.assertCurrent(instance.record.target);
  };
  async function verify(inputs){
    config.verify();
    round='round-'+String(verified+1).padStart(4,'0');
    const dir=path.join(out,round),output=path.join(dir,'output');
    local.directory(dir);local.directory(output);
    const recipe=path.join(dir,'recipe.json'),receipt=path.join(dir,'receipt');
    local.save(recipe,plan(config.template,output));
    const args={receipt,recipe,probe:o.probe,expect:o.expect};
    await api.advance('build',args);
    const built=readStage(receipt,'build');
    need(built?.status==='built'&&built.inputs.sha256===inputs.sha256,'BUILD_INPUT_CHANGED','inputs','Inspect edits during the build and use a fresh output.');
    const staged=stage(output,dir,built);
    await confirm();
    config.verify();
    need(api.compareSource(built,recipe).source==='matched','BUILD_SOURCE_DRIFT','recipe','Recheck source changes before loading this build.');
    api.verifyArtifacts(built,args);
    const previous=instance;
    const reason=previous?'source-change':'initial';
    append(dir,'start-intent',{reason,resourceDigest:staged.bundle.digest,at:new Date().toISOString(),automaticReplay:false});
    await close();
    if(previous)checkOwner(previous);
    cleanup='unknown';
    instance=await pc.start({file:staged.file,out:path.join(dir,'host'),chrome:o.chrome,mode:o.mode,port:o.port,
      ...(previous?{'resume-from':previous.hostFile,'allow-resource-update':'yes'}:{})},staged.bundle);
    args.host=instance.hostFile;
    config.verify();
    await api.advance('prepare-handoff',args);
    const sealed=readStage(receipt,'handoff')?.hashes;
    need(sealed?.host===checkOwner(instance)&&sealed.probe===config.probeSha256&&sealed.expect===config.expectSha256,
      'LIVE_CONTRACT_CHANGED','receipt','Restore the original reviewed probe, expectation and owned host before a new session.');
    await api.advance('check-load',args);
    await api.advance('continue',{receipt,step:'check-behavior'});
    const result=await api.advance('verify-current',args);
    await confirm();config.verify();
    need(result.source==='matched'&&result.archives?.status==='matched'&&result.currentLoad==='matched'&&
      result.behavior==='passed'&&instance.record.resourceDigest===staged.bundle.digest,
      'LIVE_PROOF_INCOMPLETE','receipt','Review the sealed source, archive, current document, script and behavior separately.');
    append(dir,'verified',{...result,resourceDigest:staged.bundle.digest,reason,at:new Date().toISOString()});
    verified++;
    notify({status:'verified',round,reason,receipt:round+'/receipt',host:round+'/host/chrome/host.json',
      artifactSha256:result.artifactSha256,documentSha256:result.binding.documentSha256,behavior:result.behavior});
  }

  process.once('SIGINT',stop);process.once('SIGTERM',stop);
  try{
    if(seconds)watcher=local.observeInputs(config.files,'LIVE_WATCH_IO');
    let previous=config.initial,revision=watcher?.revision(),stamp=config.stamp();
    await verify(previous);
    const deadline=performance.now()+seconds*1000;
    let probeAt=performance.now()+1200;
    while(watcher&&!finish&&performance.now()<deadline){
      await pause(75);
      const current=watcher.revision();
      if(current===revision){
        if(performance.now()<probeAt)continue;
        await confirm();config.verify();probeAt=performance.now()+1200;
        if(stamp===config.stamp())continue;
      }
      await pause(145);
      if(current!==watcher.revision())continue;
      const before=config.stamp(),candidate=config.read();
      if(candidate.sha256!==previous.sha256){
        await pause(145);
        if(current!==watcher.revision()||candidate.sha256!==config.read().sha256)continue;
        if(finish||performance.now()>=deadline)break;
        await confirm();
        await verify(candidate);
        previous=candidate;
      }
      stamp=before;revision=current;
    }
    await confirm();config.verify();
    need(config.read().sha256===previous.sha256,'LIVE_CHANGE_PENDING','inputs','The source changed near shutdown. The last receipt belongs to its original inputs.');
  }catch(e){failed=e}
  finally{
    watcher?.close();
    try{await close()}catch(e){failed??=e}
    process.off('SIGINT',stop);process.off('SIGTERM',stop);
  }
  const summary={outcome:failed?'stopped':'complete',verified,round,cleanup,automaticReplay:false,
    ...(failed?{failure:failed.field?failed.code:'RECEIPT_OPERATION_FAILED'}:{})};
  append(out,'session',summary);
  if(failed)throw failed;
  notify(summary);
}
module.exports={live};
