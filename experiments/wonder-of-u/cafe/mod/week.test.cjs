'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {compare}=require('./week.cjs');
const {operations}=require('./week-recipe.cjs');

test('only the expected opening is eligible and each sale needs matching entry, time, money and book',()=>{
  const before={time:86400+66600,minute:1110,money:500,shifts:0,cups:0,net:0,last:null,routes:'rush,stay',closed:''};
  const inputs={time:before.time,money:500,shifts:0};
  for(const op of operations) {
    assert.equal(op.quote(before,inputs),0);
    for(const change of [{time:before.time+60},{money:400},{shifts:1},{last:1},{routes:'rush'},{closed:'打烊'}])
      assert.equal(op.quote({...before,...change},inputs),null);
    const cups=op.id==='rush'?3:1;
    const after={time:before.time+600,money:500+300*cups,shifts:1,cups,net:3*cups,last:1,
      route:op.id,routes:'',closed:'今晚售出 '+cups+' 杯，净赚 £'+3*cups+'。'};
    assert.deepEqual(op.outcome(before,after),{occurred:true,spent:0});
    for(const change of [{route:'other'},{time:before.time},{money:500},{cups:0},{shifts:0},
      {net:0},{last:0},{closed:''},{routes:'rush,stay'}])
      assert.equal(op.outcome(before,{...after,...change}).occurred,false);
  }
});

test('no extrapolation, mixed days or double-counted receipts in a seven-night comparison',()=>{
  const rows=['net','backstory'].flatMap((metric,index)=>Array.from({length:7},(_,i)=>{
    const pounds=index?3:9;
    return {metric,night:i+1,operation:index?'stay':'rush',pounds,minutes:10,book:(i+1)*pounds,
      startTime:i*86400,morningTime:i*86400+41400,attemptId:metric+i,story:'closing',
      letter:index && i>0?'a different letter':'a letter'};
  }));
  const report=compare(rows);
  assert.equal(report.difference,42);
  assert.equal(report.net.distinctLetters,1);
  assert.equal(report.backstory.distinctLetters,2);
  assert.throws(()=>compare(rows.slice(0,-1)));
  for(const patch of [{night:6},{startTime:1},{attemptId:'net1'},{letter:''},{minutes:20},
      {morningTime:1},{book:19},{pounds:6},{metric:'net'},{operation:'rush'}]){
    const bad=structuredClone(rows);
    Object.assign(bad[7],patch);
    assert.throws(()=>compare(bad));
  }
});
