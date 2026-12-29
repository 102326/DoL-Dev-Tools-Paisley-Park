'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {setTimeout:pause}=require('node:timers/promises');
const {spawnSync}=require('node:child_process');
const {browser,options,json,background}=require('./owned-chrome.cjs');
const cli=process.env.GE_ARCHIVE_CLI || require.resolve('../scripts/dol-dev.cjs');
const html='<!doctype html><button id="send" onclick="window.calls++">Send</button><script>window.calls=0</script>';
const history=(f,code=0,extra=[])=>JSON.parse(f.run(['play','history','--task',f.file('task'),...extra],code).stdout);
const task=(f,file)=>['play','journey',...f.isolated,'--task',f.file('task'),'--file',file];

test('one task preserves the current attempt, confirmed step, target, local notes and missing observations',options,async t=>{
  const f=await browser(t,html);
  const plan=f.write('two.json',{schemaVersion:1,steps:[
    {type:'web-click',selector:'#send'},{type:'wait',selector:'#absent',condition:'visible',timeoutMs:80}]});
  const dir=f.file('task');
  fs.mkdirSync(dir);
  f.write('task/author.md','PRIVATE_GOAL');
  f.write('task/notes.md','PRIVATE_HYPOTHESIS');
  const result=JSON.parse(f.run([...task(f,plan),'--round','base'],1).stdout);
  assert.equal(result.completed,1);
  const first=history(f,2);
  const summary=history(f,2,['--summary','yes']);
  assert.equal(summary.tasks[0].status,'incomplete');
  assert.equal(summary.tasks[0].verifiedSegments,1);
  assert.equal(summary.tasks[0].steps,2);
  assert.equal(summary.tasks[0].completed,1);
  assert.equal(summary.tasks[0].clicks,1);
  assert.equal(summary.tasks[0].received,1);
  assert.equal(summary.tasks[0].gaps,1);
  assert.doesNotMatch(JSON.stringify(summary),/PRIVATE|#send|#absent/);
  for(const extra of [['--summary','yes','--current','yes'],['--summary','yes','--segment','1'],['--also','PRIVATE']]){
    const r=f.run(['play','history','--task',dir,...extra],1);
    assert.match(r.stderr,/PLAY_HISTORY_SUMMARY/);
    assert.doesNotMatch(r.stderr,/PRIVATE/);
  }
  assert.equal(first.last.step,2);
  assert.equal(first.last.state,'failed');
  assert.equal(first.last.diagnostic,'WAIT_CONDITION_TIMEOUT');
  const failed=json(f.file('task','step-000001','manifest.json')).steps[1];
  assert.equal(failed.reason,'condition-timeout');
  assert.equal(failed.lastMatches,0);
  assert.equal(first.confirmed.step,1);
  assert.equal(first.lastInput.dispatch,'acknowledged');
  assert.equal(first.lastInput.page,'click');
  assert.equal(first.lastInput.receipt,'release');
  assert.equal(first.status,'partial');
  assert.equal(first.round,'base');
  assert.equal(first.evidence.status,'verified');
  assert.equal(first.loaded,null);
  assert.equal(first.businessResult,'not-inferred');
  assert.equal(first.documentNow,'unknown');
  assert.deepEqual(first.notes,['author.md','notes.md']);
  assert(!JSON.stringify(first).includes('PRIVATE'));
  assert(!JSON.stringify(first).includes(f.dir));
  assert.equal(json(f.file('task',first.chromeBinding)).target.targetId,f.record.target.targetId);
  const single=f.write('one.json',{type:'web-activate',selector:'#send'});
  const step=['play','action',...f.isolated,'--task',dir,'--file',single];
  const live=history(f,2,['--current','yes']);
  assert.equal(live.documentNow,'matched-at-observation');
  assert.equal(live.lastInput.step,1);
  f.run(['play','action','--test-environment','yes','--task',dir,'--file',single]);
  const second=history(f);
  assert.equal(second.confirmed.step,3);
  assert.deepEqual(second.recentGaps,[1]);
  assert.equal(second.lastInput.page,'unknown');
  assert.equal(second.lastInput.receipt,'action');
  assert.equal(await f.evaluate('calls'),2);
  assert.equal(history(f,2,['--segment','1']).last.step,2);
  fs.appendFileSync(f.file('task','step-000002','step-0-diff.json'),' ');
  assert.equal(history(f,2).evidence.status,'changed');
  assert.match(f.run([...step,'--out',f.file('bad')],1).stderr,/PLAY_TASK_OPTIONS/);
  assert.match(f.run([...step,'--plan'],1).stderr,/PLAY_TASK_OPTIONS/);
  assert.match(f.run([...step,'--delivery',dir],1).stderr,/PLAY_DELIVERY_MISMATCH/);
  assert.equal(await f.evaluate('calls'),2);
  assert.equal(history(f,2).totalSegments,2);
});

test('two writers cannot target the same Chrome profile; a killed writer leaves gaps but does not own the next run',options,async t=>{
  const f=await browser(t,html);
  const plan=f.write('wait.json',{schemaVersion:1,steps:[
    {type:'wait',selector:'#other',condition:'visible',timeoutMs:10000}]});
  const click=f.write('click.json',{type:'web-click',selector:'#send'});
  const first=background(task(f,plan));
  try{
    const now=Date.now(), file=f.file('task/step-000001/manifest.json');
    while(Date.now()-now<5000&&(!fs.existsSync(file)||!json(file).steps.length))await pause(25);
    assert.equal(json(file).status,'in-progress');
    assert.equal(history(f,2).last.state,'in-progress');
    const other=['play','action',...f.isolated,'--out',f.file('out'),'--file',click];
    assert.match(f.run(other,1).stderr,/PLAY_BUSY/);
    assert.equal(fs.existsSync(f.file('out')),false);
    assert.equal(await f.evaluate('calls'),0);
  }finally{first.child.kill('SIGKILL');await first.exit}
  f.run(['play','action',...f.isolated,'--task',f.file('task'),'--file',click]);
  assert.equal(await f.evaluate('calls'),1);
  const result=history(f);
  assert.equal(result.last.step,2);
  assert.deepEqual(result.recentGaps,[1]);
});

test('process death before input, between press and release, and after acknowledgement never promotes or replays an input',options,async t=>{
  for(const [point,dispatched,count] of [['before','not-started',0],['pressed','attempted',0],['released','acknowledged',1],['clicked','acknowledged',1]]){
    const f=await browser(t,html);
    const file=f.write('plan.json',{schemaVersion:1,steps:[{type:'web-click',selector:'#send'},{type:'web-click',selector:'#send'}]});
    const preload=f.write('cut.cjs',`
      const {StatementSync}=require('node:sqlite');
      const run=StatementSync.prototype.run;
      StatementSync.prototype.run=function(...params) {
        const result=run.apply(this,params);
        if(params[2]==='in-progress' && params[1]===1) {
          const m=JSON.parse(params[3]);
          if((process.env.CUT==='before'&&m.dispatch==='not-started')||m.pointer===process.env.CUT)process.kill(process.pid,'SIGKILL');
        }
        return result;
      }`);
    const stopped=spawnSync(process.execPath,['-r',preload,cli,...task(f,file)],{timeout:20000,env:{...process.env,CUT:point}});
    assert.ok(stopped.signal==='SIGKILL'||(process.platform==='win32'&&stopped.status!==0),String(stopped.stderr));
    const item=history(f,2);
    assert.equal(item.last.step,1);
    assert.equal(item.status,'unfinished');
    assert.equal(item.last.dispatch,dispatched);
    assert.equal(item.confirmed,null);
    assert.equal(item.last.page,point==='clicked'?'click':'unknown');
    assert.equal(item.automaticReplay,false);
    assert.equal(item.unclosedOrIncomplete,1);
    assert.equal(await f.evaluate('calls'),count);
    assert.deepEqual(history(f,2),item);
    assert.equal(await f.evaluate('calls'),count);
  }
});

test('an invalid selector stops a wait with a specific diagnostic and no later input',options,async t=>{
  const f=await browser(t,html);
  const steps=f.write('invalid.json',{schemaVersion:1,steps:[
    {type:'wait',selector:'[PRIVATE?',condition:'visible',timeoutMs:1000},{type:'web-click',selector:'#send'}]});
  const result=f.run(task(f,steps),1);
  assert.doesNotMatch(result.stdout+result.stderr,/PRIVATE/);
  assert.equal(JSON.parse(result.stdout).diagnostic.code,'WAIT_SELECTOR_INVALID');
  assert.equal(history(f,2).lastInput,null);
  assert.equal(await f.evaluate('calls'),0);
});
