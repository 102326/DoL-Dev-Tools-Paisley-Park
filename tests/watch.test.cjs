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

test('watch only accepts dialog signals from a live main frame and drops private fields',()=>{
  const contexts=new Map([[7,{uniqueId:'bound',auxData:{frameId:'main',isDefault:true}}]]);
  const log=trace(),received=[];
  const send=(frameId,type='alert')=>relayRuntime((m,p)=>{received.push(p);log.onEvent(m,p)},
    contexts,'bound','Page.javascriptDialogOpening',
    {frameId,type,url:'PRIVATE_URL',message:'PRIVATE_MSG',defaultPrompt:'PRIVATE_VALUE'},'main');
  send('main');
  assert.equal(log.incident,undefined);
  log.start(20);
  send('other');
  send(undefined);
  contexts.get(7).auxData.isDefault=false;
  send('main');
  contexts.get(7).auxData.isDefault=true;
  contexts.get(7).uniqueId='replacement';
  send('main');
  assert.equal(log.incident,undefined);
  contexts.get(7).uniqueId='bound';
  send('main','confirm');
  assert.deepEqual(received,[{type:'alert'},{type:'confirm'}]);
  assert.equal(log.incident.dialogType,'confirm');
  assert.equal(log.interrupted.aborted,true);
  assert.doesNotMatch(JSON.stringify(log),/PRIVATE/);
});

test('a dialog interrupt keeps an earlier error and omits an unsupported dialog type',()=>{
  const log=trace();
  log.start(11);
  log.onEvent('Runtime.consoleAPICalled',{timestamp:12,type:'error',args:[]});
  log.onEvent('Page.javascriptDialogOpening',{type:'PRIVATE_TYPE',message:'PRIVATE_MSG'});
  assert.equal(log.incident.kind,'console.error');
  assert.equal(log.dialog.dialogType,'unknown');
  assert.equal(log.dialog.clock,'node');
  assert.equal(log.interrupted.reason.code,'WATCH_DIALOG_OPENED');
  assert.doesNotMatch(JSON.stringify(log),/PRIVATE/);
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

test('a dialog during screenshot keeps the original trigger and ignores a late renderer reply',async t=>{
  const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'ge-watch-shot-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const out=path.join(dir,'capture');
  const {record}=require('../scripts/lib/watch.cjs');
  const log=trace(); log.start(1);
  let reply;
  const doc={documentHash:'d'.repeat(64),send(method){
    assert.equal(method,'Page.captureScreenshot');
    return new Promise(resolve=>{
      reply=resolve;
      log.onEvent('Page.javascriptDialogOpening',{type:'confirm',message:'private_message'});
    });
  }};
  let timeout;
  try {
    const result=record(doc,out,{kind:'console.error',at:10,stack:[]},[],[],{},log);
    await assert.rejects(Promise.race([result,new Promise((_,reject)=>{
      timeout=setTimeout(()=>reject(Error('still waiting for screenshot')),1000);
    })]),{code:'WATCH_DIALOG_OPENED'});
  } finally {
    clearTimeout(timeout);
    reply?.({data:'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='});
    await new Promise(resolve=>setImmediate(resolve));
  }
  const read=file=>JSON.parse(fs.readFileSync(path.join(out,file)));
  const m=read('manifest.json'),i=read('incident.json');
  assert.equal(i.trigger.kind,'console.error');
  assert.equal(m.status,'partial');assert.equal(m.screenshot,null);
  assert.equal(m.screenshotReason,'WATCH_DIALOG_OPENED');
  assert.equal(m.dialog.kind,'page-dialog-opened');assert.equal(m.dialog.dialogType,'confirm');
  assert.equal(m.dialog.clock,'node');
  assert.doesNotMatch(JSON.stringify([m,i]),/private_message/);
  assert.equal(fs.existsSync(path.join(out,'screenshot.png')),false);
});
