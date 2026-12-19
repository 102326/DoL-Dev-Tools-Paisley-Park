'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm');
const {run}=require('./owned-chrome.cjs');
const documentHash='a'.repeat(64);
const state=()=>require('../scripts/lib/state-diff.cjs');
function scene(code) {
  const ctx=vm.createContext({performance,TextEncoder});
  const evalHere=expr=>vm.runInContext(expr,ctx,{timeout:1500});
  evalHere('var v={}; var window={SugarCube:{Story:{id:"harbor"},State:{passage:"Pier",variables:v}}};'+code);
  return {evalHere,take:(options={})=>state().capture({evaluate:async x=>JSON.parse(JSON.stringify(evalHere(x)))},documentHash,state().selection(options))};
}
test('deep paths compare net values, added, removed, equal clones, multiple aliases and selected exclusions',async()=>{
  const s=scene('v.money=1000;v.item={parts:[{level:2}],active:true};v.mirror=v.item;v.clock=5;v.clockwise=1;');
  const a=await s.take();
  s.evalHere('v.money=990;v.item.parts[0].level++;delete v.item.active;v.item.code="BLUE";v.clock++;v.clockwise++;v.mirror=JSON.parse(JSON.stringify(v.mirror))');
  const b=await s.take();
  const all=state().compare(a,b);
  assert.equal(all.complete,true);
  assert.equal(all.changed,9);
  assert.equal(all.changes.some(x=>x.path==='$clock'),true);
  const filtered=state().compare(a,b,['$clock','$mirror']);
  assert.deepEqual(filtered.changes.map(x=>x.path).sort(),['$clockwise','$item.active','$item.code','$item.parts[0].level','$money']);
  assert.equal(filtered.ignoredChanges,4);
  assert.equal(filtered.changes.find(x=>x.path==='$item.active').kind,'removed');
  assert.equal(filtered.changes.find(x=>x.path==='$item.code').kind,'added');
  assert.deepEqual(filtered.changes.find(x=>x.path==='$money'),{path:'$money',kind:'changed',before:1000,after:990});
  assert.ok(!JSON.stringify([a,b,all]).includes('BLUE'));
  const pick={paths:'$item.code','show-strings':'yes'};
  const before=await s.take(pick);s.evalHere('v.item.code="GREEN"');
  assert.equal(state().compare(before,await s.take(pick)).changes[0].before,'BLUE');
});
test('WeakSet is scoped to the recursion stack; cycles, accessors and non-plain objects cannot certify a clean state',async()=>{
  const s=scene('v.same={n:3};v.alias=v.same;v.loop={};v.loop.again=v.loop;v.timer=3;v.date=new Date();v.secretToken="no_leak";var calls=0;Object.defineProperty(v,"getme",{enumerable:true,get(){calls++;throw Error("no_leak")}})');
  const a=await s.take();
  assert.equal(s.evalHere('calls'),0);
  assert.equal(a.complete,false);
  assert.doesNotMatch(JSON.stringify(a),/no_leak|secretToken/);
  assert.ok(a.gaps.some(g=>g.reason==='cycle'&&g.path==='$loop.again'));
  assert.ok(a.gaps.some(g=>g.reason==='accessor'));
  assert.ok(a.gaps.some(g=>g.reason==='unsupported'));
  assert.equal(state().compare(a,a).complete,false);
  const b=await s.take({paths:'$same,$alias,$timer',ignore:'$timer'});
  assert.equal(b.complete,true);
  s.evalHere('v.same.n++;v.timer++');
  const result=state().compare(b,await s.take({paths:'$same,$alias,$timer',ignore:'$timer'}));
  assert.deepEqual(result.changes.map(x=>x.path).sort(),['$alias.n','$same.n']);
  assert.ok(b.ignored>0);
  assert.throws(()=>state().compare(a,b),{code:'STATE_MISMATCH'});
});
test('explicit custom item paths read only own data and never invoke accessors', async () => {
  const s = scene(`
    let calls = 0;
    class Item {
      name = 'dress';
      get inherited() { calls++; return 99; }
    }
    v.worn = { upper: new Item() };
    Object.defineProperty(v.worn.upper, 'unsafe', { enumerable:true, get() { calls++; } });
  `);
  const pick = { paths: '$worn.upper.name' };
  const before = await s.take(pick);
  assert.equal(before.complete, true);
  assert.ok(!JSON.stringify(before).includes('dress'));
  s.evalHere('v.worn.upper.name = "shirt"');
  assert.equal(state().compare(before, await s.take(pick)).changed, 1);
  assert.equal((await s.take({paths:'$worn.upper'})).complete, false);
  assert.equal((await s.take({paths:'$worn.upper.unsafe'})).complete, false);
  assert.equal((await s.take({paths:'$worn.upper.inherited'})).complete, false);
  assert.equal(s.evalHere('calls'), 0);
});
test('different documents, malformed or incomplete observations cannot claim absence',async()=>{
  const s=scene('v.x=4;v.part={n:2}');
  const a=await s.take();
  for(const fake of [{...a,documentHash:'b'.repeat(64)},{...a,rows:[]},{...a,complete:false},{...a,rows:[[1,2]]}]){
    assert.throws(()=>state().compare(a,fake),{code:'STATE_MISMATCH'});
  }
  s.evalHere('Object.defineProperty(v,"part",{get(){throw Error("bad access")}})');
  const diff=state().compare(a,await s.take());
  assert.equal(diff.complete,false);
  assert.equal(diff.changes.length,0);
  const limited=await scene('v.tree=Array.from({length:50000},(_,i)=>i)').take();
  assert.equal(limited.complete,false);assert.ok(limited.gaps.some(g=>g.reason==='limit'));
});
test('new state flags reject malformed paths, flag conflicts and unbound reads without disclosing values',()=>{
  for(const field of ['$money,','$x..bad','$x.__proto__','$x[01]','$x[2].constructor','$x()',' $private_text','$x,$x']){
    assert.throws(()=>state().selection({ignore:field}),{code:'STATE_PATH'});
  }
  for(const args of [
    ['snapshot','--only','state','--endpoint','http://127.0.0.1:1','--target-id','PRIVATE'],
    ['snapshot','--only','dom','--ignore','$x','--target','chrome:PRIVATE'],
    ['snapshot','--only','state','--target','chrome:PRIVATE','--paths','$x','--ignore','$x'],
    ['play','action','--target','chrome:PRIVATE','--ignore','$x','--file','PRIVATE','--test-environment','yes']
  ]){
    const r=run([...args,'--out','PRIVATE_new_unreachable'],1);
    assert.match(r.stderr,/STATE_PATH|INVALID_TARGET|INVALID_CLI_ARGUMENTS/);
    assert.doesNotMatch(r.stderr,/PRIVATE/);
  }
});
test('exceeding the depth budget reports a coverage gap without constructing an invalid 25th path',async()=>{
  const s=scene('let at=v;for(let i=0;i<24;i++)at=at.child={};at.deep=1;Object.defineProperty(at,"accessor",{enumerable:true,get(){throw Error("PRIVATE")}})');
  const a=await s.take();
  assert.equal(a.complete,false);assert.ok(a.gaps.some(item=>item.reason==='limit'));
  assert.equal(state().compare(a,a).complete,false);
  assert.ok(a.gaps.every(g=>g.path===null||state().validPath(g.path)));
});

test('summary counts every change across the detail cap, distinguishes non-finite and undefined, omits paths',async()=>{
  const s=scene('v.bins=Array.from({length:1200},()=>0);v.flag=true;v.amount=3;v.timer=1;v.unchanged=NaN');
  const left=await s.take();
  s.evalHere('v.bins.fill(1); v.bins[1199]=NaN; delete v.flag; v.amount=undefined; v.reward=Infinity; v.timer++');
  const delta=state().compare(left,await s.take(),'$timer');
  const brief=state().summary(delta);
  assert.equal(delta.changes.length,1024);assert.equal(brief.changed,1203);
  assert.equal(brief.complete,false);assert.equal(brief.truncated,true);
  assert.deepEqual(brief.kinds,{added:1,removed:1,updated:1201});
  assert.equal(brief.nonFinite,2);assert.equal(brief.becameUndefined,1);
  assert.equal(brief.ignoredChanges,1);
  assert.doesNotMatch(JSON.stringify(brief),/bins|reward|amount|timer|unchanged/);
});
