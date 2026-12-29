'use strict';
// 10 intentional confirmations, no replay. Compare event intervals on the page
// rather than using wall time of a CLI process as simulated user input time.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const {once}=require('node:events');
const {open}=require('../../tests/session-client.cjs');
const {fresh,put,build,visit,size,json}=require('./trial.cjs');
const cli=process.env.GE_ARCHIVE_CLI||require.resolve('../../scripts/dol-dev.cjs');
const root=fresh(process.argv[2]);
const pack=build(root,'badge',fs.readFileSync(path.join(__dirname,'neutral/tickets.js'),'utf8'),'Synthetic badge cost experiment');
const modes=['light','steps','images'];
const result=[];
function count(dir){
  try{return size(dir)}catch(e){if(e.code==='ENOENT')return null;throw e}
}
async function runSteps(t,out,images) {
  const steps=[];
  for(let i=0;i<10;i++){
    steps.push({type:'web-click',selector:'#pay'});
    if(images)steps.push({type:'checkpoint',scope:'#passages',capture:['screenshot','dom','css']});
  }
  const file=put(out+'-steps.json',{schemaVersion:1,steps});
  const child=spawn(process.execPath,[cli,'play','journey',...t.isolated,'--task',out,'--file',file,
    '--state-diff','yes','--paths','$balance,$charges'],{cwd:root,windowsHide:true,timeout:128000});
  let errors='',response='';
  child.stderr.on('data',v=>{errors+=v});child.stdout.on('data',v=>{response+=v});
  const [code]=await once(child,'close');
  assert.equal(code,0,errors||response);
  const manifest=json(path.join(out,'step-000001','manifest.json'));
  const clicks=manifest.steps.filter(e=>e.type==='web-click'&&e.page==='click'&&e.receipt==='release');
  const artifacts=manifest.steps.flatMap(s=>s.artifacts||[]);
  assert.equal(artifacts.filter(a=>a.filename.endsWith('.png')).length,images?10:0);
  return clicks.length;
}
async function light(t){
  const hooks=[];
  try {
    const s=await open({isolated:t.isolated},fn=>hooks.push(fn));
    const view=await s.request({op:'look',scope:'#pay'});
    assert.equal(view.controls.length,1);
    let receipts=0;
    for(let i=0;i<10;i++){
      const r=await s.request({op:'click',ref:view.controls[0].ref});
      assert.equal(r.ok,true,JSON.stringify(r));
      if(r.receipt==='release'&&r.page==='click')receipts++;
    }
    await s.request({op:'close'});
    return receipts;
  } finally {for(const hook of hooks)await hook()}
}
visit(root,path.join(__dirname,'neutral/drawer/index.html'),pack,root,async t=>{
  const fixture=t.run(['play','fixture','save',...t.target,'--name','desk','--paths','$balance,$charges']).fixture;
  for(let i=0;i<9;i++){
    const mode=modes[(i+Math.floor(i/3))%3];
    const name=mode+'-'+i,out=path.join(root,name);
    const start=t.run(['play','fixture','load',...t.isolated,'--name','desk','--out',out]);
    assert.equal(start.fixture,fixture);
    const initial=size(out);
    let max=initial,samples=0,missing=0;
    const monitor=setInterval(()=>{
      const n=count(out);if(n===null){missing++;return}
      max=Math.max(max,n);samples++;
    },20);
    const begin=Date.now();
    let receipts;
    try{receipts=mode==='light'?await light(t):await runSteps(t,out,mode==='images')}
    finally{clearInterval(monitor)}
    const wallMs=Date.now()-begin;
    const {received,debits}=await t.evaluate('window.trial');
    assert.equal(receipts,10);
    assert.equal(received.length,10);
    assert.equal(debits.length,10);
    assert(received.every(e=>e.trusted&&e.id==='pay'));
    const gaps=received.slice(1).map((e,i)=>Math.round((e.at-received[i].at)*10)/10);
    t.run(['play','observe',...t.target,'--run',out]);
    const end=Object.fromEntries(json(path.join(out,'end.json')).state.rows);
    assert.deepEqual(end,{$balance:40,$charges:10});
    const retained=size(out);
    const row={mode,name,initial,measuredHighWater:Math.max(max,retained),samples,missing,retained,wallMs,
      gaps,medianGap:gaps.slice().sort((a,b)=>a-b)[4],spanMs:Math.round(received[9].at-received[0].at),
      requested:10,receipts,received:received.length,debits:debits.length};
    put(out+'-result.json',row);
    result.push(row);
    console.log(name,row.medianGap,row.spanMs,row.measuredHighWater,retained);
  }
  put(path.join(root,'summary.json'),{fixture,result});
}).catch(e=>{console.error(e);process.exitCode=1});
