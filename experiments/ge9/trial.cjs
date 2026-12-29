'use strict';
// Test utilities only. Launch a fresh browser with a ZIP member from this lab.
// Action commands still run through the CLI, including target validation.
const fs=require('node:fs'),path=require('node:path');
const {execFileSync,spawnSync}=require('node:child_process');
const {createHash}=require('node:crypto');
const assert=require('node:assert/strict');
const {port,background,json}=require('../../tests/owned-chrome.cjs');
const {connect}=require('../../scripts/lib/cdp.cjs');
const cli=process.env.GE_ARCHIVE_CLI||require.resolve('../../scripts/dol-dev.cjs');
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const put=(file,x)=>{
  fs.writeFileSync(file,typeof x==='string'?x:JSON.stringify(x,null,2),{mode:0o600,flag:'wx'});
  return file;
};
function fresh(input){
  const dir=path.resolve(input);
  fs.mkdirSync(dir,{mode:0o700});
  return fs.realpathSync(dir);
}
function command(cwd,args,expected=0){
  const r=spawnSync(process.execPath,[cli,...args],{cwd,encoding:'utf8',timeout:130000,windowsHide:true});
  assert.equal(r.status,expected,args.slice(0,2).join(' ')+' '+(r.stderr||r.stdout).slice(0,500));
  try{return JSON.parse(r.stdout)}catch{return r.stdout.trim()}
}
function build(root,label,source,notes){
  const parent=fresh(path.join(root,label));
  put(path.join(parent,'ge.json'),{schemaVersion:1,files:['entry.js'],notes:'README.md',scriptMember:'entry.js',scriptPath:'/entry.js'});
  put(path.join(parent,'README.md'),notes);
  put(path.join(parent,'entry.js'),source);
  const delivery=path.join(parent,'delivery');
  const receipt=command(root,['project','pack','--file',path.join(parent,'ge.json'),'--out',delivery]);
  const installed=path.join(parent,'installed');
  const archive=path.join(delivery,'mod.zip');
  execFileSync(process.env.DOL_PYTHON||(process.platform==='win32'?'python':'python3'),
    ['-m','zipfile','-e',archive,installed]);
  const script=path.join(installed,'entry.js');
  const member=sha(fs.readFileSync(script));
  assert.equal(sha(source),member);
  assert.equal(receipt.sha256,sha(fs.readFileSync(archive)));
  const resources=put(path.join(parent,'resources.json'),{schemaVersion:1,resources:[{urlPath:'/entry.js',file:script}]});
  return {delivery,member,resources,zip:receipt.sha256};
}
async function visit(root,src,build,dir,fn){
  assert(process.env.GE_TEST_CHROME);
  const owner=background(['host','start','--file',src,'--chrome',process.env.GE_TEST_CHROME,'--resources',build.resources,
    '--mode','headless','--port',await port(),'--out',path.join(dir,'owned')]);
  let start,client;
  try{
    start=await owner.ready();
    const record=json(start.hostFile);
    const target=['--target','chrome:'+start.hostFile];
    const isolated=[...target,'--test-environment','yes'];
    const events=[];
    const {endpoint,targetId}=record.target;
    client=await connect(endpoint,8000,(kind,data)=>{
      if(kind==='Runtime.consoleAPICalled'&&data.type==='error'||kind==='Runtime.exceptionThrown')
        events.push({kind,at:data.timestamp});
    },targetId);
    const {send,evaluate}=client;
    await send('Runtime.enable');
    assert.equal(await evaluate('location.href'),start.url);
    const run=(args,expected)=>command(root,args,expected);
    const verify=(ref=build,code=0)=>run(['project','verify','--from',ref.delivery,'--host',start.hostFile],code);
    const loaded=verify();
    assert.equal(loaded.load,'matched');
    assert.equal(loaded.sha256,build.zip);
    assert.equal(loaded.behavior,'not-checked');
    return await fn({start,run,target,isolated,send,evaluate,events,verify,loaded});
  }finally{
    client?.close();
    if(owner.child.exitCode===null && !owner.child.signalCode){
      if(process.platform==='win32'&&start)process.kill(start.processId);
      else owner.child.kill('SIGINT');
    }
    const final=await owner.exit;
    assert.equal(final.code,0,final.errors);
  }
}
const size=dir=>{
  let bytes=0;
  for(const entry of fs.readdirSync(dir,{withFileTypes:true})){
    const file=path.join(dir,entry.name);
    if(entry.isDirectory())bytes+=size(file);
    else if(entry.isFile())bytes+=fs.statSync(file).size;
  }
  return bytes;
};
module.exports={fresh,put,sha,command,build,visit,size,json};
