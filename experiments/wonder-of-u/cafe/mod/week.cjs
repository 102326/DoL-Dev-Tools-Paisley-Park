'use strict';
// Optional multi-night study for verify.cjs. The fixture owns setup and visits.
// GER owns every sale, with one live, terminal operation per night in the same Store.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {spawnSync} = require('node:child_process');
const {suggest} = require('../../playtest.cjs');

function sell({host,root,out,recipeSha256},metric,night,before) {
  const target=host.record.target;
  const dir=path.join(out,metric+'-'+night);
  fs.mkdirSync(dir);
  const write=(name,data)=>{
    const file=path.join(dir,name+'.json');
    fs.writeFileSync(file,JSON.stringify(data,null,2),{flag:'wx'});
    return file;
  };
  const run=(name,...args)=>{
    const result=spawnSync(process.execPath,[path.join(root,'scripts/dol-dev.cjs'),...args,'--test-environment','yes'],
      {encoding:'utf8',windowsHide:true,timeout:60000,maxBuffer:8*1024*1024});
    const {status,stdout,stderr,signal}=result;
    write(name,{status,stdout,stderr,signal,error:result.error?.message});
    assert.equal(status,0,metric+' '+night+' '+name);
    const state=JSON.parse(stdout);
    assert.equal(state.pending,false);
    assert.equal(state.pendingEffects.count,0);
    return state;
  };
  const request={name:'sale',mode:'development',requiredCheckpoints:['sale'],
    goal:{kind:'project-experiment',recipe:require.resolve('./week-recipe.cjs'),
      predicate:{kind:'reach-passage',passage:'GE Rain Cafe'},
      inputs:{time:before.time,money:before.money,shifts:night-1},
      scope:{host:'chrome',profileId:target.profileId,origin:target.origin,workspace:__dirname,
        intents:['experiment'],dataDomain:'chrome-origin-storage'}},
    budget:{timeoutMs:90000,maxActions:2,maxObservations:6,maxReplans:3,maxSpend:0}};
  const goal=path.join(dir,'goal');
  const session=(op,value)=>run(op,'game-session','--goal',goal,'--operation',op,
    ...(value?['--file',write(op+'-input',value)]:[]));
  const first=run('initial','game-goal-start','--file',write('request',request),'--store',path.join(out,'ger.sqlite'),
    '--host','chrome','--host-file',host.hostFile,'--out',goal);
  const brief={location:'雨夜咖啡店',actor:'阿梨',recipeSha256,priorities:[metric],maxActions:1,allowRestore:false};
  const advice=suggest(brief,first,first);
  write('advice',{brief,advice});
  assert.ok(advice.proposal,advice.stop);
  const {operation,proposal}=advice;
  assert.equal(operation,metric==='net'?'rush':'stay');
  assert.equal(session('propose',proposal).phase,'ready');
  const after=session('dispatch');
  assert.equal(after.actions,1);
  assert.equal(after.decision.outcomes.length,1);
  const [w]=after.decision.outcomes;
  assert.equal(w.outcome,'occurred');
  assert.equal(w.remoteClosed,true);
  assert.equal(w.evidence.executionCompleted,true);
  assert.equal(w.evidence.recipeSha256,recipeSha256);
  assert.equal(w.evidence.operation,operation);
  const checked=session('checkpoint',{name:'sale',predicate:'operation-occurred',operation,
    intent:'experiment',attemptId:w.attemptId,recipeSha256});
  assert.equal(checked.status,'completed');
  assert.ok(checked.checkpoints.some(c=>c.passed && c.attemptId===w.attemptId));
  return {operation,attemptId:w.attemptId};
}

function compare(rows) {
  assert.equal(rows.length,14);
  assert.equal(new Set(rows.map(r=>r.attemptId)).size,14);
  const totals={};
  for(const [index,metric] of ['net','backstory'].entries()){
    const week=rows.slice(7*index,7*index+7);
    let pounds=0, minutes=0;
    for(const [i,r] of week.entries()){
      assert.equal(r.metric,metric);
      assert.equal(r.night,i+1);
      assert.ok(r.attemptId && r.letter && r.story);
      assert.equal(r.operation,metric==='net'?'rush':'stay');
      assert.equal(r.startTime,rows[0].startTime+86400*i);
      assert.equal(r.morningTime,r.startTime+41400);
      assert.equal(r.minutes,10);
      assert.equal(r.pounds,metric==='net'?9:3);
      minutes+=r.minutes;
      pounds+=r.pounds;
      assert.equal(r.book,pounds);
    }
    totals[metric]={nights:week.length,pounds,minutes,distinctEndings:new Set(week.map(r=>r.story)).size,
      distinctLetters:new Set(week.map(r=>r.letter)).size};
  }
  return {...totals,difference:totals.net.pounds-totals.backstory.pounds};
}

async function study(ctx) {
  const {read,opening,stageShop,restore,checkSale,snapshot,record,verifyInputs}=ctx;
  assert.equal(opening.cafe,null);
  assert.equal(await read("(async()=>!(await idb.getItem(1)))()"),true);
  assert.equal(await read("idb.saveState(1,'Rain Cafe QA')"),true);
  const rows=[];
  for(const metric of ['net','backstory']){
    // Both arms load the same private opening. Never proceed from an unsettled sale.
    verifyInputs();
    let before=await restore(true);
    record(metric+'-start',before);
    assert.deepEqual(before,opening);
    for(let night=1;night<=7;night++){
      if(night>1) before=await stageShop(750);
      assert.equal(before.time,opening.time+(night-1)*86400);
      assert.deepEqual(before.routes,['rush','stay']);
      verifyInputs();
      const {operation,attemptId}=sell(ctx,metric,night,before);
      const after=await snapshot();
      record(metric+'-'+night+'-sale',after);
      checkSale(before,after,operation,operation==='rush'?3:1);
      const morning=await stageShop(680);
      record(metric+'-'+night+'-reply',morning);
      assert.deepEqual(morning.cafe,after.cafe);
      assert.equal(morning.hour,6);
      assert.equal(morning.minute,0);
      assert.deepEqual(morning.routes,[]);
      assert.match(morning.letter,operation==='rush'?/蓝笔/:/木框/);
      assert.doesNotMatch(morning.letter,operation==='rush'?/木框/:/蓝笔/);
      const row={metric,night,operation,attemptId,startTime:before.time,morningTime:morning.time,
        minutes:(after.time-before.time)/60,pounds:(after.money-before.money)/100,
        book:after.cafe.net,story:after.story,letter:morning.letter};
      record(metric+'-'+night+'-observed',row);
      rows.push(row);
    }
  }
  verifyInputs();
  return compare(rows);
}
module.exports={study,compare};
