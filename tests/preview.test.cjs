'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const os=require('node:os'),fs=require('node:fs'),path=require('node:path');
const {run}=require('./owned-chrome.cjs');
test('preview options and reviewed local assets are checked before connecting or writing',t=>{
 assert.match(run(['inject','--help']).stdout,/--revert/);
 const base=fs.mkdtempSync(path.join(os.tmpdir(),'ge-preview-'));
 t.after(()=>fs.rmSync(base,{recursive:true,force:true}));
 const file=key=>path.join(base,'PRIVATE-'+key);
 const css=file('blocked.css');
 fs.writeFileSync(css,'@import "PRIVATE_EXTERNAL";');
 const yes=['--test-environment','yes'],target=['--target','chrome:'+file('invalid-host')];
 for(const args of [[...target,'--css',css],[...yes,...target,'--css',css],[...yes,...target,'--revert',base,'--css',css],
   [...yes,'--endpoint','http://127.0.0.1:1','--css',css],[...yes,...target,'--asset',css],[...yes,...target,'--css',css,'--token','PRIVATE']]){
   const r=run(['inject',...args,'--out',file('out')],1);
   assert.match(r.stderr,args.includes('--endpoint')?/INVALID_CLI_ARGUMENTS/:args.includes('--test-environment')?/PATCH_INPUT/:/TEST_ONLY/);
   assert.doesNotMatch(r.stderr,/PRIVATE|COMMAND_FAILED|PC_INPUT_INVALID/);
   assert.equal(fs.existsSync(file('out')),false);
 }
});
test('loss after dispatch keeps intent and never repeats a patch; a failed screenshot can remove only the owned style',async t=>{
  const pages=require('../scripts/lib/bound-page.cjs'),preview=require('../scripts/lib/preview.cjs');
  const base=fs.mkdtempSync(path.join(os.tmpdir(),'ge-patch-failure-'));
  t.after(()=>fs.rmSync(base,{recursive:true,force:true}));
  const css=path.join(base,'input.css');fs.writeFileSync(css,'button{color:red}');
  const png='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
  const real=pages.use;t.after(()=>{pages.use=real});
  for(const step of ['after-dispatch','after-ack','lost-cleanup']){
    const out=path.join(base,step);
    let shots=0,calls=0;
    pages.use=async(_,apply)=>apply({
      documentHash:'a'.repeat(64),host:'chrome',
      async send(){if(++shots===2)throw Error('capture interrupted');return {data:png}},
      async evaluate(expression){
        calls++;
        assert.ok(fs.existsSync(path.join(out,'intent.json')));
        if(step==='after-dispatch')throw Error('unknown');
        if(calls===1)return 'present';
        assert.match(expression,/"revert"/);
        return step==='lost-cleanup'?'conflict':'removed';
      }
    });
    await assert.rejects(preview.run({'test-environment':'yes',out,css}));
    const m=JSON.parse(fs.readFileSync(path.join(out,'manifest.json')));
    assert.equal(m.status,step==='after-dispatch'?'dispatch-unknown':'capture-incomplete');
    assert.equal(m.cleanup,step==='after-dispatch'?'not-requested':step==='lost-cleanup'?'unknown':'reverted');
    assert.equal(calls,step==='after-dispatch'?1:2);
    assert.equal(fs.existsSync(path.join(out,'compare.html')),false);
  }
});

test('continuous preview requires an explicit Chrome session, reviewed input and a bounded duration',()=>{
  assert.match(run(['inject','--help']).stdout,/--watch SECONDS/);
  const chrome=['--target','chrome:PRIVATE_HOST','--css','PRIVATE_CSS'];
  for(const args of [[...chrome,'--watch','0'],[...chrome,'--watch','3601'],[...chrome,'--watch','0.5'],
    ['--target','android:sample/org.demo.test','--target-id','TEST','--css','PRIVATE_CSS','--watch','2'],
    ['--target','chrome:PRIVATE_HOST','--revert','PRIVATE_BASE','--watch','2']]){
    const result=run(['inject','--test-environment','yes',...args,'--out','PRIVATE_UNUSED_TARGET'],1);
    assert.match(result.stderr,/PATCH_WATCH/);
    assert.doesNotMatch(result.stderr,/PRIVATE|COMMAND_FAILED|PC_INPUT_INVALID/);
  }
});
