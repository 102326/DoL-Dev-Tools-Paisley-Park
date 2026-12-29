'use strict';
// Synthetic acceptance only. The independent listener observes what the page
// actually received, not what a particular CLI claims to have done.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {spawnSync}=require('node:child_process');
const {randomUUID}=require('node:crypto');
const {setTimeout:wait}=require('node:timers/promises');
const assert=require('node:assert/strict');
const {browser}=require('../../tests/owned-chrome.cjs');
const {connect}=require('../../scripts/lib/cdp.cjs');
const cli=process.env.GE_ARCHIVE_CLI||require.resolve('../../scripts/dol-dev.cjs');
const html=fs.readFileSync(path.join(__dirname,'neutral','controls.html'),'utf8');
const hooks=[];
const id=randomUUID();
const variant=process.argv[2];
const rows=[];
const labels=['Open','Open','Inside','Covered','Redraw','Replace','Read','Alert'];
const controls=['east','west','nested','hidden','redraw','drift','normal','late'];

function command(exe,args,env=process.env) {
  const p=spawnSync(process.execPath,[exe,...args],{env,encoding:'utf8',timeout:17000});
  let json;
  try{json=JSON.parse(p.stdout)}catch{/* non-JSON or command error */}
  return {ok:p.status===0&&!p.error,json,text:p.stdout||'',bytes:Buffer.byteLength(p.stdout||'')};
}

async function official(f){
  const exe=process.env.GE_OFFICIAL_CLI;
  assert(exe && path.isAbsolute(exe),'GE_OFFICIAL_CLI must be an absolute path to the Chrome DevTools CLI JS entry.');
  const home=fs.mkdtempSync(path.join(os.tmpdir(),'ge-tools-'));
  const env={...process.env,CHROME_DEVTOOLS_MCP_NO_USAGE_STATISTICS:'1',CI:'true',HOME:home,
    XDG_CACHE_HOME:path.join(home,'cache'),XDG_CONFIG_HOME:path.join(home,'config')};
  const run=(...args)=>command(exe,[...args,'--sessionId',id],env);
  hooks.unshift(async()=>{
    const result=run('stop');
    assert(result.ok);
    fs.rmSync(home,{recursive:true,force:true,maxRetries:5});
  });
  assert(run('start','--browserUrl',f.record.target.endpoint,'--usageStatistics=false','--performanceCrux=false','--idleTimeout=90s').ok);
  const list=run('list_pages','--output-format','json').json.pages;
  const exact=list.filter(p=>p.url===f.url);
  assert.equal(exact.length,1);
  assert.equal(list.filter(p=>p.title==='Weather station').length,2);
  const call=(method,...args)=>run(method,String(exact[0].id),...args,'--output-format','json','--rpc-timeout','8s');
  let buttons;
  return {
    look(){
      const r=call('take_snapshot');
      assert(r.ok);
      buttons=r.json.snapshot.children.filter(n=>n.role==='button');
      assert.deepEqual(buttons.map(b=>b.name),labels);
      return r;
    },
    click(i){return call('click',buttons[i].id)},
    errors(){return call('list_console_messages').text.includes('LOCAL DELAY')},
    dialog(){return call('handle_dialog','dismiss').ok}
  };
}

function separate(f){
  let n=0;
  return {
    look(){return command(cli,['play','observe',...f.target,'--out',f.file('observe-'+n++),'--gameplay','yes','--format','text'])},
    click(i){
      const file=f.write('action-'+n+'.json',{type:'web-click',selector:'#'+controls[i]});
      return command(cli,['play','action',...f.isolated,'--out',f.file('action-'+n++),'--file',file]);
    },
    errors:()=>null,
    dialog:()=>null
  };
}

async function live(f){
  const client=await require('../../tests/session-client.cjs').open(f,cb=>hooks.unshift(cb));
  let current;
  const seen=[];
  const convert=r=>{
    seen.push(...r.events);
    return {ok:r.ok,text:JSON.stringify(r),bytes:Buffer.byteLength(JSON.stringify(r))};
  };
  const has=async kind=>{
    convert(await client.request({op:'events'}));
    return seen.some(e=>e.kind===kind);
  };
  return {
    async look(){
      const response=await client.request({op:'look',labels:true});
      current=response.controls;
      assert.deepEqual(current.map(c=>c.label),labels);
      return convert(response);
    },
    async click(i){return convert(await client.request({op:'click',ref:current[i].ref}))},
    errors:()=>has('console.error'),
    dialog:()=>has('dialog')
  };
}
async function exercise(){
  assert(['official','separate','session'].includes(variant));
  const f=await browser({after:cb=>hooks.unshift(cb)},html);
  const {targetId,endpoint}=f.record.target;
  f.url=await f.evaluate('location.href');
  const request=(suffix,method='GET')=>fetch(endpoint+'/json/'+suffix,{method,signal:AbortSignal.timeout(3500)});
  const other=await (await request('new?'+encodeURIComponent(f.url+'#peer'),'PUT')).json();
  assert(other.id!==targetId);
  const peer=await connect(endpoint,3000,()=>{},other.id);
  hooks.unshift(()=>peer.close());
  for(let i=0;i<40 && (await peer.evaluate('document.title'))!=='Weather station';i++)await wait(50);
  assert.equal(await peer.evaluate('document.title'),'Weather station');
  assert((await request('activate/'+targetId)).ok);
  const events=[];
  const oracle=await connect(endpoint,5000,(name,params)=>{
    if(name==='Page.javascriptDialogOpening')events.push('dialog');
    if(name==='Runtime.consoleAPICalled'&&params.type==='error')events.push('console');
  },targetId);
  hooks.unshift(()=>oracle.close());
  await oracle.send('Page.enable');await oracle.send('Runtime.enable');
  assert(await oracle.evaluate('!document.hidden'));
  const start=Date.now();
  const driver=variant==='official'?await official(f):variant==='separate'?separate(f):
    await live(f);
  const initMs=Date.now()-start;
  const first=Date.now();
  const initial=await driver.look();
  assert(initial.ok);
  const lookMs=Date.now()-first;
  let previous=0;
  for(let i=0;i<controls.length;i++){
    if(i>0)assert((await driver.look()).ok);
    if(i===4)await oracle.evaluate("replace('redraw')");
    const begin=Date.now();
    const r=await driver.click(i);
    const ms=Date.now()-begin;
    let received;
    if(i===7){
      await wait(620);
      const dialog=await driver.dialog();
      if(events.includes('dialog')&&(variant!=='official'||!dialog))await oracle.send('Page.handleJavaScriptDialog',{accept:false});
      rows.push({event:'dialog',observed:dialog});
    }
    const log=await oracle.evaluate('log');
    received=log.slice(previous);
    previous=log.length;
    rows.push({case:controls[i],ok:r.ok,ms,bytes:r.bytes,received});
    if(i===6){await wait(260);rows.push({event:'console',observed:await driver.errors()})}
  }
  assert(events.includes('console')&&events.includes('dialog'));
  const peerLog=await peer.evaluate('log');
  assert.equal(peerLog.length,0);
  await driver.look();
  assert((await request('close/'+targetId)).ok);
  await wait(250);
  let refused=false;
  try{refused=!(await driver.click(0)).ok}catch{refused=true}
  assert.equal((await peer.evaluate('log')).length,0);
  assert(refused,'lost target was not reported');
  if(variant==='session'){
    for(const row of rows){
      if(row.event){assert.equal(row.observed,true);continue}
      const expected=!['hidden','redraw','drift'].includes(row.case);
      assert.equal(row.ok,expected);
      assert.deepEqual(row.received,expected?[[row.case,false,true]]:[]);
    }
  }
  const version=variant==='official'?command(process.env.GE_OFFICIAL_CLI,['--version']).text.trim():
    require(path.resolve(path.dirname(cli),'../package.json')).version;
  const summary={variant,version,initMs,lookMs,lookBytes:initial.bytes,
    privateLabel:initial.text.includes('PRIVATE_LABEL'),peerClicks:0,refusedAfterDisconnect:refused,events,rows};
  console.log(JSON.stringify(summary));
}
(async()=>{
  try{await exercise()}finally{
    const errors=[];
    for(const clean of hooks)try{await clean()}catch(e){errors.push(e)}
    if(errors.length)throw errors[0];
  }
})().catch(e=>{console.error(rows,e);process.exitCode=1});
