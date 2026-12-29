'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {execFileSync} = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const {options,background,run,port} = require('./owned-chrome.cjs');
function context(t) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'ge-delivery-')));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true,maxRetries:5}));
  const file = (...p)=>path.join(root,...p);
  const write = (name,bytes)=>fs.writeFileSync(file(name),typeof bytes === 'string'?bytes:JSON.stringify(bytes));
  const plan = {schemaVersion:1,files:['entry.js','ui/图片.txt'],notes:'README.md',scriptPath:'/entry.js',scriptMember:'entry.js'};
  fs.mkdirSync(file('ui'));
  write('ge.json',plan);
  write('entry.js','document.body.dataset.result="甲";');
  write('ui/图片.txt','neutral');
  write('README.md','Rebuild with project pack. Use an empty test profile.');
  write('.env','not part of delivery');
  const invoke=(args,code=0)=>run(['project',...args],code,root);
  const pack=(out='one',code=0,args=[])=>invoke(['pack','--file','ge.json','--out',out,...args],code);
  const verify=(from='one',code=0,args=[])=>invoke(['verify','--from',from,...args],code);
  return {file,write,plan,pack,verify,invoke};
}
test('portable delivery works outside Git, rebuilds after relocation and refuses incomplete or drifting work', t=>{
  const {file,write,pack,verify,invoke}=context(t);
  const original=JSON.parse(pack().stdout);
  assert.equal(original.members,2);
  assert.equal(original.behavior,'not-checked');
  assert.match(pack('one',1).stderr,/DELIVERY_OUTPUT/);
  assert.deepEqual(fs.readdirSync(file('one','source')).sort(),['README.md','entry.js','ge.json','ui']);
  fs.renameSync(file('one'),file('moved'));
  const check=JSON.parse(verify('moved').stdout);
  assert.equal(check.source,'matched');
  assert.equal(check.load,'not-checked');
  const rebuilt=JSON.parse(invoke(['pack','--file','moved/source/ge.json','--out','two']).stdout);
  assert.equal(rebuilt.sha256,original.sha256);
  write('two/source/README.md','different');
  assert.equal(JSON.parse(verify('two',2).stdout).source,'changed');
  write('moved/source/entry.js','not the archive');
  assert.equal(JSON.parse(verify('moved',2).stdout).source,'changed');
  fs.mkdirSync(file('interrupted'));
  assert.match(verify('interrupted',1).stderr,/delivery.json/);
});
test('handoff carries reviewed checks outside mod.zip and identifies the actual previous source, without running anything', t=>{
  const {file,write,plan,pack,verify,invoke}=context(t);
  const before=JSON.parse(pack('initial').stdout);
  write('review.cjs',"require('node:fs').writeFileSync('was-run','bad')");
  write('ge.json',{...plan,checks:['review.cjs','ui/data.json']});
  write('ui/data.json',{expected:'甲'});
  const args=['--previous','initial'];
  const result=JSON.parse(pack('today',0,args).stdout);
  assert.equal(result.sha256,before.sha256);
  assert.deepEqual(result.checks,['source/review.cjs','source/ui/data.json']);
  assert.equal(result.previous.sha256,before.sha256);
  assert.equal(result.previous.status,'matched');
  assert.equal(result.members,2);
  assert.equal(fs.readFileSync(file('today','source','review.cjs'),'utf8'),fs.readFileSync(file('review.cjs'),'utf8'));
  assert.equal(fs.readFileSync(file('today','delivery.json'),'utf8').includes(file()),false);
  fs.renameSync(file('initial'),file('old copy'));
  fs.renameSync(file('today'),file('new copy'));
  const check=JSON.parse(verify('new copy').stdout);
  assert.equal(check.previous.status,'not-checked');
  assert.equal(check.notes,'source/README.md');
  assert.deepEqual(check.checks,result.checks);
  assert.equal(JSON.parse(verify('new copy',0,['--previous','old copy']).stdout).previous.status,'matched');
  const rebuilt=JSON.parse(invoke(['pack','--file','new copy/source/ge.json','--out','again']).stdout);
  assert.equal(rebuilt.sha256,before.sha256);
  assert.deepEqual(rebuilt.checks,result.checks);
  assert.equal(JSON.parse(verify('new copy',2,['--previous','again']).stdout).previous.status,'mismatch');
  assert.equal(JSON.parse(verify('again',2,['--previous','old copy']).stdout).previous.status,'undeclared');
  assert.equal(fs.existsSync(file('was-run')),false);
  write('new copy/source/review.cjs','drift');
  const drift=JSON.parse(verify('new copy',2).stdout);
  assert.equal(drift.source,'changed');
  assert.equal(drift.artifact,'matched');
  assert.equal(drift.checks,undefined);
  assert.match(pack('bad',1,['--previous','new copy']).stderr,/previous/);
  assert.equal(fs.existsSync(file('bad')),false);
});
test('source-only checks have the same portability and isolation rules as other inputs', t=>{
  const {file,write,plan,pack}=context(t);
  for(const checks of [true,null,'a.js',['../private'],['.env'],['entry.js'],['Readme.MD'],['private.log'],['check.js','CHECK.JS'],['x','x/y']]){
    write('ge.json',{...plan,checks});
    const error=pack('invalid',1).stderr;
    assert.match(error,/DELIVERY_INVALID/);
    assert.ok(!error.includes('private.log')&&!error.includes(file()));
    assert.equal(fs.existsSync(file('invalid')),false);
  }
  write('ge.json',{...plan,checks:['lost.js']});
  assert.match(pack('lost',1).stderr,/DELIVERY_SOURCE/);
  assert.equal(fs.existsSync(file('lost','delivery.json')),false);
});
test('reject nonportable, unreviewed paths and symlink inputs without exposing the private name',t=>{
  const {file,write,plan,pack}=context(t);
  for(const name of ['../private','.env','C:private','CON.txt','node_modules/x','private.log','a/.git/x','ENTRY.js','NUL ']){
    write('ge.json',{...plan,files:[...plan.files,name]});
    const error=pack('invalid',1).stderr;
    assert.match(error,/DELIVERY_INVALID/);
    assert.ok(!error.includes('private.log')&&!error.includes(file()));
  }
  if(process.platform!=='win32'){
    fs.symlinkSync(file('.env'),file('alias'));
    write('ge.json',{...plan,files:[...plan.files,'alias']});
    assert.match(pack('links',1).stderr,/DELIVERY_SOURCE/);
    assert.equal(fs.existsSync(file('links','delivery.json')),false);
  }
});
test('reuse a compiled receipt only while source and ZIP match, without re-running the builder', t=>{
  const {file,write,plan,pack,verify,invoke}=context(t);
  const git=(...args)=>execFileSync('git',args,{cwd:file(),stdio:'pipe'});
  git('init','-q');
  git('-c','user.name=Test','-c','user.email=test@example.org','commit','--allow-empty','-qm','fixture');
  const python=process.env.DOL_PYTHON || (process.platform==='win32'?'python':'python3');
  write('build.cjs',[
    "require('node:child_process').execFileSync(process.argv[2],['-c',",
    '"import zipfile;zipfile.ZipFile(\'compiled.zip\',\'x\').write(\'entry.js\')"]);',
    'console.log(JSON.stringify({inputs:["entry.js"]}));'
  ].join('\n'));
  const recipe={schemaVersion:1,root:file(),driver:file('build.cjs'),inputs:['entry.js'],python,args:[python],
    artifact:file('compiled.zip'),scriptMember:'entry.js',scriptPath:'/entry.js',transformation:'utf8'};
  write('recipe.json',recipe);
  const args=['--recipe',file('recipe.json'),'--receipt',file('receipt')];
  invoke(['build',...args]);
  write('review.mjs','throw Error("do not run on pack")');
  write('ge.json',{...plan,build:'receipt',files:['entry.js','build.cjs'],checks:['review.mjs']});
  pack('one',0,args);
  assert.equal(JSON.parse(verify().stdout).artifact,'matched');
  assert.deepEqual(JSON.parse(verify().stdout).checks,['source/review.mjs']);
  assert.equal(fs.readFileSync(file('one','delivery.json'),'utf8').includes(file()),false);
  write('entry.js','changed');
  assert.match(pack('stale',1,args).stderr,/receipt/);
  fs.copyFileSync(file('one/source/entry.js'),file('entry.js'));
  write('compiled.zip','replaced');
  assert.match(pack('replaced',1,args).stderr,/recipe/);
});
test('inspect a delivered ZIP against a separate Chrome load, including same-name Chinese drift',options,async t=>{
  const {file,write,pack,verify}=context(t);
  pack();
  execFileSync(process.env.DOL_PYTHON || (process.platform==='win32'?'python':'python3'),
    ['-m','zipfile','-e',file('one/mod.zip'),file('installed')]);
  write('index.html','<!doctype html><body><script src="/entry.js"></script></body>');
  write('resources.json',{schemaVersion:1,resources:[{urlPath:'/entry.js',file:file('installed/entry.js')}]});
  const owner=background(['host','start','--file',file('index.html'),'--chrome',process.env.GE_TEST_CHROME,
    '--resources',file('resources.json'),'--mode','headless','--port',await port(),'--out',file('owned')]);
  let start;
  try {
    start=await owner.ready();
    const args=['--host',start.hostFile];
    const correct=JSON.parse(verify('one',0,args).stdout);
    assert.equal(correct.load,'matched');
    assert.match(correct.document,/^[a-f0-9]{64}$/);
    const session=await require('./session-client.cjs').open({isolated:['--target','chrome:'+start.hostFile,'--test-environment','yes']},fn=>t.after(fn));
    assert.equal(session.hello.document,correct.document);
    await session.request({op:'close'});
    assert.equal((await session.done)[0],0);
    assert.equal(correct.behavior,'not-checked');
    write('entry.js','document.body.dataset.result="乙";');
    pack('two');
    assert.equal(JSON.parse(verify('two',2,args).stdout).load,'mismatch');
  } finally {
    if(process.platform==='win32'&&start)process.kill(start.processId);
    else owner.child.kill('SIGINT');
    assert.equal((await owner.exit).code,0);
  }
});
