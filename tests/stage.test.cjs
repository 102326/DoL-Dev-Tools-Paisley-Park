'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),path=require('node:path'),os=require('node:os'),fs=require('node:fs');
const {run,json,example}=require('./owned-chrome.cjs');
test('plain JSON plan is offline, constrained to scalar path edits and a single destination',t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'stage-plan-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const file=path.join(dir,'input.json'),out=path.join(dir,'plan');
  const help=run(['star','--help']).stdout;
  const offline=help.split('\n').find(line=>line.includes('star stage --plan'));
  assert.ok(offline&&!offline.includes('--target')&&!offline.includes('--test-environment'));
  const cmd=['star','stage','--file',file,'--out',out,'--plan'];
  for(const recipe of [
    {passage:''},{passage:'A',eval:'PRIVATE'},{passage:'A',set:[]},{passage:'A',set:{'$x[1]':{nested:'PRIVATE'}}},
    {passage:'A',set:{'$authToken':'PRIVATE'}},{passage:'A',set:{'$x':true,'$x.y':true}},
    {passage:'A',set:{'$x.__proto__.p':1}},{passage:'A',expect:{'$x()':1}},{passage:'A',set:{'$y':null}},
    {passage:'A',expect:{'$password':'PRIVATE'}},{passage:'A',set:{'$name':'a'.repeat(200)}}
  ]){
    fs.writeFileSync(file,JSON.stringify(recipe));
    const r=run(cmd,1);assert.match(r.stderr,/STAGE_RECIPE/);assert.doesNotMatch(r.stderr,/PRIVATE/);
    assert.equal(fs.existsSync(out),false);
  }
  fs.writeFileSync(file,JSON.stringify({passage:'Harbor',set:{'$a.b[0]':12},expect:{'$a.b[0]':13}}));
  run(cmd);
  const report=json(path.join(out,'manifest.json'));
  assert.equal(report.status,'planned');assert.equal(report.assignments,1);assert.equal(report.checks,1);
  assert.doesNotMatch(JSON.stringify(report),/Harbor|\.b\[/);
  assert.match(run(cmd,1).stderr,/OUTPUT_EXISTS/);
  assert.match(run(['star','stage','--file',example('station.json'),'--target','chrome:PRIVATE','--out',path.join(dir,'no')],1).stderr,/TEST_ONLY/);
});
