'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {spawnSync}=require('node:child_process'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const cli=require.resolve('../scripts/dol-dev.cjs');
function run(...args){return spawnSync(process.execPath,[cli,...args],{encoding:'utf8',timeout:15000})}
function root(t){const dir=fs.mkdtempSync(path.join(os.tmpdir(),'ge-cli-81-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));return name=>path.join(dir,name)}
test('task groups are discoverable, legacy commands cannot dispatch',()=>{
  const overview=run('--help');
  assert.equal(overview.status,0);
  for(const group of ['host','doctor','install','evidence','snapshot','diff','audit','project','play','source','star','inject']){
    assert.match(overview.stdout,new RegExp('\\b'+group+'\\b'));
    const result=run(group,'--help');assert.equal(result.status,0,group+' '+result.stderr);
  }
  for(const [group,sub] of [['play','SELECTOR'],['host','visible'],['evidence','layout'],['project','status-extra']]){
    assert.equal(run(group,sub,'--help').status,1);
  }
  for(const name of ['game-open-wardrobe','game-session','game-goal-start','support','known-good','issue-report','dev-receipt','pc-action','pc-start','animation-frames','network-scenario','dom-snapshot','dom-diff','perf']){
    assert.equal(run(name,'--help').status,1,name);
  }
});
test('diff reads the inner contract, distinguishes CSS from DOM and protects previous results',t=>{
  const p=root(t);
  const dom={schemaVersion:1,source:'DOM',nodes:[{address:'0',tag:'div'}],truncated:false};
  const css={schemaVersion:1,source:'CSS',nodes:[],truncated:false};
  for(const [file,value] of [['x',dom],['y',{data:dom}],['css',css],['bad',{...dom,source:'PRIVATE_INPUT'}]])fs.writeFileSync(p(file),JSON.stringify(value));
  for(const name of ['x','css']){
    const output=p(name+'.dir');
    const result=run('diff',p(name),name==='x'?p('y'):p('css'),'--out',output);
    assert.equal(result.status,0,result.stderr);
    const diff=JSON.parse(fs.readFileSync(path.join(output,'diff.json')));
    assert.match(diff.source,name==='x'?/dom/i:/css/i);
    assert.equal(run('diff',p(name),p(name),'--out',output).status,1);
  }
  for(const name of ['css','bad']){
    const result=run('diff',p('x'),p(name),'--out',p('rejected'));
    assert.equal(result.status,1);assert.match(result.stderr,/DIFF_INPUT_MISMATCH/);assert.doesNotMatch(result.stderr,/PRIVATE_INPUT/);
    assert.equal(fs.existsSync(p('rejected')),false);
  }
});
test('conflicting, incomplete and duplicate selectors fail before output or device I/O',t=>{
  const p=root(t);
  for(const args of [
    ['play','observe','--target','android:PRIVATE','--package','com.test'],
    ['snapshot','--only','css,css','--target','android:PRIVATE/com.test'],
    ['snapshot','--only','dom','--target','chrome:PRIVATE','--endpoint','http://127.0.0.1:1'],
    ['evidence','--profile','logcat','--profile','performance','--target','android:PRIVATE/com.test'],
    ['evidence','--target','chrome:PRIVATE','--serial','PRIVATE'],
    ['evidence','--include','dom,unknown','--target','android:PRIVATE/com.test'],
    ['host','pages','--target','chrome:PRIVATE','--host-file','PRIVATE'],
    ['audit','--mode','leak','--target','android:PRIVATE/com.test','--target','chrome:PRIVATE']
  ]){
    const r=run(...args,'--out',p('not-created'));
    assert.equal(r.status,1);assert.match(r.stderr,/INVALID_CLI_ARGUMENTS|INVALID_TARGET|INVALID_SELECTION/);
    assert.doesNotMatch(r.stderr,/PRIVATE/);assert.equal(fs.existsSync(p('not-created')),false);
  }
});
test('play action supports plan-only with an explicit Android network serial',t=>{
  const p=root(t);
  fs.writeFileSync(p('action.json'),JSON.stringify({type:'web-click',selector:'#confirm'}));
  const result=run('play','action','--target','android:127.0.0.1:5555/com.example.test','--file',p('action.json'),'--out',p('plan'),'--plan');
  assert.equal(result.status,0,result.stderr);assert.match(result.stdout,/planned/i);
});
