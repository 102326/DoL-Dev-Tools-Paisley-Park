'use strict';
// Opt-in neutral CLI fixture. Only the host process we launched owns a browser.
const assert = require('node:assert/strict');
const {spawn, spawnSync} = require('node:child_process');
const {once} = require('node:events');
const fs = require('node:fs');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');
const readline = require('node:readline');
const cli = process.env.GE_ARCHIVE_CLI || require.resolve('../scripts/dol-dev.cjs');
const {ChromeHost} = require(path.join(path.dirname(cli),'lib','chrome-host.cjs'));
const example=name=>path.resolve(path.dirname(cli),'..','examples','workshop',name);
const chrome = process.env.GE_TEST_CHROME;
const options = {skip: chrome ? false : 'opt in with GE_TEST_CHROME pointing to Chrome', timeout: 120000};
const json = file => JSON.parse(fs.readFileSync(file,'utf8'));
async function port(){
  const server = net.createServer().listen(0, '127.0.0.1');
  await once(server, 'listening');
  const value = server.address().port;
  await new Promise(resolve=>server.close(resolve));
  return String(value);
}
function run(args, expected=0, cwd=undefined) {
  const result=spawnSync(process.execPath,[cli,...args],{cwd,encoding:'utf8',windowsHide:true,timeout:45000});
  assert.equal(result.status,expected,[args[0],args[1],result.error,result.stderr,result.stdout].join(' '));
  return result;
}
function background(args){
  const child=spawn(process.execPath,[cli,...args],{stdio:['ignore','pipe','pipe'],windowsHide:true});
  let errors='',stdout='';
  child.stderr.on('data',data=>{errors+=data});
  const lines=readline.createInterface({input:child.stdout});
  lines.on('line',s=>{stdout+=s+'\n'});
  const exit=once(child,'close').then(([code,signal])=>({code,signal,errors,stdout}));
  async function ready(){
    const abort=AbortSignal.timeout(30000);
    const first=await Promise.race([once(lines,'line',{signal:abort}),exit.then(x=>{throw Error(x.errors||'Early exit')})]);
    return JSON.parse(first[0]);
  }
  return {child,exit,ready};
}
async function browser(t,html) {
  assert.ok(chrome&&path.isAbsolute(chrome));
  const parent=process.env.GE_TEST_KEEP||os.tmpdir();
  const dir=fs.mkdtempSync(path.join(parent,'ge-neutral-'));
  if(process.env.GE_TEST_KEEP)t.diagnostic('Private fixture directory '+dir);
  const file=(...items)=>path.join(dir,...items);
  const write=(name,text)=>{fs.writeFileSync(file(name),typeof text==='string'?text:JSON.stringify(text),{flag:'wx'});return file(name)};
  const source=write('index.html',html);
  const owner=background(['host','start','--file',source,'--chrome',chrome,'--port',await port(),'--mode','headless','--out',file('owned')]);
  let start;
  t.after(async()=>{
    if(owner.child.exitCode===null && !owner.child.signalCode) {
      if(process.platform==='win32' && start)process.kill(start.processId);
      else owner.child.kill('SIGINT');
    }
    const result=await owner.exit;
    assert.equal(result.code,0,result.errors);
    if(!process.env.GE_TEST_KEEP)fs.rmSync(dir,{recursive:true,force:true,maxRetries:5});
  });
  start=await owner.ready();
  const record=json(start.hostFile);
  assert.equal(start.processId,record.target.processId);
  assert.equal(record.profilePath,fs.realpathSync(file('owned','chrome','browser-profile')));
  const target=['--target','chrome:'+start.hostFile];
  const isolated=[...target,'--test-environment','yes'];
  const evaluate=async (expression,host=start.hostFile)=>{
    const session=await new ChromeHost(json(host).target).open();
    try{return await session.evaluate(expression)}finally{session.close()}
  };
  return {dir,file,write,start,record,run,target,isolated,evaluate};
}
// Bounded re-entry, shared by incident and multi-generation tests.
const pairedRefresh=`function refreshLeft(n,link){
      document.querySelector('div').style.setProperty('--private_left',String(n));
      if(link)refreshRight(n+1,link);
    }
    function refreshRight(n,link){
      document.querySelector('button').classList.toggle('private_right');
      if(n<15)refreshLeft(n+1,link);
      else console.warn('private_limit');
    }
    function tick(link){
      let runs=0;
      const timer=setInterval(()=>{refreshLeft(runs%2*2,link);if(++runs===96)clearInterval(timer)},16);
    }`;
module.exports={browser,options,background,json,run,example,port,ChromeHost,pairedRefresh};
