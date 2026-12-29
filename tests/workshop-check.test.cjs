'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const {spawnSync,execFileSync} = require('node:child_process');
const {options,run,example,json} = require('./owned-chrome.cjs');
const cli = process.env.GE_ARCHIVE_CLI || require.resolve('../scripts/dol-dev.cjs');
const script = example('check-session.cjs');

test('a supervised host opts in to pipe shutdown; reusable checks are discoverable offline',()=>{
  assert.match(run(['host','start','--help']).stdout,/stop-on-eof/);
  assert.match(run(['host','start','--help']).stdout,/--asset/);
  assert.match(run(['host','stop','--help'],1).stderr,/stop-on-eof/);
  assert.match(JSON.parse(run(['--help','json']).stdout).host.start,/--asset/);
  assert.match(run(['play','session','--help']).stdout,/check-session\.cjs/);
  run(['host','start','--stop-on-eof','INVALID'],1);
  assert.equal(spawnSync(process.execPath,['--check',script]).status,0);
});

test('a relocated CLI-only check uses an installed ZIP, catches behavior drift, and closes its own hosts',options,async t=>{
  const root=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'ge check ')));
  const file=(...items)=>path.join(root,...items);
  t.after(()=>fs.rmSync(root,{recursive:true,force:true,maxRetries:5}));
  const panel=fs.readFileSync(example('panel.html'),'utf8');
  const source=panel.match(/<script>([\s\S]+?)<\/script>/)[1];
  fs.writeFileSync(file('entry.js'),source);
  fs.writeFileSync(file('index.html'),panel.replace(/<script>[\s\S]+?<\/script>/,'<script src="/entry.js"></script>'));
  fs.writeFileSync(file('ge.json'),JSON.stringify({schemaVersion:1,files:['entry.js'],checks:['verify.cjs'],
    notes:'README.md',scriptMember:'entry.js',scriptPath:'/entry.js'}));
  fs.writeFileSync(file('README.md'),'Coast survey');
  fs.copyFileSync(script,file('verify.cjs'));
  run(['project','pack','--file',file('ge.json'),'--out',file('original')]);
  fs.renameSync(file('original'),file('relocated'));
  const delivery=file('relocated');
  const receipt=JSON.parse(run(['project','verify','--from',delivery]).stdout);
  assert.deepEqual(receipt.checks,['source/verify.cjs']);
  const check=path.join(delivery,receipt.checks[0]);
  execFileSync(process.env.DOL_PYTHON||(process.platform==='win32'?'python':'python3'),
    ['-m','zipfile','-e',path.join(delivery,receipt.install),file('installed')]);
  assert.deepEqual(fs.readdirSync(file('installed')),['entry.js']);
  const resources=file('resources.json');
  fs.writeFileSync(resources,JSON.stringify({schemaVersion:1,resources:[{file:file('installed','entry.js'),urlPath:'/entry.js'}]}));
  const attempt=(label,extra=[])=>spawnSync(process.execPath,[check,cli,process.env.GE_TEST_CHROME,file('index.html'),file(label),
    '--viewport','390x844','--resources',resources,...extra],{encoding:'utf8',cwd:root,timeout:45000});
  const ok=attempt('good',['--delivery',delivery]);
  assert.equal(ok.status,0,ok.stderr);
  assert.equal(JSON.parse(ok.stdout).checks,'passed');
  const proof=json(file('good','check.json'));
  assert.equal(proof.summary.pageClicks,2);
  const summary=JSON.parse(run(['play','history','--task',file('good','task'),'--summary','yes']).stdout).tasks[0];
  assert.equal(summary.loadCheckedSegments,2);
  assert.equal(summary.document,proof.document);
  const asset=spawnSync(process.execPath,[check,cli,process.env.GE_TEST_CHROME,file('index.html'),file('one'),
    '--asset',file('installed','entry.js'),'--delivery',delivery],{cwd:root,timeout:45000,encoding:'utf8'});
  assert.equal(asset.status,0,asset.stderr);
  assert.equal(JSON.parse(asset.stdout).summary.pageClicks,2);
  assert.equal(json(file('good','host','resources.json')).resourceDigest,json(file('one','host','resources.json')).resourceDigest);
  const omitted=spawnSync(process.execPath,[check,cli,process.env.GE_TEST_CHROME,file('index.html'),file('omitted'),
    '--delivery',delivery],{cwd:root,timeout:45000,encoding:'utf8'});
  assert.equal(omitted.status,1,omitted.stderr);
  assert.match(omitted.stderr,/--asset .*--resources/);
  assert(!omitted.stderr.includes(root));
  assert(!fs.existsSync(file('omitted','task')));
  assert(!fs.existsSync(file('omitted','check.json')));
  const collision=attempt('good');
  assert.equal(collision.status,1);
  assert.match(collision.stderr,/EEXIST/);
  assert.deepEqual(json(file('good','check.json')),proof);
  fs.writeFileSync(file('installed','entry.js'),source.replace('readings++','readings+=2'));
  const bad=attempt('bad');
  assert.equal(bad.status,1,bad.stderr);
  assert.match(bad.stderr,/increment-count/);
  assert(!fs.existsSync(file('bad','check.json')));
  const counted=JSON.parse(run(['play','history','--task',file('bad','task'),'--summary','yes']).stdout).tasks[0];
  assert.equal(counted.received,1);
  const mismatch=attempt('drift',['--delivery',delivery]);
  assert.equal(mismatch.status,1,mismatch.stderr);
  assert.match(mismatch.stderr,/PLAY_DELIVERY_MISMATCH/);
  assert(!mismatch.stderr.includes(root));
  assert(!fs.existsSync(file('drift','task','history.sqlite')));
  for(const label of ['good','bad','drift','one','omitted']){
    const record=json(file(label,'host','chrome','host.json'));
    assert(fs.existsSync(record.target.profilePath));
    await assert.rejects(fetch(record.target.document.url,{signal:AbortSignal.timeout(3000)}),{name:'TypeError'});
  }
});
