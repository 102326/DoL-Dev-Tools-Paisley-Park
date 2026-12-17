'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {run}=require('./owned-chrome.cjs');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
test('star rejects missing authority, unknown preferences and malformed capsule data before connection',t=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'ge-star-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const out=path.join(root,'output'),input=path.join(root,'private_path');
  fs.writeFileSync(input,'{"version":1,"content":"private_data"}');
  assert.match(run(['star','jump','--help']).stdout,/--capsule/);
  const testOnly=['--test-environment','yes'];
  for(const [cmd,code] of [
    [['freeze'],'TEST_ONLY'],[['jump'],'TEST_ONLY'],
    [['freeze',...testOnly,'--prefs','fontScale,fontScale'],'CAPSULE_PREFERENCES'],
    [['freeze',...testOnly,'--prefs','__proto__'],'CAPSULE_PREFERENCES'],
    [['jump',...testOnly,'--capsule',input],'CAPSULE_INPUT'],
    [['jump',...testOnly,'--capsule',root],'CAPSULE_INPUT']
  ]){
    const result=run(['star',...cmd,'--out',out],1);
    assert.match(result.stderr,new RegExp(code));
    assert.doesNotMatch(result.stderr,/private_path|private_data/);
    assert.equal(fs.existsSync(out),false);
  }
});
