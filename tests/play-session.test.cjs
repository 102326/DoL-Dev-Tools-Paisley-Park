'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {browser,options,json,run}=require('./owned-chrome.cjs');
const {open}=require('./session-client.cjs');
const html=fs.readFileSync(require.resolve('../experiments/ge9/neutral/controls.html'),'utf8');
const cli=process.env.GE_ARCHIVE_CLI||require.resolve('../scripts/dol-dev.cjs');
const fromCLI=require('node:module').createRequire(cli);
const api=fromCLI('./lib/play-session.cjs');

test('session discovery and invalid inputs are offline; no public action accepts remote object ids',()=>{
  const help=run(['play','session','--help']);
  assert.match(help.stdout,/one JSON|One JSON/);
  assert.equal(JSON.parse(run(['--help','json']).stdout).play.session.automaticReplay,false);
  assert.deepEqual(JSON.parse(run(['--help','json']).stdout).play.session.read.limit,[1,4096]);
  assert.match(help.stdout,/"op":"read"/);
  const missing=run(['play','session','--target','chrome:PRIVATE'],1);
  assert.match(missing.stderr,/PLAY_SESSION_INPUT/);
  assert.doesNotMatch(missing.stderr,/PRIVATE/);
  const action=fromCLI('./lib/action.cjs');
  for(const extra of [{ref:'1.1'},{objectId:'PRIVATE'},{ref:'1.1',selector:'#a'}])
    assert.throws(()=>action.validate({type:'web-click',...extra}),/Invalid action/);
  const q=api.inbox();
  for(let i=0;i<32;i++)q.onEvent('Runtime.consoleAPICalled',{type:'error',args:['PRIVATE']});
  q.onEvent('Page.javascriptDialogOpening',{message:'PRIVATE'});
  q.onEvent('Runtime.exceptionThrown',{exceptionDetails:{text:'PRIVATE'}});
  const result=q.drain();
  assert.equal(result.dropped,10);
  assert.equal(result.events.length,24);
  assert.equal(result.events.at(-2).kind,'dialog');
  assert.doesNotMatch(JSON.stringify(result),/PRIVATE/);
  assert.deepEqual(q.drain(),{events:[],dropped:0});
});

test('session holds unique controls in open roots, rejects stale and covered nodes, and records the real receipt',options,async t=>{
  const f=await browser(t,html);
  const dir=f.file('experiments');
  const a=await open(f,fn=>t.after(fn),[...f.isolated,'--task',dir,'--round','begin']);
  assert.equal(a.hello.recording,true);
  const get=args=>a.request({op:'look',...args});
  const click=ref=>a.request({op:'click',ref});
  const first=await get();
  assert.equal(first.controls.length,8);
  assert.doesNotMatch(JSON.stringify(first),/Open|Inside|PRIVATE|Weather/);
  const next=await get({labels:true});
  assert.equal(next.controls[2].shadow,true);
  assert.equal(next.controls[2].label,'Inside');
  assert.equal(next.controls[3].center,'covered');
  assert.doesNotMatch(JSON.stringify(next),/PRIVATE/);
  assert.equal((await click(first.controls[1].ref)).reason,'stale-ref');
  assert(!fs.existsSync(dir));
  for(const i of [1,2]) {
    const r=await click(next.controls[i].ref);
    assert.equal(r.ok,true,JSON.stringify(r));
    assert.equal(r.page,'click');
    assert.equal(r.receipt,'release');
    assert.equal(r.step,i);
  }
  assert.equal((await click(next.controls[3].ref)).reason,'covered');
  const manifest=json(f.file('experiments','step-000002','manifest.json'));
  assert.equal(manifest.steps[0].ref,next.controls[2].ref);
  assert.doesNotMatch(JSON.stringify(manifest),/Inside|PRIVATE/);
  const history=JSON.parse(run(['play','history','--task',dir],2).stdout);
  assert.equal(history.last.step,3);
  assert.equal(history.confirmed.step,2);
  assert.equal(history.lastInput.step,2);
  const redraw=await get({scope:'#redraw'});
  await f.evaluate("replace('redraw')");
  assert.equal((await click(redraw.controls[0].ref)).reason,'changed');
  const relabel=await get({scope:'#east'});
  await f.evaluate("document.getElementById('east').textContent='OTHER'");
  assert.equal((await click(relabel.controls[0].ref)).reason,'changed');
  const before=(await get({scope:'#drift'})).controls[0];
  const drift=await click(before.ref);
  assert.equal(drift.ok,false);
  assert.equal(drift.reason,'changed');
  assert.equal(drift.receipt,'hover');
  assert.deepEqual(await f.evaluate('log'),[['west',false,true],['nested',false,true]]);
  assert.equal((await get({scope:'button'})).reason,'ambiguous');
  assert.equal((await get({scope:'['})).reason,'selector');
  assert.equal((await get({scope:'#absent'})).reason,'missing');
  assert.equal((await a.request({op:'close'})).closing,true);
  assert.equal((await a.done)[0],0);
  const b=await open(f,fn=>t.after(fn),['--test-environment','yes','--task',dir]);
  assert.equal((await b.request({op:'click',ref:next.controls[0].ref})).reason,'stale-ref');
  const now=await b.request({op:'look',scope:'#west'});
  assert.equal((await b.request({op:'click',ref:now.controls[0].ref})).step,7);
  b.child.stdin.end();
  assert.equal((await b.done)[0],0);
  const final=JSON.parse(run(['play','history','--task',dir]).stdout);
  assert.equal(final.confirmed.step,7);
  assert.deepEqual(final.recentGaps,[6,5,4,3]);
});

test('session reads a bounded scoped result without replacing refs, leaking fields or equating a click to an outcome',options,async t=>{
  const f=await browser(t,'<!doctype html><button id="go">Next</button><div id="result" tabindex="-1">Ready</div>'+
    '<i hidden>PRIVATE_HIDDEN</i><div id="editor"><textarea>PRIVATE_FORM</textarea></div>'+
    '<div id="long">abc😀def</div><script>window.total=0;go.onclick=()=>{result.textContent="净变化 "+(++total);result.focus()}</script>');
  const a=await open(f,fn=>t.after(fn),[...f.isolated,'--task',f.file('history')]);
  assert(a.hello.ops.includes('read'));
  const view=await a.request({op:'look',scope:'#go'});
  const click={op:'click',ref:view.controls[0].ref};
  const read=(scope,options={})=>a.request({op:'read',scope,...options});
  const before=await read('#result');
  assert.equal(before.document,a.hello.document);
  assert(before.ok&&before.complete&&!before.truncated&&before.text==='Ready');
  assert.deepEqual(before.viewport,await f.evaluate('[innerWidth,innerHeight]'));
  for(const [scope,reason] of [['div','ambiguous'],['#lost','missing'],['[','selector'],['i','hidden'],['#editor','editable'],['textarea','editable']]){
    const x=await read(scope);
    assert(!x.ok&&!x.complete);
    assert.equal(x.reason,reason);
    assert.doesNotMatch(JSON.stringify(x),/PRIVATE/);
  }
  const prefix=await read('#long',{limit:4});
  assert(!prefix.ok&&prefix.truncated&&!prefix.complete&&prefix.text==='abc');
  for(const q of [{op:'read'}, {op:'read',scope:'#go',limit:4097},{...click,limit:3},
      {...click,read:'  '},{...click,read:'#result',limit:0},{...click,read:'x',eval:'PRIVATE'}]){
    const x=await a.request(q);
    assert.equal(x.ok,false);
    assert.doesNotMatch(JSON.stringify(x),/PRIVATE/);
  }
  assert.equal(await f.evaluate('total'),0);
  assert(!fs.existsSync(f.file('history')));
  const first=await a.request({...click,read:'#result'});
  assert(first.ok&&first.after.ok&&first.after.focused&&first.after.focusWithin);
  assert.equal(first.after.text,'净变化 1');
  assert.equal(first.after.document,a.hello.document);
  const second=await a.request({...click,read:'#no-such-result'});
  assert(second.ok&&!second.after.ok&&second.after.reason==='missing'&&second.automaticReplay===false);
  const third=await a.request({...click,read:'#result',limit:1});
  assert(third.ok&&!third.after.ok&&third.after.truncated);
  assert.equal((await read('#result')).text,'净变化 3');
  assert.equal(await f.evaluate('total'),3);
  assert.doesNotMatch(fs.readFileSync(f.file('history','step-000001','manifest.json'),'utf8'),/净变化|PRIVATE/);
  const {summary}=await a.request({op:'close'});
  assert.equal(summary.clickRequests,3);
  assert.equal(summary.pageClicks,3);
  assert.equal(summary.reads,12);
  assert.equal(summary.completeReads,3);
  assert.equal(summary.businessResult,'not-inferred');
  assert.doesNotMatch(JSON.stringify(summary),/净变化|PRIVATE|result/);
  assert.equal((await a.done)[0],0);
});

test('a read cannot cross a document change or turn a lost sample into a retry',options,async t=>{
  const f=await browser(t,'<!doctype html><div id="out">PRIVATE_RESULT</div>');
  const a=await open(f,fn=>t.after(fn));
  await assert.rejects(f.evaluate('(location.hash="changed",true)'),{code:'PC_DOCUMENT_CHANGED'});
  const r=await a.request({op:'read',scope:'#out'});
  assert(!r.ok&&r.closing&&r.automaticReplay===false);
  assert.doesNotMatch(JSON.stringify(r),/PRIVATE_RESULT/);
  assert.equal((await a.done)[0],1);
});

test('session emits bounded scoped alarms, no automatic replay or new document adoption',options,async t=>{
  const f=await browser(t,html);
  const a=await open(f,fn=>t.after(fn));
  assert.equal(a.hello.recording,false);
  for(const bad of ['{"op":"PRIVATE"',{op:'look',offset:-1},{op:'look',labels:'yes'},{op:'click',ref:'x',objectId:'PRIVATE'}]){
    const result=await a.request(bad);
    assert.equal(result.ok,false);
    assert.doesNotMatch(JSON.stringify(result),/PRIVATE/);
  }
  await f.evaluate("document.body.insertAdjacentHTML('beforeend','<span id=caption>Station ID</span><button aria-labelledby=caption id=dot style=padding:9px></button>')");
  const one=await a.request({op:'look',scope:'#dot'});
  const ref=one.controls[0].ref;
  const node=await a.request({op:'inspect',ref});
  assert.equal(node.name,'Station ID',JSON.stringify(node));
  assert.equal(node.role,'button');
  await f.evaluate("document.getElementById('caption').textContent='Different'");
  assert.equal((await a.request({op:'inspect',ref})).reason,'changed');
  assert.equal((await a.request({op:'click',ref})).reason,'changed');
  const view=await a.request({op:'look',scope:'#normal'});
  const click=await a.request({op:'click',ref:view.controls[0].ref});
  assert(click.ok);
  await f.evaluate("setTimeout(()=>{throw Error('PRIVATE')},100),1");
  // Wait for the two scheduled notifications, never replay the action.
  const kinds=click.events.map(e=>e.kind);
  for(let i=0;i<12&&(!kinds.includes('console.error')||!kinds.includes('exception'));i++){
    const notices=await a.request({op:'events',waitMs:200});
    assert(notices.ok&&!notices.dropped);
    assert.doesNotMatch(JSON.stringify(notices),/PRIVATE|LOCAL DELAY/);
    kinds.push(...notices.events.map(e=>e.kind));
  }
  assert(kinds.includes('console.error')&&kinds.includes('exception'),JSON.stringify(kinds));
  await f.evaluate("document.body.insertAdjacentHTML('beforeend','<button>more</button>'.repeat(30))");
  const chunk=await a.request({op:'look'});
  assert.equal(chunk.controls.length,24);
  const more=await a.request({op:'look',offset:chunk.more});
  assert.equal(more.controls.length,15);
  assert.equal(more.more,null);
  await assert.rejects(f.evaluate('(location.hash="peer",true)'),{code:'PC_DOCUMENT_CHANGED'});
  const gap=await a.request({op:'events'});
  assert.equal(gap.gap,'binding-lost');
  assert.equal(gap.closing,true);
  assert.equal(gap.summary.scope,'received-only');
  assert.equal(gap.summary.pageClicks,1);
  assert.ok(gap.summary.notices.errors>=1&&gap.summary.notices.exceptions>=1);
  assert.equal((await a.done)[0],1);
});

test('outside controls require explicit reveal, which keeps identity across a scroll and records what arrived',options,async t=>{
  const f=await browser(t,'<!doctype html><div style="height:1800px"></div><button id="go">Go</button>'+
    '<script>window.seen=[];document.addEventListener("click",e=>seen.push(e.isTrusted))</script>');
  const a=await open(f,fn=>t.after(fn),[...f.isolated,'--task',f.file('task')]);
  const get=async()=> (await a.request({op:'look',scope:'#go'})).controls[0];
  const row=await get();
  assert.equal(row.center,'outside');
  const refused=await a.request({op:'click',ref:row.ref});
  assert.equal(refused.dispatch,'not-started');
  assert.equal(refused.reason,'outside');
  assert.match(refused.next,/reveal/);
  assert.equal(await f.evaluate('scrollY'),0);
  const click=async()=>a.request({op:'click',ref:(await get()).ref,reveal:true});
  const result=await click();
  assert.equal(result.ok,true,JSON.stringify(result));
  assert.equal(result.scrolled,true);
  assert.equal(result.receipt,'release');
  assert.equal(result.page,'click');
  assert.deepEqual(await f.evaluate('seen'),[true]);
  const step=json(f.file('task','step-000002','manifest.json')).steps[0];
  assert.equal(step.scrolled,true);
  assert.equal(step.reveal,true);
  await f.evaluate('(scrollTo(0,0),1)');
  await new Promise(resolve=>setTimeout(resolve,90));
  await f.evaluate("(addEventListener('scroll',()=>{const el=document.querySelector('#go');el.replaceWith(el.cloneNode(true))},{once:true}),1)");
  const stale=await click();
  assert.equal(stale.ok,false,JSON.stringify(stale));
  assert.equal(stale.reason,'changed');
  assert.equal(stale.scrolled,true);
  assert.notEqual(stale.receipt,'release');
  assert.deepEqual(await f.evaluate('seen'),[true]);
  await a.request({op:'close'});
  assert.equal((await a.done)[0],0);
});

test('a trusted document click and a closed drawer do not prove the outside button received the release',options,async t=>{
  const f=await browser(t,'<!doctype html><main style="min-height:320px"><aside style="height:150px"></aside>'+
    '<button>Outside</button></main><script>window.seen=[];const drawer=document.querySelector("aside");'+
    'const outside=document.querySelector("button");document.addEventListener("click",e=>seen.push([e.isTrusted,e.target===outside]),true);'+
    'outside.addEventListener("pointerdown",()=>{drawer.hidden=true},{once:true});</script>');
  const a=await open(f,fn=>t.after(fn),[...f.isolated,'--task',f.file('task')]);
  const click=async()=>a.request({op:'click',ref:(await a.request({op:'look'})).controls[0].ref});
  const missed=await click();
  assert.equal(missed.ok,false);
  assert.equal(missed.receipt,'release');
  assert.equal(missed.reason,'pointer-unconfirmed');
  assert.equal(missed.page,'unknown');
  assert.equal(missed.automaticReplay,false);
  assert.equal(await f.evaluate('drawer.hidden'),true);
  assert.deepEqual(await f.evaluate('seen'),[[true,false]]);
  const gap=json(f.file('task','step-000001','manifest.json')).steps[0];
  assert.equal(gap.status,'failed');
  assert.equal(gap.dispatch,'acknowledged');
  assert.notEqual(gap.page,'click');
  await f.evaluate('(drawer.hidden=false,outside.onclick=()=>{drawer.hidden=true},true)');
  const corrected=await click();
  assert.equal(corrected.page,'click');
  assert.deepEqual(await f.evaluate('seen'),[[true,false],[true,true]]);
  assert.equal(await f.evaluate('drawer.hidden'),true);
  await a.request({op:'close'});
  assert.equal((await a.done)[0],0);
});
