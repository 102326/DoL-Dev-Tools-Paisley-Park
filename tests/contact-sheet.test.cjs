'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {browser,options,run,json}=require('./owned-chrome.cjs');
const cmd=['audit','--mode','contact-sheet'];
test('sheet plan is offline and actual overrides need an isolated, exclusive target',t=>{
  const base=fs.mkdtempSync(path.join(os.tmpdir(),'ge-sheet-plan-'));
  t.after(()=>fs.rmSync(base,{recursive:true,force:true}));
  const plan=path.join(base,'plan'),out=path.join(base,'run');
  run([...cmd,'--plan','--out',plan]);
  const report=json(path.join(plan,'manifest.json'));
  assert.equal(report.status,'planned');
  assert.deepEqual(report.profiles.map(p=>p.name),['phone','tablet','desktop']);
  assert.deepEqual(report.fontScales,[100,120,150]);
  for(const args of [['--target','chrome:PRIVATE'],['--test-environment','yes','--target','chrome:PRIVATE'],
    ['--test-environment','yes','--exclusive-metrics','yes','--endpoint','http://127.0.0.1:1'],
    ['--test-environment','yes','--exclusive-metrics','yes','--target','android:TEST/com.example.app']]){
    const r=run([...cmd,...args,'--out',out],1);
    assert.match(r.stderr,/TEST_ONLY|INVALID_CLI_ARGUMENTS|INVALID_TARGET/);assert.doesNotMatch(r.stderr,/PRIVATE/);
    assert.equal(fs.existsSync(out),false);
  }
});
test('sheet has nine real CSS samples, renders a single bounded PNG and restores the original document',options,async t=>{
  const {run,file,isolated,evaluate}=await browser(t,fs.readFileSync(path.resolve(__dirname,'../examples/workshop/panel.html'),'utf8'));
  const read=()=>evaluate('[innerWidth,innerHeight,devicePixelRatio,getComputedStyle(document.documentElement).fontSize,document.querySelectorAll("[data-ge-preview]").length]');
  const old=await read();
  run([...cmd,...isolated,'--exclusive-metrics','yes','--out',file('grid')]);
  assert.deepEqual(await read(),old);
  const result=json(file('grid','manifest.json'));
  assert.equal(result.status,'complete');
  assert.equal(result.observedViewportRestored,true);
  assert.equal(result.cleanup[0].status,'acknowledged');
  assert.equal(result.sheet.filename,'contact-sheet.png');
  const png=fs.readFileSync(file('grid','contact-sheet.png'));
  assert.equal(require('node:crypto').createHash('sha256').update(png).digest('hex'),result.sheet.sha256);
  assert.equal(png.readUInt32BE(16),result.sheet.width);
  assert.equal(png.readUInt32BE(20),result.sheet.height);
  assert.ok(result.sheet.width>1800&&result.sheet.height>1700);
  for(const p of result.profiles){
    assert.deepEqual(p.samples.map(r=>r.percent),[100,120,150]);
    for(const r of p.samples){
      assert.equal(r.status,'complete');assert.equal(r.width,p.width);assert.equal(r.height,p.height);
      assert.ok(Math.abs(r.rootPx-16*r.percent/100)<0.05);
      assert.equal(r.cleanup,r.percent===100?'none':'restored');
      const shot=fs.readFileSync(file('grid',r.filename));
      assert.deepEqual([shot.readUInt32BE(16),shot.readUInt32BE(20)],[p.width,p.height]);
      assert.equal(require('node:crypto').createHash('sha256').update(shot).digest('hex'),r.sha256);
    }
  }
});
test('an unchangeable inline root size is partial, leaves the baseline intact and cannot produce a misleading sheet',options,async t=>{
  const {run,file,isolated,evaluate}=await browser(t,'<!doctype html><html style="font-size:17px!important"><body>Fixed size</body></html>');
  const before=await evaluate('[innerWidth,innerHeight]');
  const r=run([...cmd,...isolated,'--exclusive-metrics','yes','--out',file('partial')],1);
  assert.match(r.stderr,/SHEET_SCALE/);
  const result=json(file('partial','manifest.json'));
  assert.equal(result.status,'partial');assert.equal(result.profiles.length,1);
  assert.equal(result.profiles[0].samples[1].cleanup,'restored');
  assert.equal(fs.existsSync(file('partial','contact-sheet.png')),false);
  assert.deepEqual(await evaluate('[innerWidth,innerHeight]'),before);
  assert.equal(await evaluate('document.querySelectorAll("[data-ge-preview]").length'),0);
});
