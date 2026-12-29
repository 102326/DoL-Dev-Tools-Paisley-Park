'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'), path=require('node:path'), os=require('node:os');
const {execFileSync}=require('node:child_process');
const {open}=require('./session-client.cjs');
const {options,run}=require('./owned-chrome.cjs');
const {build,visit}=require('../experiments/ge9/trial.cjs');
const cli=process.env.GE_ARCHIVE_CLI||require.resolve('../scripts/dol-dev.cjs');
const python=process.env.DOL_PYTHON||(process.platform==='win32'?'python':'python3');

function scratch(t){
  const root=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'ge-reader-')));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true,maxRetries:5}));
  return root;
}
// Count interpreter launches outside the production code. Use the selected
// CLI's reader, including when the candidate is a separate extracted ZIP.
const counter=`
const cp=require('node:child_process'), fs=require('node:fs'),path=require('node:path');
const orig=cp.spawnSync;
let calls=0;
cp.spawnSync=function(exe,args){
  if(path.basename(args[0])==='dev-receipt-zip.py')calls++;
  return orig.apply(this,arguments);
};
const api=require('node:module').createRequire(process.env.TEST_CLI)('./lib/dev-receipt-load.cjs');
`;
test('a single-entry reader compares real bytes, arguments and member, drops errors and skips large ZIPs',t=>{
  const root=scratch(t);
  execFileSync(python,['-c',[
    'import zipfile',
    'for name, first in [("a", "a"),("b", "b"),("large", "x")]:',
    ' with zipfile.ZipFile(name+".zip","x") as z:',
    '  z.writestr("a.js", b"\\xef\\xbb\\xbf"+first.encode())',
    '  z.writestr("b.js", b"second")',
    '  if name=="large": z.writestr("extra", b"x"*1048576)'
  ].join('\n')],{cwd:root});
  execFileSync(process.execPath,['-e',counter+`
    const assert=require('node:assert/strict'), python=process.env.TEST_PYTHON;
    const load=api.archiveReader();
    const read=(member='a.js',mode='utf8',exe=python)=>load('a.zip',member,exe,mode);
    fs.utimesSync('a.zip',1600000000,1600000000);
    const a=read();a.members[0].size=-1;
    assert.equal(read().members[0].size,4);
    assert.equal(calls,1);
    assert.notEqual(read('a.js','utf8-strip-bom').representative.comparableTextSha256,a.representative.comparableTextSha256);
    assert.equal(read('b.js').representative.name,'b.js');
    assert.equal(calls,3);
    assert.throws(()=>read('missing.js'),{code:'ZIP_INSPECTION_FAILED'});
    assert.throws(()=>read('missing.js'),{code:'ZIP_INSPECTION_FAILED'});
    assert.equal(calls,5);
    read();
    assert.throws(()=>read('a.js','utf8',path.resolve('missing-python')),{code:'ZIP_INSPECTION_FAILED'});
    read();
    assert.equal(calls,8);
    const before=fs.statSync('a.zip');
    fs.copyFileSync('b.zip','a.zip');
    fs.utimesSync('a.zip',1600000000,1600000000);
    assert.equal(fs.statSync('a.zip').size,before.size);
    assert.equal(fs.statSync('a.zip').mtimeMs,before.mtimeMs);
    assert.notEqual(read().representative.byteSha256,a.representative.byteSha256);
    assert.equal(calls,9);
    api.archiveReader()('a.zip','a.js',python,'utf8');
    api.archiveIdentity('a.zip','a.js',python,'utf8');
    api.archiveIdentity('a.zip','a.js',python,'utf8');
    load('large.zip','a.js',python,'utf8');
    load('large.zip','a.js',python,'utf8');
    assert.equal(calls,14);
  `],{cwd:root,env:{...process.env,TEST_CLI:path.resolve(cli),TEST_PYTHON:python}});
});

test('a real session checks the live script every time, including disk drift between the two inventories',options,async t=>{
  const root=scratch(t);
  const source='places.innerHTML="<button id=go>Run</button>";window.hits=0;go.onclick=()=>{scene.innerText=String(++hits)}';
  const pack=build(root,'work',source,'neutral');
  const entry=path.join(pack.delivery,'source','entry.js');
  fs.utimesSync(entry,1600000000,1600000000);
  const preload=path.join(root,'instrument.cjs');
  fs.writeFileSync(preload,counter+`
    const inspect=api.inspect;
    let live=0;
    api.inspect=async function(...args){
      const r=await inspect(...args);
      if(r.status==='matched'&&++live===3){
        const file=path.join(__dirname,'work','delivery','source','entry.js');
        fs.writeFileSync(file,fs.readFileSync(file,'utf8').replace('Run','Day'));
        fs.utimesSync(file,1600000000,1600000000);
      }
      return r;
    };
    process.on('exit',()=>fs.writeFileSync(path.join(__dirname,'totals.json'),JSON.stringify({live,calls}),{flag:'wx'}));
  `,{flag:'wx'});
  await visit(root,require.resolve('../experiments/ge9/neutral/index.html'),pack,root,async f=>{
    const hooks=[];
    const s=await open(f,fn=>hooks.push(fn),[...f.isolated,'--task',path.join(root,'task'),'--delivery',pack.delivery],
      {nodeArgs:['--require',preload],env:{...process.env,TEST_CLI:path.resolve(cli)}});
    try {
      const ref=(await s.request({op:'look'})).controls[0].ref;
      const click=()=>s.request({op:'click',ref,read:'#scene'});
      for(const n of [1,2]){
        const r=await click();
        assert(r.ok&&r.after.ok&&r.after.text===String(n));
        assert.equal(r.after.document,f.loaded.document);
      }
      const changed=await click();
      assert(!changed.ok&&changed.closing&&changed.automaticReplay===false);
      assert.match(JSON.stringify(changed),/PLAY_DELIVERY_MISMATCH/);
      assert.equal((await s.done)[0],1);
      assert.equal(await f.evaluate('hits'),2);
      assert.equal(fs.statSync(entry).mtimeMs,1600000000000);
      assert.deepEqual(JSON.parse(fs.readFileSync(path.join(root,'totals.json'))),{live:3,calls:1});
      const summary=['play','history','--task',path.join(root,'task'),'--summary','yes'];
      const totals=JSON.parse(run(summary).stdout).tasks[0];
      assert.equal(totals.steps,2);
      assert.equal(totals.received,2);
      assert.equal(totals.delivery,pack.zip);
      assert.equal(totals.loadCheckedSegments,2);
      assert.equal(totals.document,f.loaded.document);
      const first=path.join(root,'task','step-000001','manifest.json');
      fs.appendFileSync(first,' ');
      const drift=JSON.parse(run(summary,2).stdout).tasks[0];
      assert.equal(drift.segments,2);
      assert.equal(drift.verifiedSegments,1);
      assert.equal(drift.received,1);
      assert.equal(drift.delivery,null);
      assert.equal(drift.document,null);
      assert.equal(drift.profile,null);
      const pair=JSON.parse(run([...summary,'--also',path.join(root,'task')],2).stdout);
      assert.deepEqual(pair.comparison,{sameProfile:null,sameDocument:null,sameDelivery:null});
      assert.deepEqual(drift.issues,[{segment:1,reason:'changed'}]);
    }finally{for(const close of hooks)await close()}
  });
});
