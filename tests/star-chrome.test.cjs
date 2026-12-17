'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {browser,options,background,json,example}=require('./owned-chrome.cjs');
const {story}=require('./neutral-story.cjs');
const html=fs.readFileSync(example('panel.html'),'utf8');
const freeze=(f,name='one',extra=[],code=0)=>f.run(['star','freeze',...f.isolated,'--out',f.file(name+'.json'),...extra],code);
const jump=(f,name='one',out='restored',extra=[],code=0)=>f.run(['star','jump',...f.isolated,'--capsule',f.file(name+'.json'),'--out',f.file(out),...extra],code);
function click(f,selector,id){
  const file=f.write(id+'.json',{type:'web-click',selector});
  f.run(['play','action',...f.isolated,'--file',file,'--out',f.file(id)]);
}
const readings=`[SugarCube.State.passage,SugarCube.State.variables.readings,document.querySelector('output').textContent,localStorage.getItem('theme')]`;
test('freeze and jump use one bound main document, approved UI keys and an independent readback',options,async t=>{
  const f=await browser(t,html);
  click(f,'#add','add');
  await f.evaluate("localStorage.setItem('theme','light')");
  const captured=freeze(f,'one',['--prefs','theme,fontScale']);
  assert.equal(JSON.parse(captured.stdout).status,'ready');
  const capsule=json(f.file('one.json'));
  assert.equal(capsule.snapshot.passage,'Station');
  assert.equal(capsule.snapshot.active.readings,1);
  assert.deepEqual(capsule.snapshot.preferences,{theme:'light',fontScale:null});
  assert.equal(Object.hasOwn(capsule,'key'),false);
  assert.match(freeze(f,'one',[],1).stderr,/OUTPUT_EXISTS/);
  click(f,'#next','next');
  click(f,'#add','add2');
  await f.evaluate("(()=>{localStorage.theme='dark';localStorage.fontScale='2';return true})()");
  assert.deepEqual(await f.evaluate(readings),['North',2,'2','dark']);
  const tampered=structuredClone(capsule);
  tampered.snapshot.state.history[0].variables.readings=77;
  f.write('forged.json',tampered);
  assert.match(jump(f,'forged','fake',[],1).stderr,/CAPSULE_INTEGRITY/);
  assert.equal(fs.existsSync(f.file('fake')),false);
  assert.deepEqual(await f.evaluate(readings),['North',2,'2','dark']);
  const result=jump(f);
  assert.equal(JSON.parse(result.stdout).status,'restored');
  assert.deepEqual(await f.evaluate(readings),['Station',1,'1','light']);
  assert.equal(await f.evaluate("localStorage.getItem('fontScale')"),null);
  const manifest=json(f.file('restored','manifest.json'));
  assert.equal(manifest.status,'restored');
  assert.equal(manifest.automaticReplay,false);
  assert.equal(manifest.expectedHash,manifest.observedHash);
  assert.equal(manifest.businessOutcome,'not-inferred');
  assert.match(jump(f,'one','restored',[],1).stderr,/OUTPUT_EXISTS/);
  await f.evaluate("setTimeout(()=>location.reload(),40)");
  await new Promise(r=>setTimeout(r,350));
  assert.match(jump(f,'one','stale',[],1).stderr,/PC_DOCUMENT_CHANGED/);
  const fresh=f.file('fresh.json');
  f.run(['host','bind',...f.target,'--target-id',f.record.target.targetId,'--url',f.start.url,'--out',fresh]);
  assert.match(jump({...f,isolated:['--target','chrome:'+fresh,'--test-environment','yes']},'one','fresh',[],1).stderr,/CAPSULE_DOCUMENT/);
  assert.equal(await f.evaluate("SugarCube.State.variables.readings",fresh),0);
});

test('unavailable engines, unsafe persistence, lossy states and unsupported preferences are diagnostic only',options,async t=>{
  const f=await browser(t,html);
  assert.match(freeze(f,'unsafe',['--prefs','token'],1).stderr,/CAPSULE_PREFERENCES/);
  assert.equal(fs.existsSync(f.file('unsafe.json')),false);
  freeze(f);
  for(const [reason,mutate,undo] of [
    ['saves-enabled',"SugarCube.Config.saves.maxAutoSaves=1","SugarCube.Config.saves.maxAutoSaves=0"],
    ['persistence',"localStorage.setItem('player-save','never-copy-value')","localStorage.removeItem('player-save')"],
    ['unsupported-state',"SugarCube.State.variables.bag=new Map([[1,'never-copy-value']])","delete SugarCube.State.variables.bag"],
    ['render-unavailable',"document.querySelector('.passage').dataset.passage='Wrong'","document.querySelector('.passage').dataset.passage='Station'"],
    ['engine-unavailable',"(()=>{window.keep=SugarCube;delete window.SugarCube;return 1})()","(()=>{window.SugarCube=window.keep;return 1})()"]
  ]){
    await f.evaluate(mutate);
    const result=freeze(f,reason,[],1);
    const capsule=json(f.file(reason+'.json'));
    assert.equal(capsule.status,'diagnostic');
    assert.equal(capsule.reason,reason);
    assert.doesNotMatch(JSON.stringify(capsule)+result.stdout+result.stderr,/never-copy-value/);
    assert.equal(capsule.snapshot,undefined);
    assert.match(jump(f,reason,'deny-'+reason,[],1).stderr,/CAPSULE_DIAGNOSTIC/);
    assert.match(jump(f,'one','deny2-'+reason,[],1).stderr,/CAPSULE_UNSAFE/);
    await f.evaluate(undo);
  }
  assert.deepEqual(await f.evaluate(readings),['Station',0,'0',null]);
});

test('a late exception or an incorrect rendered result is unknown, never retried or certified',options,async t=>{
  const f=await browser(t,html);
  await f.evaluate(`(()=>{const original=SugarCube.Engine.show;window.invocations=0;
    SugarCube.Engine.show=()=>{invocations++;original();document.querySelector('output').textContent='Wrong'};return true})()`);
  freeze(f);
  click(f,'#next','next');
  assert.match(jump(f,'one','wrong',[],1).stderr,/CAPSULE_UNKNOWN/);
  assert.equal(json(f.file('wrong','manifest.json')).status,'unknown');
  assert.equal(json(f.file('wrong','intent.json')).automaticReplay,false);
  assert.match(jump(f,'one','again',[],1).stderr,/CAPSULE_UNKNOWN/);
  assert.equal(await f.evaluate('invocations'),1);
});
test('watch automatically attempts a capsule on a single incident and jump needs no copied parameters',options,async t=>{
  const f=await browser(t,html);
  const watcher=background(['star','watch',...f.isolated,'--out',f.file('failure'),'--seconds','8']);
  await watcher.ready();
  f.run(['play','action',...f.isolated,'--file',example('signal.json'),'--out',f.file('signal')]);
  const result=await watcher.exit;
  assert.equal(result.code,2,result.errors);
  assert.deepEqual(JSON.parse(result.stdout.trim().split('\n').at(-1)).capsule,{status:'ready'});
  assert.equal(json(f.file('failure','manifest.json')).capsule.status,'ready');
  assert.equal(json(f.file('failure','incident.json')).trigger.kind,'console.error');
  assert.equal(json(f.file('failure','incident.json')).steps.at(-1).kind,'click');
  click(f,'#next','next');
  jump(f,'failure/capsule');
  assert.deepEqual(await f.evaluate(readings),['Station',0,'0',null]);
});
test('upstream SugarCube replays the original passage frame once, verifies live variables separately',
  {...options,skip:options.skip||(!process.env.GE_TEST_STORY_FORMAT&&'opt in with official SugarCube 2.37.3 format.js')},async t=>{
  const f=await browser(t,story());
  for(let i=0;i<30&&!await f.evaluate("Boolean(document.querySelector('.passage a'))");i++)
    await new Promise(r=>setTimeout(r,100));
  click(f,'.passage a','begin');
  freeze(f);
  const {snapshot}=json(f.file('one.json'));
  assert.equal(snapshot.passage,'Measure');
  assert.equal(snapshot.state.history[snapshot.state.index].variables.readings,0);
  assert.equal(snapshot.active.readings,1);
  click(f,'.passage a','continue');
  assert.equal(await f.evaluate('SugarCube.State.variables.readings'),2);
  jump(f);
  assert.deepEqual(await f.evaluate(`[SugarCube.State.passage,SugarCube.State.variables.readings,
    document.querySelector('.passage').innerText,localStorage.length,SugarCube.State.length]`),['Measure',1,'Readings: 1. Continue',0,2]);
});
function goal(f,extra=[]){
  const dir=f.file('goal'),store=f.file('sessions.sqlite');
  const request=f.write('goal-request.json',{name:'coast',mode:'gameplay',goal:{kind:'reach-passage',passage:'North'},
    budget:{maxActions:8,maxObservations:15,timeoutMs:180000}});
  const first=JSON.parse(f.run(['play','start',...f.isolated,'--store',store,'--file',request,'--out',dir,...extra]).stdout);
  assert.equal(first.phase,'waitingDecision');
  const linked=['--goal',dir,'--test-environment','yes'];
  const check=(code=0)=>JSON.parse(f.run(['play','status','--goal',dir],code).stdout);
  return {dir,store,first,linked,check};
}
test('a GER checkpoint uses the original link, invalidates old decisions and resumes from a fresh observation',options,async t=>{
  const f=await browser(t,html);
  const {dir,first,linked,check}=goal(f,['--freeze',f.file('one.json')]);
  assert.equal(first.capsule.status,'ready');
  assert.equal(json(f.file('one.json')).goal.sessionId,first.goalId);
  await f.evaluate('document.querySelector("#next").click()');
  assert.match(jump(f,'one','wrong-scope',[],1).stderr,/CAPSULE_GOAL/);
  assert.equal(check().decision.requestId,first.decision.requestId);
  const scoped={...f,isolated:linked};
  jump(scoped);
  const paused=check(1);
  assert.equal(paused.status,'paused');
  assert.equal(paused.decision,null);
  assert.equal(paused.actions,first.actions+1);
  assert.deepEqual(paused.budget,first.budget);
  assert.equal(paused.reason,'star-restored-observe-again');
  const text=f.run(['play','status','--goal',dir,'--format','text'],1).stdout;
  assert.match(text,/回场已核对.*play resume.*重新观察/);
  assert.doesNotMatch(text,/ge-neutral|localhost|127\.0\.0\.1/);
  assert.deepEqual(check(1),paused);
  assert.equal(paused.pending,false);
  assert.equal(await f.evaluate('SugarCube.State.passage'),'Station');
  const after=JSON.parse(f.run(['play','resume',...linked,'--freeze',f.file('second.json')]).stdout);
  assert.equal(after.phase,'waitingDecision');
  assert.notEqual(after.decision.requestId,first.decision.requestId);
  assert.equal(after.capsule.status,'ready');
  assert.ok(after.observations>first.observations);
  assert.match(jump(scoped,'one','stale-goal',[],1).stderr,/CAPSULE_GOAL/);
  assert.equal(check().decision.requestId,after.decision.requestId);
});
test('a late refusal before render is distinguished from an unknown jump and does not change the page',options,async t=>{
  const f=await browser(t,html);
  await f.evaluate('(()=>{SugarCube.Story.has=()=>false;return true})()');
  const {dir,first,linked,check}=goal(f,['--freeze',f.file('one.json')]);
  await f.evaluate('document.querySelector("#next").click()');
  assert.match(jump({...f,isolated:linked},'one','declined',[],1).stderr,/CAPSULE_UNSAFE/);
  assert.equal(json(f.file('declined','manifest.json')).status,'not-dispatched');
  assert.equal(await f.evaluate('SugarCube.State.passage'),'North');
  const paused=check(1);
  assert.equal(paused.reason,'star-not-dispatched-observe-again');
  assert.equal(paused.pendingEffects.count,0);
  assert.equal(paused.actions,first.actions+1);
  assert.match(f.run(['play','status','--goal',dir,'--format','text'],1).stdout,/未派发.*预留动作预算/);
  assert.deepEqual(check(1),paused);
});
test('an original-Store unknown from another session prevents jump and preserves the pending effect',options,async t=>{
  const f=await browser(t,html);
  const {store,linked,check}=goal(f);
  const scoped={...f,isolated:linked};
  freeze(scoped);
  const {randomUUID}=require('node:crypto'),{DatabaseSync}=require('node:sqlite');
  const db=new DatabaseSync(store);
  try{
    const row=db.prepare('SELECT k FROM targets').get();
    const item={id:randomUUID(),status:'dispatching',targetKey:row.k,sessionId:randomUUID(),action:{kind:'navigation'}};
    db.prepare('INSERT INTO effects VALUES(?,?,?,?,?)').run(item.id,row.k,item.sessionId,item.status,JSON.stringify(item));
  }finally{db.close()}
  const before=check();
  assert.equal(before.pendingEffects.count,1);
  assert.equal(before.pendingEffects.items[0].owner,'other-session');
  await f.evaluate('document.querySelector("#next").click()');
  assert.match(jump(scoped,'one','blocked',[],1).stderr,/CAPSULE_GOAL/);
  assert.equal(fs.existsSync(f.file('blocked')),false);
  assert.equal(await f.evaluate('SugarCube.State.passage'),'North');
  assert.deepEqual(check(),before);
});
test('lost document after render preserves dispatch uncertainty and does not run the caller twice',options,async t=>{
  const f=await browser(t,html);
  await f.evaluate(`(()=>{let show=SugarCube.Engine.show;window.calls=0;SugarCube.Engine.show=()=>{
    calls++;show();history.replaceState(null,'','#changed')
  };return true})()`);
  freeze(f);
  await f.evaluate('document.querySelector("#next").click()');
  assert.match(jump(f,'one','unknown',[],1).stderr,/CAPSULE_UNKNOWN/);
  assert.equal(json(f.file('unknown','manifest.json')).status,'unknown');
  const next=f.file('other.json');
  f.run(['host','bind',...f.target,'--url',f.start.url+'#changed','--target-id',f.record.target.targetId,'--out',next]);
  assert.equal(await f.evaluate('calls',next),1);
});
test('an interrupted linked restore stays paused, reports its stage and retains its original budget',options,async t=>{
  const f=await browser(t,html);
  await f.evaluate(`(()=>{const render=SugarCube.Engine.show;window.repeats=0;SugarCube.Engine.show=()=>{
    repeats++;render();throw Error("private_after_partial_render")
  };return true})()`);
  const {dir,first,linked,check}=goal(f,['--freeze',f.file('one.json')]);
  await f.evaluate('document.querySelector("#next").click()');
  const scoped={...f,isolated:linked};
  const result=jump(scoped,'one','unclear',[],1);
  assert.match(result.stderr,/CAPSULE_UNKNOWN/);
  assert.doesNotMatch(result.stderr,/private_after/);
  const manifest=json(f.file('unclear','manifest.json'));
  assert.equal(manifest.status,'unknown');
  assert.equal(manifest.stage,'dispatch');
  const paused=check(1);
  assert.equal(paused.reason,'star-jump-unknown-inspect');
  const text=f.run(['play','status','--goal',dir,'--format','text'],1).stdout;
  assert.match(text,/回场结果未知.*不要重放/);
  assert.doesNotMatch(text,/private_after|ge-neutral|localhost|127\.0\.0\.1/);
  assert.deepEqual(paused.budget,first.budget);
  assert.equal(paused.actions,first.actions+1);
  assert.match(f.run(['play','resume',...linked],1).stderr,/CAPSULE_UNKNOWN/);
  assert.match(jump(scoped,'one','retry',[],1).stderr,/CAPSULE_GOAL/);
  assert.equal(await f.evaluate('repeats'),1);
  assert.deepEqual(check(1),paused);
});
test('failed optional checkpoint preserves an already started Goal and the user can diagnose without a restart',options,async t=>{
  const f=await browser(t,html);
  await f.evaluate("localStorage.setItem('unreviewed','private_test')");
  const out=f.file('same'),request=f.write('request.json',{name:'coast',mode:'gameplay',goal:{kind:'reach-passage',passage:'North'},
    budget:{maxActions:5,maxObservations:5,timeoutMs:100000}});
  const first=JSON.parse(f.run(['play','start',...f.isolated,'--store',f.file('store.sqlite'),'--file',request,'--out',out,
    '--freeze',f.file('unsafe.json')],1).stdout);
  assert.equal(first.status,'active');
  assert.equal(first.capsule.status,'diagnostic');
  assert.equal(first.capsule.reason,'persistence');
  assert.equal(first.automaticReplay,false);
  assert.equal(JSON.parse(f.run(['play','status','--goal',out]).stdout).goalId,first.goalId);
});
test('an original engine plus transient changes to the display, storage and generation are not interchangeable',options,async t=>{
  const f=await browser(t,html);
  freeze(f);
  await f.evaluate("document.querySelector('#next').click()");
  await f.evaluate("(()=>{window.originalEngine=SugarCube.Engine;SugarCube.Engine={...originalEngine};return true})()");
  assert.match(jump(f,'one','replaced',[],1).stderr,/CAPSULE_DOCUMENT/);
  await f.evaluate("(()=>{SugarCube.Engine=originalEngine;return true})()");
  await f.evaluate("(()=>{history.pushState(null,'','#other');history.replaceState(null,'','/index.html');return true})()").catch(()=>{});
  assert.match(jump(f,'one','aba',[],1).stderr,/CAPSULE_DOCUMENT|PC_DOCUMENT_CHANGED/);
  assert.equal(await f.evaluate('SugarCube.State.passage'),'North');
});
test('an existing GER receipt remains private, blocks standalone rewind and is never initialized or removed by star',options,async t=>{
  const f=await browser(t,html);
  freeze(f);
  assert.equal(await f.evaluate("Object.hasOwn(window,'__paisleyParkGameplayReceiptsV1')"),false);
  await f.evaluate(`(()=>{
    const records=Object.create(null);
    records.original={status:'started',requestDigest:'private-original'};
    Object.defineProperty(window,'__paisleyParkGameplayReceiptsV1',{value:Object.freeze({version:1,nonce:'test',records})});
    document.querySelector('#next').click();
    return true
  })()`);
  const rejected=jump(f,'one','denied',[],1);
  assert.match(rejected.stderr,/CAPSULE_GOAL/);
  assert.doesNotMatch(rejected.stderr,/private-original/);
  const result=freeze(f,'blocked',[],1);
  assert.equal(JSON.parse(result.stdout).reason,'goal-required');
  assert.equal(fs.existsSync(f.file('denied')),false);
  assert.deepEqual(await f.evaluate("[SugarCube.State.passage,window.__paisleyParkGameplayReceiptsV1.records.original]"),
    ['North',{status:'started',requestDigest:'private-original'}]);
});
