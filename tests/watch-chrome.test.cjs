'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {browser,options,background,json,example,ChromeHost}=require('./owned-chrome.cjs');
const html=`<!doctype html><title>Neutral watch</title><input id="private_input" type="password">
<button id="one" onclick="window.count++">Read</button><div>Landmark</div>
<script>window.count=0;console.error('private_cached');</script>`;
async function watch(t,f,name,seconds=12,target=f.isolated){
  const monitor=background(['star','watch',...target,'--out',f.file(name),'--seconds',String(seconds)]);
  t.after(async()=>{if(monitor.child.exitCode===null&&!monitor.child.signalCode)monitor.child.kill();await monitor.exit});
  const status=await monitor.ready();
  assert.equal(status.status,'watching');
  assert.equal(fs.existsSync(f.file(name)),false);
  return monitor;
}
async function verify(f,name,monitor,kind){
  const result=await monitor.exit;
  assert.equal(result.code,2,JSON.stringify(result));
  assert.doesNotMatch(result.errors+result.stdout,/private_/);
  const incident=json(f.file(name,'incident.json'));
  const manifest=json(f.file(name,'manifest.json'));
  assert.equal(manifest.status,'captured');
  const summary=JSON.parse(result.stdout.trim().split('\n').at(-1));
  assert.equal(summary.status,'captured');
  assert.equal(summary.automaticReplay,false);
  assert(!('capsule' in summary||'capsule' in manifest));
  assert.equal(fs.existsSync(f.file(name,'capsule.json')),false);
  assert.equal(incident.trigger.kind,kind);
  assert.ok(fs.statSync(f.file(name,'screenshot.png')).size>1000);
  assert.doesNotMatch(JSON.stringify([incident,manifest]),/private_/);
  return incident;
}
test('watch ignores initial console, same-origin child errors and short blanks, stops quietly with no output',options,async t=>{
  const f=await browser(t,html);
  const monitor=await watch(t,f,'clean',2,f.target);
  await f.evaluate(`(()=>{const child=document.createElement("iframe");document.body.append(child);
    child.contentWindow.console.error('private_frame');document.body.hidden=true;
    setTimeout(()=>{document.body.hidden=false},180);return true})()`);
  const result=await monitor.exit;
  assert.equal(result.code,0,result.errors);
  assert.match(result.stdout,/"status":"quiet"/);
  assert.equal(fs.existsSync(f.file('clean')),false);
});
test('watch captures the last 15 gestures including a separate CLI action and no typed or console payloads',options,async t=>{
  const f=await browser(t,html);
  const monitor=await watch(t,f,'caught');
  await f.evaluate(`(()=>{for(let i=0;i<25;i++){document.querySelector('button').click();console.log("private_console",i)}
    const field=document.querySelector('input');field.value='private_value';
    field.dispatchEvent(new InputEvent('input',{data:'private_input'}));return true})()`);
  f.run(['play','action',...f.isolated,'--file',f.write('click.json',{type:'web-click',selector:'#one'}),'--out',f.file('action')]);
  assert.equal(await f.evaluate('count'),26);
  await f.evaluate(`(()=>{console.error('private_broken');console.error('private_again');return true})()`);
  const incident=await verify(f,'caught',monitor,'console.error');
  assert.equal(incident.steps.length,15);
  assert.equal(incident.steps.at(-1).kind,'click');
  assert.equal(incident.steps.at(-2).kind,'input');
  assert.equal(incident.console.length,15);
  assert.ok(incident.trigger.stack.length);
});
test('watch records exceptions, promises and sustained layout symptoms separately',options,async t=>{
  const f=await browser(t,html);
  for(const [kind,action] of [
    ['error',"setTimeout(()=>{throw Error('private_unhandled')},10)"],
    ['unhandledrejection',"setTimeout(()=>Promise.reject(Error('private_promise')),10)"],
    ['overflow',"document.body.style.width='300vw'"],
    ['blank',"document.body.innerHTML='<div hidden>private_hidden</div>'"]
  ]){
    const monitor=await watch(t,f,kind);
    await f.evaluate(action);
    const incident=await verify(f,kind,monitor,kind);
    if(kind==='overflow')await f.evaluate("document.body.style.width=''");
    if(['error','unhandledrejection'].includes(kind))assert.ok(incident.trigger.stack.length);
  }
});
test('watch retains a main-frame dialog after the action exits without reading the prompt or replying',options,async t=>{
  const f=await browser(t,`<!doctype html><button id="one" onclick="setTimeout(()=>
    prompt('private_message','private_default'),1150)">Open</button>`);
  const observer=await new ChromeHost(f.record.target).open();
  try{
    const monitor=await watch(t,f,'late',6);
    const file=f.write('act.json',{type:'web-click',selector:'#one'});
    const run=f.run(['play','action',...f.isolated,'--file',file,'--out',f.file('step')]);
    assert.equal(JSON.parse(run.stdout).status,'dispatch-acknowledged');
    assert.equal(observer.dialogPending,false);
    const result=await monitor.exit;
    assert.equal(result.code,1);
    const m=json(f.file('late','manifest.json')),i=json(f.file('late','incident.json'));
    assert.doesNotMatch(JSON.stringify([m,i,result]),/private_|#one/);
    assert.equal(m.status,'partial');
    assert.equal(m.documentHash,json(f.file('step','diff.json')).documentHash);
    assert.equal(m.screenshot,null);
    assert.equal(m.screenshotReason,'WATCH_DIALOG_OPENED');
    assert.equal(m.automaticReplay,false);
    assert.equal(i.trigger.kind,'page-dialog-opened');
    assert.equal(i.trigger.clock,'node');
    assert.equal(i.trigger.dialogType,'prompt');
    assert.equal(i.after,null);
    assert.equal(i.classification,'symptom');
    assert.match(result.errors,/WATCH_DIALOG_OPENED/);
    assert.equal(observer.dialogPending,true);
  }finally{observer.close()}
});

test('a prompt during an outstanding poll preserves the earlier exception and prior observation',options,async t=>{
  // Raise both signals from the next requested sample, while CDP is awaiting the reply.
  const f=await browser(t,`<!doctype html><div>Visible</div><script>
    const tree=document.createTreeWalker.bind(document);
    let reads=0;
    document.createTreeWalker=(...args)=>{
      if(++reads===2){console.error('private_first');alert('private_second')}
      return tree(...args);
    };
  </script>`);
  const monitor=await watch(t,f,'inflight',6);
  const result=await monitor.exit;
  assert.equal(result.code,1);
  assert.match(result.errors,/WATCH_DIALOG_OPENED/);
  const m=json(f.file('inflight','manifest.json')),i=json(f.file('inflight','incident.json'));
  assert.equal(m.screenshot,null);
  assert.equal(i.trigger.kind,'console.error');
  assert.equal(i.dialog.kind,'page-dialog-opened');
  assert.equal(i.dialog.dialogType,'alert');
  assert.ok(i.before);
  assert.equal(i.after,null);
  assert.doesNotMatch(JSON.stringify([result,m,i]),/private_/);
});

test('watch cannot adopt a different same-tab location',options,async t=>{
  const f=await browser(t,html);
  const monitor=await watch(t,f,'stale');
  await f.evaluate("setTimeout(()=>{location.hash='another';console.error('private_after')},50)");
  const result=await monitor.exit;
  assert.equal(result.code,1);
  assert.match(result.errors,/PC_DOCUMENT_CHANGED/);
  const m=json(f.file('stale','manifest.json'));
  assert.equal(m.status,'partial');assert.equal(m.screenshot,null);
  assert.equal(m.screenshotReason,'PC_DOCUMENT_CHANGED');
  const i=json(f.file('stale','incident.json'));
  assert.equal(i.before.navigation,'navigate');assert.equal(i.after,null);
  assert.equal(i.trigger.kind,'binding-lost');assert.equal(i.trigger.clock,'node');
  assert.doesNotMatch(JSON.stringify([m,i]),/private_|another/);
  assert.equal(fs.existsSync(f.file('stale','screenshot.png')),false);
});

test('watch borrows an idle, bound Goal without changing its decision or budget',options,async t=>{
  const f=await browser(t,fs.readFileSync(example('panel.html'),'utf8'));
  const dir=f.file('goal'),store=f.file('sessions.sqlite');
  const request=f.write('goal-request.json',{name:'coast',mode:'gameplay',goal:{kind:'reach-passage',passage:'North'},
    budget:{maxActions:8,maxObservations:15,timeoutMs:180000}});
  const first=JSON.parse(f.run(['play','start',...f.isolated,'--store',store,'--file',request,'--out',dir]).stdout);
  assert.equal(first.phase,'waitingDecision');
  assert.match(f.run(['star','watch',...f.isolated,'--goal',dir,'--out',f.file('mixed')],1).stderr,/WATCH_GOAL/);
  assert.equal(fs.existsSync(f.file('mixed')),false);
  const monitor=await watch(t,f,'linked',12,['--goal',dir,'--test-environment','yes']);
  await f.evaluate("(()=>{console.error('private_incident');return true})()");
  await verify(f,'linked',monitor,'console.error');
  const last=JSON.parse(f.run(['play','status','--goal',dir]).stdout);
  for(const key of ['decision','phase','actions','observations','revision','budget'])assert.deepEqual(last[key],first[key],key);
});

test('watch gives the original and observed focus, passage and center hit without labels or text',options,async t=>{
  const f=await browser(t,html+'<div id="passages"><div class="passage" data-passage="private_start"></div></div>');
  await f.evaluate('document.querySelector("button").focus()');
  const monitor=await watch(t,f,'change');
  await f.evaluate(`(()=>{
    const blocker=document.createElement('aside');
    blocker.style.cssText='position:fixed;inset:0;background:#fffb';document.body.append(blocker);
    const btn=document.querySelector('button');
    btn.addEventListener('click',()=>{
      document.querySelector('.passage').dataset.passage='private_end';
      btn.remove();console.error('private_fault');
    });btn.click();return true;
  })()`);
  const i=await verify(f,'change',monitor,'console.error');
  assert.equal(i.before.focus.tag,'button');assert.equal(i.after.focus.tag,'body');
  assert.notEqual(i.before.passage,i.after.passage);
  const step=i.steps.find(s=>s.kind==='click');
  assert.equal(step.center,'other');assert.equal(step.trusted,false);
  assert.equal(step.focus,i.before.focus.id);
  assert.equal(step.passage,i.before.passage);
  assert.deepEqual(i.clues,{focusChanged:true,passageChanged:true,centerMisses:1});
});
test('watch keeps an ordinary animation quiet but reports sustained multi-target style bursts',options,async t=>{
  const f=await browser(t,html);
  const quiet=await watch(t,f,'normal',2);
  await f.evaluate(`(()=>{
    const btn=document.querySelector('button');
    btn.animate([{transform:'translateX(2px)'},{transform:'translateX(8px)'}],{duration:180,iterations:7});
    let n=0;const timer=setInterval(()=>{btn.style.opacity=String(.6+(n++%4)*.1);if(n===60)clearInterval(timer)},16);
    return true;
  })()`);
  const ok=await quiet.exit;
  assert.equal(ok.code,0,ok.errors);assert.equal(fs.existsSync(f.file('normal')),false);
  const monitor=await watch(t,f,'churn',6);
  await f.evaluate(`(()=>{
    const a=document.querySelector('button'),b=document.querySelector('div');
    let n=0;const timer=setInterval(()=>{
      for(let j=0;j<24;j++){const node=n%2?b:a;node.style.setProperty('--private_count',String(n++))}
      if(n>=3600)clearInterval(timer);
    },16);return true;
  })()`);
  const i=await verify(f,'churn',monitor,'mutation-burst');
  assert.ok(i.after.windows.length<=12);
  assert.ok(i.after.windows.filter(w=>w.styles>=128&&w.targets.length>=2).length>=3);
  assert.equal(i.classification,'symptom');
});
test('watch times the bound probe outside a briefly blocked renderer without calling it a crash',options,async t=>{
  const f=await browser(t,html);
  const monitor=await watch(t,f,'lag',6);
  await f.evaluate('setTimeout(()=>{const until=performance.now()+2100;while(performance.now()<until){}},110)');
  const i=await verify(f,'lag',monitor,'probe-lag');
  assert.equal(i.trigger.clock,'node');
  assert.ok(i.trigger.elapsedMs>=1250);
  assert.ok(i.before.at<i.after.at);
  assert.equal(i.classification,'symptom');
});
test('a reload ends the old watch without adopting the next document or taking its screenshot',options,async t=>{
  const f=await browser(t,html);
  const monitor=await watch(t,f,'reload',5);
  await f.evaluate('setTimeout(()=>location.reload(),80)');
  const end=await monitor.exit;
  assert.equal(end.code,1);assert.match(end.errors,/PC_DOCUMENT_CHANGED/);
  const m=json(f.file('reload','manifest.json'));
  assert.equal(m.status,'partial');assert.equal(m.screenshot,null);assert.equal(m.screenshotReason,'PC_DOCUMENT_CHANGED');
  const i=json(f.file('reload','incident.json'));
  assert.ok(i.before);assert.equal(i.after,null);assert.equal(i.trigger.kind,'binding-lost');
});

test('watch: one live nested call stack identifies a repeated site, disabling one side breaks the loop',options,async t=>{
  const f=await browser(t,html+'<script>'+require('./owned-chrome.cjs').pairedRefresh+'</script>');
  const off=await watch(t,f,'one-side',2);
  await f.evaluate('tick(false)');
  const quiet=await off.exit;
  assert.equal(quiet.code,0,quiet.errors);assert.equal(fs.existsSync(f.file('one-side')),false);
  const both=await watch(t,f,'two-sides',5);
  await f.evaluate('tick(true)');
  const i=await verify(f,'two-sides',both,'mutation-burst');
  assert.equal(i.clues.repeatedCallSite,true);
  assert.equal(i.reentry.event,'warning');
  const [a,b,c]=i.reentry.frames;
  assert.deepEqual(a,c);assert.notEqual(a.line,b.line);
  assert.equal(i.reentry.responsibleMod,null);assert.ok(i.reentry.at<=i.trigger.at);
  assert.doesNotMatch(JSON.stringify(i),/refreshLeft|refreshRight/);
});
