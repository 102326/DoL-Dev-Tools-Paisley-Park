'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {browser,options,json,example}=require('./owned-chrome.cjs');
const {story}=require('./neutral-story.cjs');
const html=fs.readFileSync(example('panel.html'),'utf8');
const stage=(f,recipe,id,extra=[],code=0)=>f.run(['star','stage',...f.isolated,
  '--file',typeof recipe==='string'?recipe:f.write(id+'.json',recipe),'--out',f.file(id),...extra],code);
const current='[SugarCube.State.passage,SugarCube.State.variables.readings,document.querySelector("output").textContent]';
test('stage uses the bundled JSON, writes a normal capsule and verifies an optional return',options,async t=>{
  const f=await browser(t,html);
  const res=stage(f,example('station.json'),'scene',['--verify-return','yes']);
  assert.equal(JSON.parse(res.stdout).status,'verified');
  assert.deepEqual(await f.evaluate(current),['North',41,'41']);
  const report=json(f.file('scene','manifest.json'));
  assert.equal(report.roundTrip,'restored');
  assert.equal(report.assertionsPassed,1);
  assert.equal(json(f.file('scene','return','manifest.json')).status,'restored');
  await f.evaluate('document.querySelector("#add").click()');
  f.run(['star','jump',...f.isolated,'--capsule',f.file('scene','capsule.json'),'--out',f.file('again')]);
  assert.deepEqual(await f.evaluate(current),['North',41,'41']);
  assert.match(stage(f,example('station.json'),'scene',[],1).stderr,/OUTPUT_EXISTS/);
});
test('stage validates all fields before writing, protects saves and rejects ambiguous or non-writable state',options,async t=>{
  const f=await browser(t,html);
  const target={set:{$readings:88},passage:'North'};
  for(const [id,bad] of [['bad-passage',{...target,passage:'PRIVATE'}],['missing',{...target,set:{$readings:88,$missing:1}}],['type',{...target,set:{$readings:'PRIVATE'}}]]){
    const r=stage(f,bad,id,[],1);assert.match(r.stderr,/STAGE_(?:FIELD|PASSAGE)/);assert.doesNotMatch(r.stderr,/PRIVATE/);
    assert.deepEqual(await f.evaluate(current),['Station',0,'0']);
    assert.equal(fs.existsSync(f.file(id,'capsule.json')),false);
  }
  await f.evaluate('SugarCube.Config.saves.maxAutoSaves=1');
  assert.match(stage(f,target,'saves',[],1).stderr,/CAPSULE_UNSAFE|STAGE_UNSAFE/);
  assert.deepEqual(await f.evaluate(current),['Station',0,'0']);
  await f.evaluate('SugarCube.Config.saves.maxAutoSaves=0');
  await f.evaluate('(()=>{Object.defineProperty(SugarCube.State.variables,"readings",{writable:false});return true})()');
  assert.match(stage(f,target,'locked',[],1).stderr,/STAGE_FIELD/);
  assert.deepEqual(await f.evaluate(current),['Station',0,'0']);
});
test('false assertions withhold the capsule, failures after dispatch never repeat entry',options,async t=>{
  const f=await browser(t,html);
  const r=stage(f,{set:{$readings:7},passage:'North',expect:{$readings:9}},'wrong',[],1);
  assert.match(r.stderr,/STAGE_EXPECTATION/);
  assert.equal(json(f.file('wrong','manifest.json')).status,'expectation-failed');
  assert.equal(fs.existsSync(f.file('wrong','capsule.json')),false);
  assert.deepEqual(await f.evaluate(current),['North',7,'7']);
  const g=await browser(t,html);
  await g.evaluate(`(()=>{window.entered=0;const play=SugarCube.Engine.play;SugarCube.Engine.play=n=>{entered++;play(n);throw Error('PRIVATE')}})()`);
  const err=stage(g,{passage:'North'},'lost',[],1);
  assert.match(err.stderr,/STAGE_UNKNOWN/);assert.doesNotMatch(err.stderr,/PRIVATE/);
  assert.equal(await g.evaluate('entered'),1);
  assert.equal(json(g.file('lost','manifest.json')).status,'unknown');
  assert.equal(fs.existsSync(g.file('lost','capsule.json')),false);
  stage(g,{passage:'North'},'blocked',[],1);
  assert.equal(await g.evaluate('entered'),1);
});
test('stage on pinned SugarCube enters with 99 and expects 100 after passage code, including a real return',
  {...options,skip:options.skip||(!process.env.GE_TEST_STORY_FORMAT&&'opt in with SugarCube format')},async t=>{
  const f=await browser(t,story());
  for(let i=0;i<35&&!await f.evaluate('!!window.SugarCube?.Engine?.isIdle()');i++)await new Promise(r=>setTimeout(r,90));
  stage(f,{set:{$readings:99},passage:'Measure',expect:{$readings:100}},'s',['--verify-return','yes']);
  const snap=json(f.file('s','capsule.json')).snapshot;
  assert.equal(snap.active.readings,100);assert.equal(snap.state.history[snap.state.index].variables.readings,99);
  assert.deepEqual(await f.evaluate('[SugarCube.State.variables.readings,document.querySelector(".passage").innerText,localStorage.length]'),[100,'Readings: 100. Continue',0]);
});
