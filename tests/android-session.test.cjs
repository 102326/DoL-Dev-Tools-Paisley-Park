'use strict';
const {test}=require('node:test');
const {spawnSync}=require('node:child_process');
const fs=require('node:fs'),assert=require('node:assert/strict');
const {browser,options,run}=require('./owned-chrome.cjs');
const {open}=require('./session-client.cjs');
const cli=process.env.GE_ARCHIVE_CLI||require.resolve('../scripts/dol-dev.cjs');

test('Android session with synthetic ADB and desktop CDP reuses only its own binding and rejects APK, focus, user and PID drift',options,async t=>{
  const f=await browser(t,'<!doctype html><button onclick="hits++;setTimeout(()=>console.error(99),50)">Open</button><script>window.hits=0</script>');
  const port=new URL(f.record.target.endpoint).port;
  const nodeArgs=['--require',require.resolve('./fixtures/synthetic-adb.cjs')];
  const env={...process.env,DOL_ADB:f.file('unavailable'),GE_TEST_SYNTHETIC_ADB:JSON.stringify({dir:f.dir,port})};
  const target=['--target','android:offline-device/com.example.game','--target-id',f.record.target.targetId];
  const build=require('./fixtures/journey-app.json');
  const declaration=f.write('test-app.json',build);
  const args=[...target,'--test-environment','yes','--test-app',declaration,'--task',f.file('task')];
  const change=v=>fs.writeFileSync(f.file('condition'),v);
  const history=()=>JSON.parse(run(['play','history','--task',f.file('task')]).stdout);
  const invoke=(...command)=>spawnSync(process.execPath,[...nodeArgs,cli,...command],{env,encoding:'utf8',timeout:15000});
  const start=()=>open(f,fn=>t.after(fn),args,{nodeArgs,env});
  const commands=()=>fs.readFileSync(f.file('calls.txt'),'utf8').split('\n');
  const cleaned=()=>assert.equal(fs.existsSync(f.file('fake-forward')),false);
  const get=async a=>(await a.request({op:'look'})).controls[0].ref;
  const click=async (a,ref)=>a.request({op:'click',ref});
  change('ambiguous');
  assert.equal(invoke('play','session',...args).status,1);
  assert(!commands().some(s=>s.startsWith('forward tcp:')));
  cleaned();
  change('good');
  const a=await start();
  assert.equal(a.hello.host,'android');
  const success=await click(a,await get(a));
  assert.equal(success.page,'click',JSON.stringify(success));
  const late=await a.request({op:'events',waitMs:300});
  assert.equal([...success.events,...late.events].filter(e=>e.kind==='console.error').length,1);
  assert.equal(await f.evaluate('hits'),1);
  assert.equal(history().document,a.hello.document);
  assert.equal(history().apk,'a'.repeat(64));
  assert.equal(history().chromeBinding,null);
  const ref=await get(a);
  change('updated');
  const rejected=await click(a,ref);
  assert.equal(rejected.ok,false);
  assert.equal(rejected.dispatch,'not-started',JSON.stringify(rejected));
  assert.equal(await f.evaluate('hits'),1);
  await a.request({op:'close'});
  assert.equal((await a.done)[0],0);
  cleaned();
  assert.equal(commands().filter(c=>c.startsWith('forward tcp:')).length,1);
  change('good');
  const inspect=()=>invoke('play','history','--task',f.file('task'),'--segment','1','--current','yes',
    ...target,'--test-app',declaration);
  const after=inspect();
  assert.equal(after.status,0,after.stderr);
  assert.equal(JSON.parse(after.stdout).documentNow,'matched-at-observation');
  cleaned();
  // Same CDP target, PID and URL. A valid historical task cannot vouch for a different APK.
  for(const condition of ['updated','other-user']){
    change(condition);
    const mismatch=inspect();
    assert.equal(mismatch.status,1,'never reuse the old document after '+condition);
    assert.match(mismatch.stderr,/TEST_APP_CHANGED/);
    assert.doesNotMatch(mismatch.stdout,/matched-at-observation/);
    cleaned();
  }
  for(const condition of ['lost-focus','replaced','other-user']){
    change('good');
    const fresh=await start();
    const current=await get(fresh);
    change(condition);
    const reply=await click(fresh,current);
    assert.equal(reply.ok,false);
    assert.equal(reply.automaticReplay,false);
    assert.equal(await f.evaluate('hits'),1);
    if(!reply.closing)await fresh.request({op:'close'});
    assert.equal((await fresh.done)[0],reply.closing?1:0);
    cleaned();
  }
  change('good');
  const held=await start();
  const finalRef=await get(held);
  // Even a new matching declaration cannot retarget an existing live session or task segment.
  fs.writeFileSync(declaration,JSON.stringify({...build,apkSha256:'b'.repeat(64)}));
  change('updated');
  const swapped=await click(held,finalRef);
  assert.equal(swapped.ok,false);
  assert.equal(swapped.closing,true);
  assert.equal((await held.done)[0],1);
  const mismatch=inspect();
  assert.equal(mismatch.status,1);
  assert.match(mismatch.stderr,/TEST_APP_CHANGED/);
  assert.equal(await f.evaluate('hits'),1);
  cleaned();
  assert.equal(commands().filter(s=>s==='forward --remove tcp:'+port).length,6);
  assert(!commands().some(s=>s.startsWith('shell input')));
});
