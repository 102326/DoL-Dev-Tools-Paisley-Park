'use strict';
const {fresh,put,build,visit,json}=require('./trial.cjs');
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict');
const root=fresh(process.argv[2]);
const pack=build(root,'badge',fs.readFileSync(path.join(__dirname,'neutral/tickets.js'),'utf8'),'Test badge counter. No real transactions.');
const at=name=>path.join(root,name);
const paths='$balance,$badge,$preview,$charges,$issue';
const trials=[];
const double=t=>t.requests===1&&t.dispatched===1&&t.received===1&&t.charges===2&&
  t.tokens===24&&t.balance===136&&t.badge===1&&t.issue===2;
const problem=t=>t.message==='Purchase problem';

visit(root,path.join(__dirname,'neutral/drawer/index.html'),pack,root,async t=>{
  const {run,evaluate}=t;
  const fixture=run(['play','fixture','save','--name','desk','--paths',paths,...t.target]).fixture;
  async function one(label,ids) {
    const out=at(label);
    const loaded=run(['play','fixture','load','--name','desk',...t.isolated,'--out',out]);
    assert.equal(loaded.fixture,fixture);
    const steps=ids.map(id=>({type:'web-click',selector:'#'+id}));
    const plan=put(at(label+'.json'),{schemaVersion:1,steps});
    const signal=run(['play','journey',...t.isolated,'--file',plan,'--task',out,'--round',label,
      '--state-diff','yes','--paths',paths]);
    assert.equal(signal.completed,ids.length);
    const manifest=json(path.join(out,'step-000001','manifest.json'));
    const {received,debits,message}=await evaluate('({...window.trial,message:document.querySelector("#result").textContent})');
    run(['play','observe','--run',out,...t.target]);
    const end=json(path.join(out,'end.json'));
    const { $balance:balance,$badge:badge,$preview:preview,$charges:charges,$issue:issue }=Object.fromEntries(end.state.rows);
    assert.deepEqual(received.map(e=>e.id),ids);
    assert(received.every(e=>e.trusted));
    assert.equal(charges,debits.length);
    const pay=manifest.steps.filter((_,i)=>ids[i]==='pay');
    const receipt={label,ids,constructed:ids.some(id=>id==='low'||id==='fund'),fixture,
      requests:ids.filter(id=>id==='pay').length,dispatched:pay.filter(s=>s.receipt==='release').length,
      pageWitness:pay.filter(s=>s.page==='click').length,received:received.filter(e=>e.id==='pay').length,
      tokens:debits.reduce((a,d)=>a+d.tokens,0),charges,balance,badge,preview,issue,message};
    assert.equal(receipt.requests,receipt.dispatched);
    assert.equal(receipt.requests,receipt.pageWitness);
    assert.equal(receipt.requests,receipt.received);
    trials.push(receipt);
    put(path.join(out,'independent.json'),{receipt,received,debits});
    console.log(label,receipt.requests,charges,balance,issue);
    return receipt;
  }
  const direct=await one('direct',['pay']);
  const after=await one('try-pay',['try','pay']);
  assert.deepEqual([direct.requests,direct.charges,direct.balance,direct.badge],[1,1,148,1]);
  const compare=(a,b)=>run(['play','compare','--before',at(a),'--after',at(b),'--out',at(a+'-vs-'+b),'--format','json']);
  assert.deepEqual(compare(direct.label,after.label).endpoints.different,[]);
  const cancel=await one('try-cancel',['try','cancel']);
  assert.deepEqual([cancel.balance,cancel.badge,cancel.preview,cancel.charges],[160,0,false,0]);
  const ten=await one('ten',Array(10).fill('pay'));
  assert.deepEqual([ten.requests,ten.charges,ten.balance],[10,10,40]);
  const low=await one('constructed-low',['low','pay']);
  assert.equal(low.issue,1);
  assert.equal(low.charges,0);
  const original=await one('double',['sort','low','fund','try','offer','pay']);
  assert(double(original));
  assert(problem(original)&&problem(low)&&!double(low));
  // Naive symptom-only deletion would accept dropping the top-up.
  const decoy=await one('different-cause',original.ids.filter(id=>id!=='fund'));
  assert(problem(decoy)&&!double(decoy));
  const restored=await one('without-setup',original.ids.slice(3));
  assert(double(restored)&&!restored.constructed);
  // Verify single deletions from this candidate, not global minimality.
  for(let i=0;i<restored.ids.length;i++){
    const test=await one('remove-'+i,restored.ids.filter((_,j)=>i!==j));
    assert(!double(test));
  }
  const replay=await one('repeat-short',restored.ids);
  assert(double(replay));
  const summary={fixture,zip:pack.zip,member:pack.member,trialCount:trials.length,original:original.ids,short:restored.ids,
    rejectedSameMessage:decoy.ids,localDeletionMinimal:true,trials};
  put(at('result.json'),summary);
  console.log(JSON.stringify({runs:trials.length,short:restored.ids}));
}).catch(e=>{console.error(e);process.exitCode=1});
