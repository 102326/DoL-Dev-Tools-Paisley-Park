'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {browser,options,json,example}=require('./owned-chrome.cjs');
const {story}=require('./neutral-story.cjs');
const {namespace}=require('../scripts/lib/game-receipts.cjs');
const html=fs.readFileSync(example('panel.html'),'utf8');
const base={name:'read',stage:{set:{$readings:3},passage:'North',expect:{$readings:3}},
  paths:['$readings'],action:{type:'web-click',selector:'#add'},expect:{$readings:4}};
const smoke=(f,id,cases,code=0,flags=[])=>f.run(['play','smoke',...f.isolated,'--out',f.file(id),
  '--file',typeof cases==='string'?cases:f.write(id+'.json',{cases}),...flags],code);
const read=(f,id,...more)=>json(f.file(id,...more,'manifest.json'));
const current='[State.passage,State.variables.readings,document.querySelector("#count").textContent]';

test('two real CLI cases observe unchanged business state and expected change, then capture and restore nine samples',options,async t=>{
  const f=await browser(t,html);
  const before=await f.evaluate('[innerWidth,innerHeight,devicePixelRatio]');
  const r=smoke(f,'run',example('smoke.json'),0,['--exclusive-metrics','yes']);
  assert.equal(JSON.parse(r.stdout).status,'passed');
  const m=read(f,'run');
  assert.equal(m.completed,2);assert.equal(m.status,'passed');assert.equal(m.automaticReplay,false);
  assert.deepEqual(m.cases.map(c=>c.status),['passed','passed']);
  assert.deepEqual(await f.evaluate(current),['North',42,'42']);
  assert.deepEqual(await f.evaluate('[innerWidth,innerHeight,devicePixelRatio]'),before);
  const first=read(f,'run','case-1'),second=read(f,'run','case-2');
  assert.equal(first.dispatch,'acknowledged');assert.equal(first.wait,'satisfied');
  assert.equal(first.delta.changed,0);assert.equal(second.delta.changed,1);
  assert.equal(second.unexpected,0);assert.equal(second.watch,'quiet');
  assert.equal(second.documentHash,first.documentHash);
  const report=read(f,'run','case-2','sheet');
  assert.equal(report.observedViewportRestored,true);assert.equal(report.profiles[0].samples.length,3);
  assert.ok(fs.existsSync(f.file('run','case-2','sheet','contact-sheet.png')));
  assert.equal(json(f.file('run','case-2','state-diff.json')).changes[0].after,42);
  assert.equal(fs.existsSync(f.file('run','case-1','incident')),false);
  assert.equal(fs.existsSync(f.file('run','case-1','action-intent.json')),true);
});
test('the watch is armed before jump and captures a render error even when the restored hash is correct',options,async t=>{
  const f=await browser(t,html.replace('Engine:{show:render,','Engine:{show(){render();console.error("PRIVATE_FAULT")},'));
  f.run(['star','freeze',...f.isolated,'--out',f.file('entry.json')]);
  const original=fs.readFileSync(f.file('entry.json'));
  await f.evaluate('document.querySelector("#add").click()');
  const scene={...base,stage:undefined,capsule:'entry.json',expect:{$readings:1}};
  const res=smoke(f,'restore',[scene,{...base,name:'never'}],2);
  assert.doesNotMatch(res.stdout+res.stderr,/PRIVATE_FAULT/);
  const root=read(f,'restore'),first=read(f,'restore','case-1');
  assert.equal(root.cases[1].status,'not-run');assert.equal(first.dispatch,'not-dispatched');
  assert.equal(read(f,'restore','case-1','entry').status,'restored');
  assert.equal(read(f,'restore','case-1','incident').trigger,'console.error');
  assert.equal(first.reason,'SMOKE_INCIDENT');
  assert.deepEqual(await f.evaluate(current),['Station',0,'0']);
  assert.deepEqual(fs.readFileSync(f.file('entry.json')),original);
  assert.equal(fs.existsSync(f.file('restore','case-2')),false);
});
test('polls an explicit completion signal, then catches a delayed unexpected state change and refuses to advance',options,async t=>{
  const f=await browser(t,html);
  await f.evaluate(`(()=>{State.variables.clock=0;State.variables.clockwise=0;
    document.querySelector('#add').onclick=()=>{
      State.variables.readings++;
      setTimeout(()=>{document.body.dataset.done='yes';State.variables.clock++},120);
      setTimeout(()=>{State.variables.clockwise++},400);
      render();
    }})()`);
  const first={...base,paths:['$readings','$clock','$clockwise'],ignore:['$clock'],
    waitFor:{selector:"body[data-done=yes]",condition:'exists',timeoutMs:1500}};
  smoke(f,'extra',[first,{...base,name:'never'}],2);
  const r=read(f,'extra','case-1');
  assert.equal(r.reason,'SMOKE_UNEXPECTED');assert.equal(r.unexpected,1);assert.equal(r.wait,'satisfied');
  const d=json(f.file('extra','case-1','state-diff.json'));
  assert.deepEqual(d.changes.map(c=>c.path).sort(),['$clockwise','$readings']);
  assert.equal(d.before.ignored,1);assert.equal(d.after.ignored,1);
  assert.equal(read(f,'extra').cases[1].status,'not-run');
  assert.equal(await f.evaluate('State.variables.readings'),4);
});
test('avoids vacuous successes, missing protected coverage, ambiguous clicks and action retries',options,async t=>{
  const f=await browser(t,html);
  const conditions=[
    ['vacuous',{expect:{$readings:3}},'SMOKE_ALREADY'],
    ['missing',{paths:['$readings','$unavailable']},'STATE_INCOMPLETE'],
    ['ambiguous',{action:{type:'web-click',selector:'button'}},'SMOKE_REJECTED']
  ];
  for(const [id,edits,why] of conditions){
    smoke(f,id,[{...base,...edits}],2);
    const r=read(f,id,'case-1');assert.equal(r.reason,why);
    assert.equal(r.dispatch,'not-dispatched');assert.equal(await f.evaluate('State.variables.readings'),3);
  }
  const waitFor={selector:'#never',condition:'exists',timeoutMs:160};
  smoke(f,'no-signal',[{...base,waitFor},{...base,name:'stop'}],2);
  assert.equal(read(f,'no-signal','case-1').reason,'SMOKE_WAIT');
  assert.equal(await f.evaluate('State.variables.readings'),4);
  const unsettled=json(f.file('no-signal','case-1','unsettled-state-diff.json'));
  assert.equal(unsettled.settled,false);assert.equal(unsettled.changes[0].after,4);
  assert.equal(read(f,'no-signal').cases[1].status,'not-run');
});
test('post-click console errors and thrown dispatch preserve separate outcomes and never auto-retry',options,async t=>{
  const f=await browser(t,html);
  const trigger={...base,action:{type:'web-click',selector:'#signal'}};
  smoke(f,'alert',[trigger],2);
  assert.equal(read(f,'alert','case-1','incident').trigger,'console.error');
  assert.equal(read(f,'alert','case-1').dispatch,'acknowledged');
  await f.evaluate(`(()=>{window.calls=0;const el=document.querySelector("#add");el.click=()=>{calls++;State.variables.readings++;render();throw Error('PRIVATE')}})()`);
  const failed=smoke(f,'unknown',[base,{...base,name:'no'}],1);
  assert.doesNotMatch(failed.stderr+failed.stdout,/PRIVATE/);
  assert.equal(await f.evaluate('calls'),1);
  const r=read(f,'unknown','case-1');assert.equal(r.dispatch,'unknown');assert.equal(r.status,'unknown');
  const evidence=json(f.file('unknown','case-1','unsettled-state-diff.json'));
  assert.equal(evidence.settled,false);assert.equal(evidence.changed,1);
  assert.equal(read(f,'unknown').cases[1].status,'not-run');
  assert.match(f.run(['star','stage',...f.isolated,'--out',f.file('blocked'),'--file',example('station.json')],1).stderr,/CAPSULE_UNKNOWN/);
  assert.equal(await f.evaluate('calls'),1);
});
test('GER and modified capsule inputs block even an earlier listed scene',options,async t=>{
  const f=await browser(t,html);
  f.run(['star','freeze',...f.isolated,'--out',f.file('sealed.json')]);
  const saved=json(f.file('sealed.json'));saved.snapshot.active.readings=95;f.write('bad.json',saved);
  const forged={...base,name:'forged',stage:undefined,capsule:'bad.json'};
  assert.match(smoke(f,'preflight',[base,forged],1).stderr,/CAPSULE_INTEGRITY/);
  assert.deepEqual(await f.evaluate(current),['Station',0,'0']);
  await f.evaluate('(()=>{Object.defineProperty(window,'+JSON.stringify(namespace)+',{value:{version:1,records:{unresolved:{status:"unknown"}}}});return true})()');
  assert.match(smoke(f,'guard',[base],1).stderr,/CAPSULE_GOAL/);
  assert.equal(await f.evaluate('State.variables.readings'),0);
});
test('real neutral SugarCube enters a new turn, dispatches once, independently verifies the next passage and increment',
  {...options,skip:options.skip||(!process.env.GE_TEST_STORY_FORMAT&&'optional upstream engine')},async t=>{
    const f=await browser(t,story());
    const plan={name:'reading',stage:{passage:'Measure',set:{$readings:5},expect:{$readings:6}},
      action:{type:'web-click',selector:'.passage a.link-internal'},paths:['$readings'],expect:{$readings:7},
      waitFor:{selector:'.passage[data-passage="North"]',condition:'visible',timeoutMs:2800}};
    smoke(f,'story',[plan]);
    assert.equal(read(f,'story','case-1').delta.changed,1);
    assert.deepEqual(await f.evaluate('[SugarCube.State.passage,SugarCube.State.variables.readings]'),['North',7]);
  });
test('input requires a real outcome, string equality does not disclose typed text, and protected inputs remain untouched',options,async t=>{
  const f=await browser(t,html.replace('</nav>','</nav><input id="q"><input type="password" id="locked">'));
  await f.evaluate(`(()=>{State.variables.query='';document.querySelector('#q').oninput=e=>{State.variables.query=e.target.value}})()`);
  const spec={...base,paths:['$readings','$query'],action:{type:'web-input',selector:'#q',value:'PRIVATE_TEXT'},expect:{$query:'PRIVATE_TEXT'}};
  smoke(f,'write',[spec]);
  assert.equal(await f.evaluate('State.variables.query'),'PRIVATE_TEXT');
  for(const file of ['manifest','state-diff','action-readback','action-intent']){
    assert.doesNotMatch(JSON.stringify(json(f.file('write','case-1',file+'.json'))),/PRIVATE_TEXT/);
  }
  smoke(f,'protected',[{...spec,action:{...spec.action,selector:'#locked'},expect:{$query:'different'}}],2);
  assert.equal(read(f,'protected','case-1').dispatch,'not-dispatched');
  assert.equal(await f.evaluate('document.querySelector("#locked").value'),'');
  smoke(f,'next',[base]);
});
test('a quiet jump-only case can verify layout state, a wrong expected value stops downstream work',options,async t=>{
  const f=await browser(t,html);
  f.run(['star','freeze',...f.isolated,'--out',f.file('entry.json')]);
  await f.evaluate('document.querySelector("#add").click()');
  const replay={name:'replay',capsule:'entry.json',paths:['$readings'],expect:{$readings:0},
    waitFor:{selector:'.passage[data-passage="Station"]',condition:'visible',timeoutMs:1500}};
  smoke(f,'check',[replay,{...base,expect:{$readings:9}},{...base,name:'never'}],2);
  const report=read(f,'check');
  assert.equal(report.completed,1);assert.equal(report.reason,'SMOKE_EXPECT');
  assert.equal(read(f,'check','case-1').dispatch,'not-dispatched');
  assert.deepEqual(read(f,'check','case-2').unmet,[0]);
  assert.equal(report.cases[2].status,'not-run');
});
test('a renderer fault during stage stops a subsequent action, and an unknown entry remains pending',options,async t=>{
  const f=await browser(t,html);
  await f.evaluate(`(()=>{const enter=SugarCube.Engine.play;window.entries=0;SugarCube.Engine.play=n=>{
    entries++;enter(n);console.error('PRIVATE_RENDER');if(entries===2)throw Error('PRIVATE')
  }})()`);
  smoke(f,'fault',[base],2);
  assert.equal(read(f,'fault','case-1').reason,'SMOKE_INCIDENT');
  assert.equal(read(f,'fault','case-1').dispatch,'not-dispatched');
  smoke(f,'lost',[base],1);
  assert.equal(read(f,'lost','case-1').status,'unknown');
  assert.equal(read(f,'lost','case-1','incident').capsule.reason,'jump-pending');
  assert.equal(await f.evaluate('entries'),2);
  assert.equal(await f.evaluate('State.variables.readings'),3);
});
test('losing a document during dispatch preserves an unknown outcome without following it to another page',options,async t=>{
  const f=await browser(t,html);
  await f.evaluate(`(()=>{document.querySelector('#add').onclick=()=>{State.variables.readings++;location.hash='changed'}})()`);
  smoke(f,'nav',[base,{...base,name:'stop'}],1);
  const m=read(f,'nav'),r=read(f,'nav','case-1');
  assert.equal(m.status,'unknown');assert.equal(r.dispatch,'unknown');assert.equal(r.status,'unknown');
  assert.equal(r.reason,'SMOKE_UNKNOWN');assert.equal(m.cases[1].status,'not-run');
  assert.ok(fs.existsSync(f.file('nav','case-1','action-intent.json')));
  assert.equal(fs.existsSync(f.file('nav','case-1','unsettled-state-diff.json')),false);
});
test('a valid wait that becomes false before readback cannot certify a transient result',options,async t=>{
  const f=await browser(t,html);
  await f.evaluate(`(()=>{document.querySelector('#add').onclick=()=>{State.variables.readings++;
    document.body.dataset.pass='yes';setTimeout(()=>delete document.body.dataset.pass,350);render()}})()`);
  const waitFor={selector:'[data-pass=yes]',condition:'exists',timeoutMs:750};
  smoke(f,'transient',[{...base,waitFor}],2);
  const r=read(f,'transient','case-1');
  assert.equal(r.reason,'SMOKE_WAIT');assert.equal(r.wait,'lost');
  assert.equal(r.dispatch,'acknowledged');assert.equal(r.delta.changed,1);
});
test('a selector result arriving after the wait deadline is recorded as late even if already true at readback',options,async t=>{
  const f=await browser(t,html);
  await f.evaluate(`(()=>{
    const q=document.querySelectorAll.bind(document);let slow=false;
    document.querySelectorAll=selector=>{
      if(slow&&selector==='[data-late]'){
        const until=performance.now()+140;while(performance.now()<until){}
        document.body.dataset.late='yes';
      }
      return q(selector);
    };
    document.querySelector('#add').onclick=()=>{State.variables.readings++;render();slow=true};
  })()`);
  smoke(f,'late',[{...base,waitFor:{selector:'[data-late]',condition:'exists',timeoutMs:50}}],2);
  const result=read(f,'late','case-1');
  assert.equal(result.wait,'timeout');assert.equal(result.reason,'SMOKE_WAIT');
  assert.equal(result.dispatch,'acknowledged');assert.equal(await f.evaluate('State.variables.readings'),4);
});
