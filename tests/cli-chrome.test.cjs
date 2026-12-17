'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {browser,options,json}=require('./owned-chrome.cjs');
test('real CLI binds one document, compares observations, acts and refuses same-tab drift',options,async t=>{
  const {file,write,run,start,record,target,isolated,evaluate}=await browser(t,`<!doctype html>
    <meta name=viewport content="width=device-width,initial-scale=1">
    <title>Neutral counter</title><button id="one" onclick="this.dataset.count=String(++window.n)">Add one</button>
    <script>window.n=0</script>`);
  const probe=write('probe.js','({n:window.n})');
  const action=write('action.json',{type:'web-click',selector:'#one'});
  const getPages=()=>JSON.parse(run(['host','pages',...target]).stdout);
  assert.equal(getPages().find(p=>p.targetId===record.target.targetId).url,start.url);
  run(['snapshot',...target,'--only','dom,css,storage,env','--out',file('lite')]);
  const lite=json(file('lite','manifest.json'));
  assert.deepEqual(lite.completed.sort(),['css-contract','dom-contract','environment','storage']);
  assert.equal(fs.existsSync(file('lite','screenshot.png')),false);
  run(['snapshot','--only','dom,css','--endpoint',record.target.endpoint,'--target-id',record.target.targetId,'--out',file('cdp')]);
  run(['evidence',...target,'--include','dom,css,storage,env','--window-ms','5','--out',file('standard')]);
  assert.ok(json(file('standard','manifest.json')).completed.includes('screenshot'));
  for(const name of ['css-contract','dom-contract']){
    run(['diff',file('lite',name+'.json'),file('cdp',name+'.json'),'--out',file('diff-'+name)]);
    assert.deepEqual(json(file('diff-'+name,'diff.json')).data.changes,[]);
  }
  run(['diff',file('lite','css-contract.json'),file('cdp','css-contract.json'),'--sample-paths','yes','--out',file('wrong-type')],1);
  assert.equal(fs.existsSync(file('wrong-type')),false);
  run(['audit',...target,'--mode','hitboxes','--scope','body','--out',file('boxes.json')]);
  run(['audit','--mode','overlay','--input',file('boxes.json'),'--out',file('boxes.svg')]);
  run(['audit',...target,'--mode','leak','--out',file('counters.json')]);
  const plan=write('plan.json',{schemaVersion:1,baseline:'none',scope:'body',profiles:[{name:'narrow',width:375,height:700,deviceScaleFactor:1,mobile:false}]});
  run(['audit',...isolated,'--mode','viewport','--file',plan,'--exclusive-metrics','yes','--out',file('view')]);
  assert.equal(json(file('view','manifest.json')).observedViewportRestored,true);
  run(['play','action',...isolated,'--file',action,'--probe',probe,'--out',file('click')]);
  assert.deepEqual(json(file('click','state-before.json')),{n:0});
  assert.deepEqual(json(file('click','state-after.json')),{n:1});
  assert.equal(json(file('click','manifest.json')).businessOutcome,'not-inferred');
  const fresh=file('fresh.json');
  await evaluate('setTimeout(()=>location.hash="next",100)');
  for(let i=0;i<15&&!getPages().some(p=>p.url===start.url+'#next');i++)await new Promise(r=>setTimeout(r,50));
  const old=run(['play','action',...isolated,'--file',action,'--out',file('stale')],1);
  assert.match(old.stderr,/PC_DOCUMENT_CHANGED/);
  assert.equal(json(file('stale','manifest.json')).status,'not-dispatched');
  run(['host','bind',...target,'--target-id',record.target.targetId,'--url',start.url+'#next','--out',fresh]);
  run(['snapshot','--only','page','--target','chrome:'+fresh,'--out',file('current'),'--probe',probe]);
  assert.deepEqual(json(file('current','state-after.json')),{n:1});
});

test('Chrome evidence reports console counts while keeping the body and replay attribution private',options,async t=>{
  const f=await browser(t,'<!doctype html><title>Neutral</title><script>console.error("PRIVATE_TEST_EVENT")</script>');
  const r=f.run(['evidence',...f.target,'--window-ms','30','--out',f.file('report')]);
  const data=json(f.file('report','console.json')).data;
  assert.equal(data.events.filter(e=>e.level==='error').length,1);
  assert.equal(data.liveVersusReplay,'unknown');
  assert.doesNotMatch(r.stdout+JSON.stringify(data),/PRIVATE_TEST_EVENT/);
  assert.match(r.stdout,/Console received: errors=1 exceptions=0 omitted=0 truncated=false/);
  assert.match(r.stdout,/cached Runtime events/);
  assert.deepEqual(data.received,{consoleErrors:1,exceptions:0});
});
