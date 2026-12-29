'use strict';
// GE_ARCHIVE_CLI may select the fixed 8.5 baseline. Only kill our child.
const {test}=require('node:test');
const {browser,options,background,json}=require('../../tests/owned-chrome.cjs');
const fs=require('node:fs');
const assert=require('node:assert/strict');
const {setTimeout:pause}=require('node:timers/promises');
test('kill a CLI Journey while a selector is still pending',options,async t=>{
  const page=await browser(t,'<!doctype html><div id="start"></div>');
  const plan=page.write('wait.json',{schemaVersion:1,steps:[
    {type:'wait',selector:'#start',condition:'visible',timeoutMs:2000},
    {type:'wait',selector:'#later',condition:'exists',timeoutMs:10000}]});
  // Existing node with no visible size would be a failed precondition.
  await page.evaluate("document.getElementById('start').textContent='Start'");
  const manifest=page.file('run','manifest.json');
  const runner=background(['play','journey',...page.isolated,'--file',plan,'--out',page.file('run')]);
  try {
    const begin=Date.now();
    while(Date.now()-begin<8000 && (!fs.existsSync(manifest)||json(manifest).steps.length!==2))await pause(10);
    assert.equal(json(manifest).steps[0].status,'completed');
    assert.equal(json(manifest).steps[1].captureEnd,undefined);
  } finally {
    runner.child.kill('SIGKILL');
    await runner.exit;
  }
  const report=json(manifest);
  const snapshot={version:report.toolVersion,manifest:report.status,first:report.steps[0].status,second:report.steps[1].status,ended:!!report.steps[1].captureEnd};
  t.diagnostic(JSON.stringify(snapshot));
  const baseline=report.toolVersion==='8.5.0';
  assert.equal(snapshot.second,baseline?'failed':'in-progress');
  assert.equal(snapshot.manifest,baseline?'failed':'in-progress');
  assert.equal(snapshot.ended,false);
});
