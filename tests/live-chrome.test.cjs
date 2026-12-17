'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {execFileSync}=require('node:child_process');
const {createHash}=require('node:crypto');
const {run,background,options,json,port,ChromeHost}=require('./owned-chrome.cjs');
const python=process.env.DOL_PYTHON||(process.platform==='win32'?'python':'python3');

// Build only this neutral two-input fixture. Real projects use their own builder.
const driver=String.raw`
const fs=require('node:fs'),path=require('node:path'),{execFileSync}=require('node:child_process');
const [python,dir]=process.argv.slice(2);
const code=fs.readFileSync('counter.js','utf8');
if(code==='BROKEN')process.exit(3);
const story=fs.readFileSync('label.twee','utf8').split('\n')[1];
const bytes='window.station='+JSON.stringify(story)+';\n'+code;
const save=(name,text)=>fs.writeFileSync(path.join(dir,name),text,{flag:'wx'});
save('index.html','<!doctype html><p>Ready</p><script src="/counter.js"></script>');
save('counter.js',code==='stale'?'void 0':bytes);
save('resources.json',JSON.stringify({schemaVersion:1,resources:[{urlPath:'/counter.js',file:path.join(dir,'counter.js')}]}));
execFileSync(python,['-c','import zipfile,sys\nwith zipfile.ZipFile(sys.argv[1],"x") as z:\n z.writestr("counter.js",sys.stdin.buffer.read())',path.join(dir,'release.zip')],{input:bytes});
console.log(JSON.stringify({inputs:['counter.js','label.twee']}));
`;
async function fixture(t){
  const root=fs.realpathSync(fs.mkdtempSync(path.join(process.env.GE_TEST_KEEP||os.tmpdir(),'ge live ')));
  const p=(...names)=>path.join(root,...names);
  const write=(name,text)=>{fs.writeFileSync(p(name),text,{flag:'wx'});return p(name)};
  const env=Object.fromEntries(Object.entries(process.env).filter(([name])=>!name.toUpperCase().startsWith('GIT_')));
  const git=(...args)=>execFileSync('git',['-c','core.hooksPath='+p('no-hooks'),...args],{env,cwd:root,stdio:'ignore',windowsHide:true});
  git('init','-q');
  const script=write('counter.js','document.querySelector("p").textContent=station+" 1"');
  const label=write('label.twee',':: Station\nHarbor');
  const probe=write('probe.js','/^(Harbor|Signal) [12]$/.test(document.querySelector("p").textContent)');
  const expect=write('expected.json','true');
  const recipe=write('plan.json',JSON.stringify({schemaVersion:1,root,inputs:['counter.js','label.twee'],python,
    driver:write('builder.cjs',driver),args:[python,'@out'],artifact:'@out/release.zip',scriptPath:'/counter.js',
    scriptMember:'counter.js',transformation:'utf8'}));
  git('add','.');git('-c','user.name=Fixture','-c','user.email=fixture',
    '-c','commit.gpgsign=false','commit','-qm','fixture');
  const out=p('private-output'),d=(...names)=>path.join(out,...names);
  const args=['project','live','--recipe',recipe,'--chrome',process.env.GE_TEST_CHROME,'--port',await port(),
    '--mode','headless','--test-environment','yes','--probe',probe,'--expect',expect,'--out',out];
  const jobs=[];
  t.after(async()=>{
    for(const job of jobs)await job.exit;
    if(!process.env.GE_TEST_KEEP)fs.rmSync(root,{recursive:true,force:true});
    else t.diagnostic('Private receipt root '+root);
  });
  return {p,script,label,probe,expect,recipe,d,args,start(seconds=12){
    const job=background([...args,'--watch',String(seconds)]);jobs.push(job);return job;
  }};
}
async function observe(f,result,expression){
  const client=await new ChromeHost(json(f.d(result.host)).target).open();
  try{return await client.evaluate(expression)}finally{client.close()}
}
const digest=file=>createHash('sha256').update(fs.readFileSync(file)).digest('hex');

test('project live is an explicit, Chrome-only local operation, help points to the real flags',()=>{
  const help=run(['project','live','--help']).stdout;
  assert.match(help,/--watch/);assert.match(help,/--test-environment yes/);
  assert.match(run(['project','live','--recipe','PRIVATE'],1).stderr,/RECEIPT_USAGE/);
});
test('one local edit cycle retains immutable receipts for JS and passage builds and stops before replacing on failure',options,async t=>{
  const f=await fixture(t);
  const job=f.start();
  const first=await job.ready();
  assert.equal(first.status,'verified');
  assert.equal(first.reason,'initial');
  const display='document.querySelector("p").textContent';
  assert.equal(await observe(f,first,display),'Harbor 1');
  const a=json(f.d(first.round,'receipt','build.json'));
  const host=json(f.d(first.round,'host','chrome','host.json'));
  const unchanged=fs.readFileSync(f.script,'utf8');
  fs.writeFileSync(f.script,unchanged);
  fs.writeFileSync(f.p('unrelated.md'),'ignored');
  fs.writeFileSync(f.d('note.txt'),'local evidence');
  const next=job.ready();
  fs.writeFileSync(f.script,'document.querySelector("p").textContent=station');
  await new Promise(resolve=>setTimeout(resolve,40));
  fs.appendFileSync(f.script,'+" 2"');
  const second=await next;
  assert.equal(second.status,'verified');assert.equal(second.reason,'source-change');
  assert.equal(await observe(f,second,display),'Harbor 2');
  const nextPassage=job.ready();
  fs.writeFileSync(f.p('new.twee'),':: Station\nSignal');
  fs.renameSync(f.p('new.twee'),f.label);
  const third=await nextPassage;
  assert.equal(third.status,'verified');assert.equal(third.reason,'source-change');
  assert.equal(await observe(f,third,display),'Signal 2');
  const docs=new Set(),inputs=new Set(),assets=new Set();
  for(const result of [first,second,third]){
    const round=result.round,dir=f.d(round,'receipt'),build=json(path.join(dir,'build.json'));
    const h=json(f.d(round,'host','chrome','host.json'));
    const proof=json(f.d(round,'verified.json'));
    assert.equal(h.target.origin,host.target.origin);assert.equal(h.profilePath,host.profilePath);
    assert.equal(build.inputs.head,a.inputs.head);
    assert.equal(digest(f.d(round,'output','release.zip')),build.artifact.sha256);
    assert.equal(proof.scripts[0].observedTextSha256,digest(f.d(round,'output','counter.js')));
    assert.equal(proof.scripts[0].expectedTextSha256,proof.scripts[0].observedTextSha256);
    assert.equal(proof.resourceDigest,h.resourceDigest);
    assert.equal(proof.binding.documentSha256,json(path.join(dir,'load.json')).documentSha256);
    assert.equal(json(path.join(dir,'behavior.json')).status,'passed');
    assert.equal(proof.artifactSha256,build.artifact.sha256);assert.equal(proof.source,'matched');
    assert.equal(proof.currentLoad,'matched');assert.equal(proof.archives.status,'matched');
    docs.add(proof.binding.documentSha256);inputs.add(build.inputs.sha256);assets.add(h.resourceDigest);
  }
  for(const seen of [docs,inputs,assets])assert.equal(seen.size,3);
  fs.writeFileSync(f.script,'BROKEN');
  const exit=await job.exit;
  assert.equal(exit.code,1,exit.errors);assert.match(exit.errors,/BUILDER_FAILED/);
  assert.doesNotMatch(exit.stdout+exit.errors,/ge live |PRIVATE|[A-Z]:\\/i);
  const stop=json(f.d('session.json'));
  assert.equal(stop.verified,3);assert.equal(stop.outcome,'stopped');
  assert.equal(stop.cleanup,'closed');
  assert.equal(json(f.d(stop.round,'receipt','build-failure.json')).code,'BUILDER_FAILED');
  assert.equal(fs.existsSync(f.d(stop.round,'host')),false);
  assert.equal(fs.existsSync(f.d(stop.round,'receipt','behavior.json')),false);
  const stale=run(['project','verify-source','--receipt',f.d(first.round,'receipt'),'--recipe',f.d(first.round,'recipe.json')],2);
  assert.equal(JSON.parse(stale.stdout).source,'needs-rebuild');
  assert.equal(JSON.parse(stale.stdout).behavior,'passed');
});
test('live rejects stale mapped bytes before serving, and retains a genuine behavior mismatch',options,async t=>{
  const f=await fixture(t);
  fs.writeFileSync(f.script,'stale');
  const bad=run(f.args,1);assert.match(bad.stderr,/LIVE_SCRIPT_MISMATCH/);
  const stopped=json(f.d('session.json'));
  assert.equal(stopped.verified,0);
  assert.equal(fs.existsSync(f.d(stopped.round,'host')),false);
  fs.writeFileSync(f.script,'document.querySelector("p").textContent="wrong"');
  const other=f.p('wrong');
  const result=run([...f.args.slice(0,-1),other],1);
  assert.match(result.stderr,/BEHAVIOR_MISMATCH/);
  const m=json(path.join(other,'session.json'));
  assert.equal(m.verified,0);
  const behavior=json(path.join(other,m.round,'receipt','behavior.json'));
  assert.equal(behavior.status,'failed');assert.equal(m.cleanup,'closed');
});

test('live treats an unexpected document change as evidence loss and never relaunches over it',options,async t=>{
  const f=await fixture(t),job=f.start(6);
  const first=await job.ready();
  await observe(f,first,'setTimeout(()=>location.reload(),100)');
  const exit=await job.exit;
  assert.equal(exit.code,1);assert.match(exit.errors,/CURRENT_DOCUMENT_UNVERIFIED/);
  const stop=json(f.d('session.json'));
  assert.equal(stop.verified,1);assert.equal(stop.outcome,'stopped');
  assert.equal(stop.failure,'CURRENT_DOCUMENT_UNVERIFIED');
  assert.equal(stop.cleanup,'closed');
  assert.equal(fs.existsSync(f.d('round-0002')),false);
  assert.equal(json(f.d(first.round,'verified.json')).behavior,'passed');
});

test('live checks the sealed host and the reviewed probe again before accepting another build',options,async t=>{
  for(const key of ['host','probe']){
    const f=await fixture(t),job=f.start(5);
    const first=await job.ready();
    if(key==='host')fs.appendFileSync(f.d(first.host),' ');
    else fs.writeFileSync(f.probe,'throw new Error("PRIVATE")');
    fs.writeFileSync(f.label,':: Station\nSignal');
    const exit=await job.exit;
    assert.equal(exit.code,1);
    assert.match(exit.errors,key==='host'?/LIVE_HOST_CHANGED/:/LIVE_CONTRACT_CHANGED/);
    assert.doesNotMatch(exit.errors,/PRIVATE/);
    assert.equal(fs.existsSync(f.d('round-0002')),false);
    assert.equal(json(f.d('session.json')).cleanup,'closed');
  }
});

test('an explicit one-shot live run closes its own browser and preserves its output on a second call',options,async t=>{
  const f=await fixture(t);
  const [proof,end]=run(f.args).stdout.trim().split(/\r?\n/).map(s=>JSON.parse(s));
  assert.equal(proof.status,'verified');
  assert.equal(end.outcome,'complete');assert.equal(end.cleanup,'closed');assert.equal(end.verified,1);
  const before=digest(f.d('session.json'));
  assert.match(run(f.args,1).stderr,/OUTPUT_EXISTS/);
  assert.equal(before,digest(f.d('session.json')));
});
