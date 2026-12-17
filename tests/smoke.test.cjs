'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const path=require('node:path'),os=require('node:os'),fs=require('node:fs');
const {run,json,example}=require('./owned-chrome.cjs');
const cmd=['play','smoke'];
const setup=t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'ge-smoke-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const file=path.join(dir,'file.json'),out=path.join(dir,'report');
  return {dir,file,out,check:(cases,flags=['--plan'])=>{
    fs.writeFileSync(file,JSON.stringify({cases}));
    const r=run([...cmd,'--file',file,'--out',out,...flags],1);
    assert.equal(fs.existsSync(out),false);assert.doesNotMatch(r.stderr,/PRIVATE/);return r.stderr;
  }};
};
const base={name:'trigger',stage:{passage:'Gate'},action:{type:'web-click',selector:'#PRIVATE'},paths:['$a'],expect:{$a:1}};
test('offline smoke plan opens no page, expands a reviewed stage and emits only a summary',t=>{
  const {out}=setup(t);
  assert.match(run([...cmd,'--help']).stdout,/play smoke/);
  const args=[...cmd,'--plan','--file',example('smoke.json'),'--out',out];
  const first=run(args);
  assert.equal(JSON.parse(first.stdout).status,'planned');
  const p=json(path.join(out,'manifest.json'));
  assert.equal(p.cases.length,2);assert.equal(p.requiresMetrics,true);
  assert.equal(p.cases[0].entry,'stage');assert.equal(p.cases[1].sheet,true);
  assert.equal(p.automaticReplay,false);assert.match(p.sha256,/^[a-f0-9]{64}$/);
  assert.doesNotMatch(JSON.stringify(p),/North|#next|station\.json|41,"passage"/);
  assert.match(run(args,1).stderr,/OUTPUT_EXISTS/);
});
test('smoke validates the entire set, filters, waits, paths and Web-only authority before beginning',t=>{
  const {check}=setup(t);
  for(const item of [
    {action:{type:'tap',x:1,y:1}}, {action:{type:'web-focus',selector:'#x'}},{stage:{passage:'Gate',eval:'PRIVATE'}},
    {ignore:['$a']},{paths:['$nope']},{paths:['$a','$a.b']},{expect:{$a:null}},{expect:{}},{paths:'$a'},
    {waitFor:{selector:'#x',condition:'later',timeoutMs:2}},{waitFor:{milliseconds:500}},
    {capsule:'yes.json'},{stage:'../PRIVATE'},{stage:'C:\\PRIVATE.json'},{name:'trigger'}, {sheet:1}, {extra:1}
  ])assert.match(check([base,{...base,name:'two',...item}]),/SMOKE_(?:PLAN|FILE)/);
  assert.match(check([]),/SMOKE_PLAN/);
  assert.match(check([base,{...base,name:'two',waitFor:{milliseconds:500}}]),/case=2 field=waitFor/);
  assert.match(check([base,{...base,name:'two',action:{type:'home'}}]),/case=2 field=action/);
  assert.match(check([base],[]),/TEST_ONLY/);
  assert.match(check([base],['--test-environment','yes','--target','android:TEST/com.example.app']),/INVALID_TARGET/);
  assert.match(check([{...base,sheet:true}],['--test-environment','yes','--target','chrome:PRIVATE']),/SMOKE_METRICS/);
  assert.match(check([base],['--exclusive-metrics','yes','--test-environment','yes','--target','chrome:PRIVATE']),/SMOKE_METRICS/);
});
