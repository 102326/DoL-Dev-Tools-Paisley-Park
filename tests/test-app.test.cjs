'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const {createHash} = require('node:crypto');
const {spawnSync} = require('node:child_process');
const {run,json} = require('./owned-chrome.cjs');
const gate = require('../scripts/lib/test-app.cjs');
const cli = process.env.GE_ARCHIVE_CLI || require.resolve('../scripts/dol-dev.cjs');
const file = require.resolve('./fixtures/test-app.json');
const options = {package:'com.example.game',serial:'selected','test-app':file};
const apk = '/data/app/~~a1-B==/com.example.game-ab_c=/base.apk';
test('declaration hashes a reviewed local build, never trusts the connected app as its own reference', t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'ge-declare-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const source=path.join(dir,'neutral.apk'), out=path.join(dir,'selected.json');
  fs.writeFileSync(source,'synthetic bytes only');
  const args=['host','test-app','--target','android:PRIVATE_SERIAL/com.example.test','--user','0','--apk',source,'--out',out];
  assert.match(run(args,1).stderr,/TEST_BUILD_INVALID/);
  args.push('--dedicated-test-app','yes');
  const result=run(args);
  assert.equal(JSON.parse(result.stdout).installed,'not-checked');
  assert.equal(json(out).apkSha256,createHash('sha256').update(fs.readFileSync(source)).digest('hex'));
  assert.doesNotMatch(result.stdout,/PRIVATE_SERIAL|neutral.apk/);
  assert.match(run(args,1).stderr,/OUTPUT_EXISTS/);
});
test('verify exact Android user, monolithic APK path and bytes, refuse late user switch and split installs',async()=>{
  const good='a'.repeat(64)+'  '+apk;
  for (const [user,location,proof,expected] of [
    ['10','package:'+apk,good,null],
    ['10','package:'+apk+'\npackage:/data/app/other.apk',good,'TEST_APP_UNVERIFIED'],
    ['10','package:'+apk+'; echo',good,'TEST_APP_UNVERIFIED'],
    ['10','package:'+apk,good.replace('base.apk','other.apk'),'TEST_APP_UNVERIFIED'],
    ['10','package:'+apk,'b'.repeat(64)+'  '+apk,'TEST_APP_CHANGED'],
    ['10','package:'+apk,'','TEST_APP_UNVERIFIED'],
    ['11','package:'+apk,good,'TEST_APP_CHANGED'],
  ]){
    let userReads=0;
    const adb=async(...args)=>{
      const q=args.join(' ');
      if(q==='shell am get-current-user')return Buffer.from(userReads++?user:'10');
      if(q==='shell pm path --user 10 com.example.game')return Buffer.from(location);
      assert.equal(q,'shell sha256sum '+apk);
      return Buffer.from(proof);
    };
    if(expected)await assert.rejects(gate.verify(options,adb),{code:expected});
    else assert.equal((await gate.verify(options,adb)).dedicatedTestApp,true);
  }
  for(const field of ['package','serial']){
    await assert.rejects(gate.verify({...options,[field]:'unrelated'},async()=>assert.fail('device contacted')),{code:'TEST_APP_REQUIRED'});
  }
});
test('a sole PID must belong to this package in the declared Android user', async () => {
  const lookup = (list, rows) => gate.verifyProcess(async(...args)=>Buffer.from(args[1]==='pm'?list:rows),'com.example.game','10','321');
  const packages='package:com.example.game.demo uid:399\npackage:com.example.game uid:1010101';
  await lookup(packages,' UID  PID\n 1010101   321\n');
  await assert.rejects(lookup(packages,'UID PID\n10101 321'),{code:'TEST_APP_CHANGED'});
  await assert.rejects(lookup(packages,'UID PID\n1010101 322'),{code:'TEST_APP_CHANGED'});
  await assert.rejects(lookup(packages,'UID PID\n'),{code:'TEST_APP_UNVERIFIED'});
  await assert.rejects(lookup(packages.split('\n')[0],'UID PID\n399 321'),{code:'TEST_APP_UNVERIFIED'});
});

test('CLI refuses missing test identity before ADB, mutation, artifact creation or replay',t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'ge-no-device-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const out=path.join(dir,'out'), action=path.join(dir,'step.json'), css=path.join(dir,'style.css');
  fs.writeFileSync(action,'{"type":"tap","x":1,"y":1}');
  fs.writeFileSync(css,'button {color: red}');
  const target=['--target','android:PRIVATE/com.example.test','--target-id','page'];
  for(const command of [
    ['play','action','--file',action,'--out',out,'--test-environment','yes'],
    ['play','session','--test-environment','yes','--task',out],
    ['play','fixture','save','--name','start','--test-environment','yes'],
    ['inject','--css',css,'--test-environment','yes','--out',out],
    ['play','record','--scope','body','--out',out],
    ['star','watch','--test-environment','yes','--out',out],
    ['audit','--mode','timeline','--observer-instrumentation','yes','--out',out]
  ]){
    const r=spawnSync(process.execPath,[cli,...command,...target],{encoding:'utf8',cwd:dir,env:{...process.env,GE_TEST_APP:'',DOL_ADB:path.join(dir,'unavailable')}});
    assert.equal(r.status,1);
    assert.match(r.stderr,/TEST_APP_REQUIRED/,command[0]+' '+r.stderr);
    assert.doesNotMatch(r.stderr,/PRIVATE|unavailable/);
    assert.equal(fs.existsSync(out),false);
  }
});
