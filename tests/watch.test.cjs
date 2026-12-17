'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {run}=require('./owned-chrome.cjs');
const {relayRuntime}=require('../scripts/lib/execution-context.cjs');
const {trace}=require('../scripts/lib/watch.cjs');

test('watch is explicit, bounded and never echoes untrusted CLI values',()=>{
  assert.match(run(['star','watch','--help']).stdout,/watch .*--seconds/);
  for(const [flags,code] of [[[],'TEST_ONLY'],[['--test-environment','yes','--seconds','0'],'WATCH_SECONDS'],
      [['--test-environment','yes','--seconds','3601'],'WATCH_SECONDS'],
      [['--test-environment','yes','--seconds','-1'],'WATCH_SECONDS'],
      [['--test-environment','yes','--seconds','bad-private-input'],'WATCH_SECONDS'],
      [['--test-environment','yes','--out','.'],'OUTPUT_EXISTS']]){
    const result=run(['star','watch',...flags],1);
    assert.match(result.stderr,new RegExp(code));
    assert.doesNotMatch(result.stderr,/bad-private-input/);
  }
});

test('relay only passes the active bound realm, never a missing or recycled ID',()=>{
  const received=[], contexts=new Map([[42,{uniqueId:'original'}],[51,{uniqueId:'other'}]]);
  const send=(m,p)=>relayRuntime((method)=>received.push(method),contexts,'original',m,p);
  send('Runtime.consoleAPICalled',{executionContextId:51});
  send('Runtime.consoleAPICalled',{});
  send('Runtime.exceptionThrown',{exceptionDetails:{executionContextId:51}});
  send('Network.requestWillBeSent',{executionContextId:42});
  send('Runtime.exceptionThrown',{exceptionDetails:{executionContextId:42}});
  send('Runtime.consoleAPICalled',{executionContextId:42});
  contexts.set(42,{uniqueId:'new'});
  send('Runtime.consoleAPICalled',{executionContextId:42});
  assert.deepEqual(received,['Runtime.exceptionThrown','Runtime.consoleAPICalled']);
});

test('CDP ring keeps bounded source coordinates, ignores replayed events and locks the first incident',()=>{
  const log=trace();
  const emit=(type,at)=>log.onEvent('Runtime.consoleAPICalled',{timestamp:at,type,args:[{value:'PRIVATE'}]});
  emit('error',10);
  log.start(12);
  emit('error',11);
  for(let i=0;i<24;i++)emit('log',15+i);
  assert.equal(log.incident,undefined);
  const frame={functionName:'PRIVATE_FUNC',url:'PRIVATE_URL',scriptId:'9',lineNumber:5,columnNumber:2};
  log.onEvent('Runtime.exceptionThrown',{timestamp:41,exceptionDetails:{text:'Uncaught (in promise) PRIVATE',
    exception:{description:'PRIVATE',className:'TypeError'},stackTrace:{callFrames:Array(40).fill(frame)}}});
  emit('error',42);
  assert.equal(log.incident.kind,'unhandledrejection');
  assert.equal(log.incident.errorClass,'TypeError');
  assert.equal(log.incident.stack.length,12);
  assert.equal(log.incident.stack[0].line,6);
  assert.equal(log.incident.stack[0].column,3);
  assert.equal(log.tail.length,15);
  assert.equal(log.tail[0].at,24);
  assert.doesNotMatch(JSON.stringify(log),/PRIVATE/);
});

test('no incident directory is published if a competing writer wins',async t=>{
  const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
  const out=fs.mkdtempSync(path.join(os.tmpdir(),'ge-watch-'));
  t.after(()=>fs.rmSync(out,{recursive:true,force:true}));
  fs.writeFileSync(path.join(out,'owner'),'peer');
  const {record}=require('../scripts/lib/watch.cjs');
  await assert.rejects(record({},out,{kind:'blank'},[],[]),{code:'OUTPUT_EXISTS'});
  assert.deepEqual(fs.readdirSync(out),['owner']);
});
test('a lost screenshot retains partial evidence and never reports a full capture',async t=>{
  const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'ge-watch-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const out=path.join(dir,'new');
  const {record}=require('../scripts/lib/watch.cjs');
  await assert.rejects(record({send:()=>{throw Error('private_payload')}},out,{kind:'blank',at:11},[],[]),
    {code:'WATCH_INCOMPLETE'});
  const manifest=fs.readFileSync(path.join(out,'manifest.json'),'utf8');
  assert.equal(JSON.parse(manifest).status,'partial');
  assert.equal(JSON.parse(manifest).screenshotReason,'unavailable');
  assert.doesNotMatch(manifest,/private_payload/);
});

test('alternating warnings, missing frames and matching line numbers in unrelated scripts cannot establish a nested call',()=>{
  const log=trace();log.start(2);
  const frame=n=>({scriptId:String(n),lineNumber:9,columnNumber:1,functionName:'private'});
  function warn(...callFrames){log.onEvent('Runtime.consoleAPICalled',{timestamp:10,type:'warning',args:[],stackTrace:{callFrames}})}
  warn(frame(1));warn(frame(2));warn(frame(1));
  warn(frame(1),frame(2),frame(3));
  warn(frame(1),{},frame(2),frame(1));
  assert.ok(log.tail.every(e=>!e.repeat));
  warn(frame(1),frame(2),frame(1));
  assert.deepEqual(log.tail.at(-1).repeat.map(f=>f.scriptId),['1','2','1']);
  assert.doesNotMatch(JSON.stringify(log.tail),/private/);
});

test('a late console flood cannot reassign an earlier trigger to a newer call stack',async t=>{
  const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'ge-watch-clocks-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const {record}=require('../scripts/lib/watch.cjs');
  const doc={documentHash:'a'.repeat(64)};
  const edge=at=>({kind:'warning',at,arguments:0,repeat:[4,9,4].map(line=>({line,column:1,scriptId:String(at)}))});
  for(const at of [8,12]){
    const out=path.join(dir,String(at));
    await assert.rejects(record(doc,out,{kind:'mutation-burst',at:10,stack:[]},[],
      Array.from({length:15},(_,i)=>edge(i+11)),{priorRepeat:edge(at)}),{code:'WATCH_INCOMPLETE'});
    const item=JSON.parse(fs.readFileSync(path.join(out,'incident.json')));
    assert.equal(item.console.length,0);
    assert.equal(item.reentry?.at,at===8?8:undefined);
  }
});
