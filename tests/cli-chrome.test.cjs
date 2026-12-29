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
  const quick=run(['snapshot',...target,'--only','dom,css,storage,env','--scope','#one']);
  const view=JSON.parse(quick.stdout);
  assert.equal(view.saved,false);assert.equal(view.binding,'bound');assert.equal(view.dom.nodes,1);
  assert.ok(view.css.width>0);assert.ok(view.env.width>0);assert.equal(view.storage.localKeys,0);
  assert.doesNotMatch(quick.stdout,/Neutral counter|Add one|#one/);
  const observed=JSON.parse(run(['play','observe',...target]).stdout);
  assert.equal(observed.saved,false);assert.equal(observed.originalStateReadable,false);
  assert.equal(observed.domAgrees,false);
  assert.equal(observed.controls.scope,'document');
  assert.equal(observed.controls.visible,1);
  assert.match(run(['play','observe',...target,'--gameplay','yes'],1).stderr,/--out/);
  const recorded=JSON.parse(run(['play','observe',...target,'--out',file('scene')]).stdout);
  assert.equal(recorded.saved,true);assert.equal(recorded.originalStateReadable,observed.originalStateReadable);
  assert.equal(json(file('scene','semantic.json')).status,'observed');
  const details=run(['play','observe',...target,'--gameplay','yes','--out',file('choices')]);
  const summary=JSON.parse(details.stdout);
  assert.equal(summary.choices,json(file('choices','semantic.json')).gameplay.choices.length);
  assert.equal(summary.choicesTruncated,false);assert.doesNotMatch(details.stdout,/Neutral counter|Add one|#one/);
  const counters=JSON.parse(run(['audit',...target,'--mode','leak']).stdout);
  assert.equal(counters.saved,false);assert.ok(counters.nodes>0);assert.ok(counters.heapBytes>0);
  assert.match(run(['audit',...target,'--mode','leak','--detached','yes'],1).stderr,/--out/);
  const listing=run(['host','inspect','--endpoint',record.target.endpoint]);
  assert.ok(JSON.parse(listing.stdout).pages.some(p=>p.id===record.target.targetId));
  assert.doesNotMatch(listing.stdout,/Neutral counter|index.html/);
  for(const only of ['page','state'])run(['snapshot',...target,'--only',only],1);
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

test('an alert during a click adds a private timeout hint without dismissing or replaying', options, async t => {
  const f = await browser(t, `<!doctype html><button id="one"
    onclick="alert('PRIVATE_DIALOG_TEXT')">Open</button>`);
  const action = f.write('click.json', { type: 'web-click', selector: '#one' });
  const failed = f.run(['play', 'action', ...f.isolated, '--file', action, '--out', f.file('attempt')], 1);
  const record = json(f.file('attempt', 'manifest.json'));
  assert.equal(record.automaticReplay, false);
  assert.notEqual(record.status, 'not-dispatched');
  assert.equal(record.failure.code, 'ETIMEDOUT');
  assert.equal(record.failure.reason, 'page-dialog-opened');
  assert.match(failed.stderr, /ETIMEDOUT.*page-dialog-opened.*close event/);
  assert.doesNotMatch(failed.stderr + JSON.stringify(record), /PRIVATE_DIALOG_TEXT/);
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

test('delayed action sample keeps the initial evidence and counts late errors only once', options, async t => {
  const f = await browser(t, `<!doctype html><button id="one">Go</button><script>
    window.n=0;
    document.querySelector('button').onclick=()=>{
      window.n++;
      console.error('PRIVATE_FIRST');
      setTimeout(()=>{console.error('PRIVATE_LATE');document.querySelector('button').remove()},350);
    }
  </script>`);
  const file = f.write('click.json',{type:'web-click',selector:'#one'});
  const args=['play','action',...f.isolated,'--file',file,'--observe-ms'];
  for(const bad of ['0','5001','1.5','-1']){
    f.run([...args,bad,'--out',f.file('invalid')],1);
    assert.equal(fs.existsSync(f.file('invalid')),false);
  }
  const run=f.run([...args,'650','--out',f.file('attempt')]);
  const report=JSON.parse(run.stdout);
  assert.equal(report.status,'dispatch-acknowledged');
  assert.equal(report.businessOutcome,'not-inferred');
  assert.equal(report.observation.status,'observed');
  assert.equal(report.observation.initial.consoleErrors,1);
  assert.deepEqual(report.observation.initial.control,{match:'same',previousDetached:false,focusWithin:true});
  assert.deepEqual(report.diff.control,{match:'missing',previousDetached:true,focusWithin:null});
  assert.equal(report.observation.laterConsoleErrors,1);
  assert.equal(report.diff.consoleErrors,2);
  assert.equal(json(f.file('attempt','manifest.json')).toolVersion,f.run(['--version']).stdout.trim());
  assert.equal(json(f.file('attempt','initial.json')).consoleErrors,1);
  assert.equal(json(f.file('attempt','diff.json')).consoleErrors,2);
  assert.equal(await f.evaluate('window.n'),1);
  assert.doesNotMatch(run.stdout,/PRIVATE_/);
});

test('late alert interrupts observation without hiding the dispatch or answering the dialog',options, async t=>{
  const f=await browser(t,`<!doctype html><button id="one"
    onclick="setTimeout(()=>alert('PRIVATE_LATE_ALERT'),350)">Go</button>`);
  const file=f.write('click.json',{type:'web-click',selector:'#one'});
  const failed=f.run(['play','action',...f.isolated,'--file',file,'--out',f.file('attempt'),'--observe-ms','650','--format','text'],1);
  const report=json(f.file('attempt','manifest.json'));
  assert.equal(report.status,'dispatch-acknowledged');
  assert.equal(report.observation.status,'interrupted');
  assert.equal(report.observation.initial.file,'initial.json');
  assert.equal(report.failure.code,'PC_DIALOG_PENDING');
  assert.equal(report.automaticReplay,false);
  assert.equal(report.businessOutcome,'not-inferred');
  assert.match(failed.stderr,/PC_DIALOG_PENDING/);
  assert.match(failed.stderr,/已收到输入回执，业务结果待核对/);
  assert.match(failed.stderr,/复查不完整。已保留 initial.json/);
  assert.match(failed.stderr,/勿重复操作/);
  assert.doesNotMatch(failed.stderr+JSON.stringify(report),/PRIVATE_LATE_ALERT/);
});

test('a delayed sample refuses a changed document and does not replay the original click',options,async t=>{
  const f=await browser(t,`<!doctype html><button id="one"
    onclick="window.n++;setTimeout(()=>location.hash='next',350)">Go</button><script>window.n=0</script>`);
  const file=f.write('click.json',{type:'web-click',selector:'#one'});
  const args=['play','action',...f.isolated,'--file',file,'--observe-ms','650'];
  f.run([...args,'--out',f.file('plan'),'--plan'],1);
  assert.equal(fs.existsSync(f.file('plan')),false);
  const failed=f.run([...args,'--out',f.file('attempt')],1);
  const report=json(f.file('attempt','manifest.json'));
  assert.match(failed.stderr,/PC_DOCUMENT_CHANGED/);
  assert.equal(report.status,'dispatch-acknowledged');
  assert.equal(report.observation.status,'interrupted');
  assert.equal(report.observation.initial.file,'initial.json');
  assert.equal(report.failure.code,'PC_DOCUMENT_CHANGED');
  assert.equal(report.automaticReplay,false);
  assert.equal(fs.existsSync(f.file('attempt','diff.json')),false);
});
