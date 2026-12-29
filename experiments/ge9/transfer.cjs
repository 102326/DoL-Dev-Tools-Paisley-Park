'use strict';
// A small fixed list is sufficient for this regression. Never infer a pass
// from old and new versions producing the same output on a wide screen.
const {fresh,put,sha,command,build,visit,json}=require('./trial.cjs');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {setTimeout:pause}=require('node:timers/promises');
const src=path.join(__dirname,'neutral','transfer');
const old=fs.readFileSync(path.join(src,'entry.js'),'utf8');
const changes={
  old,
  partial:old.replace('!toggle.contains(event.relatedTarget)','event.relatedTarget!==panel'),
  fixed:old.replace('!toggle.contains(event.relatedTarget)','!root.contains(event.relatedTarget)')
};
const root=fresh(process.argv[2]);
const file=name=>path.join(root,name);
const subjects=Object.fromEntries(Object.entries(changes).map(([name,code])=>
  [name,build(root,name,code,'Synthetic transfer station. The toggle should open the drawer. Reload for a new attempt.')]));
assert.equal(new Set(Object.values(subjects).map(v=>v.member)).size,3);
const click=put(file('open.json'),{type:'web-click',selector:'#toggle'});
const timeout=put(file('wait.json'),{schemaVersion:1,steps:[
  {type:'wait',selector:'#not-ready',condition:'visible',timeoutMs:120},
  {type:'web-click',selector:'#toggle'}
]});
const plan=[
  ['old',1100],['old',390],['partial',390],['fixed',390],['fixed',1100],
  ['fixed',390,'wrong-install'],['fixed',390,'timeout'],
  ['fixed',390,'keyboard'],['fixed',390,'repeat']
];
let fixture;
const result=[];
const flush=()=>put(file('case-'+result.length+'.json'),result.at(-1));
async function one(index,[expected,width,condition='regular']){
  const base='run-'+index;
  const height=width===390?844:820;
  const details={id:base,build:expected,requestedZIP:subjects[expected].zip,width,height,condition};
  if(condition==='keyboard')return {...details,status:'not-tested',reason:'physical-keyboard-viewport-unavailable'};
  const dir=fresh(file(base));
  const actual=condition==='wrong-install'?'old':expected;
  const member=subjects[actual].member;
  return visit(root,path.join(src,'index.html'),subjects[actual],dir,async t=>{
    const {run,send,events,evaluate,loaded}=t;
    const identity={zip:loaded.sha256,member,document:loaded.documentSha256};
    if(condition==='wrong-install'){
      const refused=t.verify(subjects[expected],2);
      assert.notEqual(refused.load,'matched');
      assert.equal(await evaluate('SugarCube.State.variables.visits'),0);
      return {...details,identity,status:'precondition-failed',load:refused.load,requests:0};
    }
    await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});
    assert.deepEqual(await evaluate('[innerWidth,innerHeight]'),[width,height]);
    if(!fixture)fixture=run(['play','fixture','save','--name','station',...t.target,'--paths','$visits,$route']).fixture;
    const out=path.join(dir,'round');
    const start=run(['play','fixture','load','--name','station',...t.isolated,'--out',out]);
    assert.equal(start.fixture,fixture);
    await evaluate("window.received=[];window.addEventListener('click',e=>received.push([e.target.id,e.isTrusted]),true);1");
    if(condition==='timeout'){
      const stalled=run(['play','journey','--task',out,...t.isolated,'--file',timeout],1);
      assert.equal(stalled.completed,0);
      assert.equal(stalled.steps,1);
      const manifest=json(path.join(out,'step-000001','manifest.json'));
      assert.equal(manifest.steps[0].type,'wait');
      assert.equal(manifest.steps[0].reason,'condition-timeout');
      assert.equal(manifest.steps[0].diagnostic.code,'WAIT_CONDITION_TIMEOUT');
      assert.equal(manifest.steps[0].lastMatches,0);
      assert.deepEqual(await evaluate('received'),[]);
      return {...details,identity,status:'timeout',requests:0,manifest:base+'/round/step-000001/manifest.json'};
    }
    // This is an instrumented diagnostic run, never performance evidence.
    await send('Debugger.enable');
    await send('Profiler.enable');
    await send('Profiler.startPreciseCoverage',{callCount:true,detailed:true});
    const action=run(['play','action',...t.isolated,'--file',click,'--task',out,'--round',base]);
    assert.equal(action.last,'acknowledged');
    assert.equal(action.page,'click');
    await pause(420);
    const scene=await evaluate('({focus:document.activeElement.id,expanded:document.querySelector("#toggle").ariaExpanded,visible:!document.querySelector("#drawer").hidden,visits:SugarCube.State.variables.visits,received})');
    const coverage=await send('Profiler.takePreciseCoverage');
    await send('Profiler.stopPreciseCoverage');
    const matching=coverage.result.filter(s=>s.url===new URL('/entry.js',t.start.url).href);
    assert.equal(matching.length,1);
    const source=await send('Debugger.getScriptSource',{scriptId:matching[0].scriptId});
    assert.equal(sha(source.scriptSource),member);
    const seen=matching[0].functions.filter(x=>['openDrawer','leaveButton'].includes(x.functionName))
      .map(x=>({function:x.functionName,start:x.ranges[0].startOffset,end:x.ranges[0].endOffset,calls:x.ranges[0].count}));
    assert.equal(seen.find(x=>x.function==='openDrawer')?.calls,1);
    if(width===390)assert.equal(seen.find(x=>x.function==='leaveButton')?.calls,1);
    await send('Profiler.disable');
    await send('Debugger.disable');
    run(['play','observe',...t.target,'--run',out,'--screenshot','yes']);
    const end=json(path.join(out,'end.json'));
    assert.equal(end.fixture,fixture);
    assert.deepEqual(scene.received,[['toggle',true]]);
    assert.equal(scene.visits,1);
    const ok=scene.visible&&scene.expanded==='true'&&(width!==390||scene.focus==='query')&&events.length===0;
    return {...details,identity,fixture,status:ok?'pass':'behavior-failed',requests:1,
      scene,seen,errors:events.length,manifest:base+'/round/step-000001/manifest.json'};
  });
}
(async()=>{
  for(const [i,condition] of plan.entries()){
    try{result.push(await one(i,condition))}
    catch(e){
      result.push({id:'run-'+i,status:'harness-error'});
      console.error(i,e);
    }
    flush();
    console.log(i,result.at(-1).status);
  }
  const counts=Object.fromEntries([...new Set(result.map(r=>r.status))].map(k=>[k,result.filter(r=>r.status===k).length]));
  put(file('summary.json'),{planned:plan.length,counts,result});
  assert.deepEqual(counts,{pass:4,'behavior-failed':2,'precondition-failed':1,timeout:1,'not-tested':1});
  assert.deepEqual(result.slice(0,5).map(r=>r.status),['pass','behavior-failed','behavior-failed','pass','pass']);
  for(const [i,j] of [[0,4],[1,3],[2,3]]){
    const out=file('compare-'+i+'-'+j);
    const diff=command(root,['play','compare','--before',file('run-'+i+'/round'),'--after',file('run-'+j+'/round'),'--out',out,'--format','json']);
    assert.equal(diff.a.steps.observed,1);
    assert.equal(diff.b.steps.observed,1);
    assert.ok(fs.existsSync(path.join(out,'compare.html')));
  }
  console.log(JSON.stringify({planned:plan.length,counts,compared:3,keyboard:'not-tested'}));
})().catch(e=>{console.error(e);process.exitCode=1});
