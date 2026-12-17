'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {execFileSync}=require('node:child_process');
const {createHash}=require('node:crypto');
const {run,background,options,json,port,ChromeHost,example,pairedRefresh}=require('./owned-chrome.cjs');
const python=process.env.DOL_PYTHON||(process.platform==='win32'?'python':'python3');

// Build only this neutral fixture. Real projects use their own builder.
const driver=String.raw`
const fs=require('node:fs'),path=require('node:path'),{execFileSync}=require('node:child_process');
const [python,dir,scene]=process.argv.slice(2);
const code=fs.readFileSync('counter.js','utf8');
if(code==='BROKEN')process.exit(3);
const story=fs.readFileSync('label.twee','utf8').split('\n')[1];
const bytes='window.station='+JSON.stringify(story)+';\n'+code;
const save=(name,text)=>fs.writeFileSync(path.join(dir,name),text,{flag:'wx'});
const base=scene?fs.readFileSync(scene,'utf8'):'<!doctype html><p>Ready</p>';
if(code!=='no-index')save('index.html',base+'<script src="/counter.js"></script>');
if(code!=='no-script')save('counter.js',code==='stale'?'void 0':bytes);
save('resources.json',JSON.stringify({schemaVersion:1,resources:[{urlPath:'/counter.js',file:path.join(dir,'counter.js')}]}));
execFileSync(python,['-c','import zipfile,sys\nwith zipfile.ZipFile(sys.argv[1],"x") as z:\n z.writestr("counter.js",sys.stdin.buffer.read())',path.join(dir,'release.zip')],{input:bytes});
console.log(JSON.stringify({inputs:['counter.js','label.twee',...scene?[scene]:[]]}));
`;
async function fixture(t,workshop=false){
  const root=fs.realpathSync(fs.mkdtempSync(path.join(process.env.GE_TEST_KEEP||os.tmpdir(),'ge live ')));
  const p=(...names)=>path.join(root,...names);
  const write=(name,text)=>{fs.writeFileSync(p(name),text,{flag:'wx'});return p(name)};
  const env=Object.fromEntries(Object.entries(process.env).filter(([name])=>!name.toUpperCase().startsWith('GIT_')));
  const git=(...args)=>execFileSync('git',['-c','core.hooksPath='+p('no-hooks'),...args],{env,cwd:root,stdio:'ignore',windowsHide:true});
  git('init','-q');
  const script=write('counter.js','document.querySelector("p").textContent=station+" 1"');
  const label=write('label.twee',':: Station\nHarbor');
  const scenes=[];
  if(workshop){
    write('panel.html',fs.readFileSync(example('layers.html'),'utf8'));
    scenes.push('panel.html');
  }
  const probe=write('probe.js','/^(Harbor|Signal) [12]$/.test(document.querySelector("p").textContent)');
  const expect=write('expected.json','true');
  const recipe=write('plan.json',JSON.stringify({schemaVersion:1,root,inputs:['counter.js','label.twee',...scenes],python,
    driver:write('builder.cjs',driver),args:[python,'@out',...scenes],artifact:'@out/release.zip',scriptPath:'/counter.js',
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
  return {p,script,label,probe,expect,recipe,d,args,write,start(seconds=12){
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
for(const [omission,label] of [['no-index','index.html'],['no-script','resources[0].file']]){
  test('live names missing build input '+label+' and stops before starting Chrome',async t=>{
    const f=await fixture(t);
    fs.writeFileSync(f.script,omission);
    // No browser is needed: staging must stop even with a successful ZIP build.
    f.args[f.args.indexOf('--chrome')+1]=f.p('PRIVATE-absent-browser');
    const result=run(f.args,1);
    const stop=json(f.d('session.json'));
    assert.equal(stop.outcome,'stopped');assert.equal(stop.verified,0);
    assert.equal(stop.cleanup,'not-started');
    assert.equal(json(f.d(stop.round,'receipt','build.json')).status,'built');
    for(const name of ['host','start-intent.json','verified.json','receipt/behavior.json'])
      assert.equal(fs.existsSync(f.d(stop.round,name)),false);
    assert.doesNotMatch(result.stderr,/ge live |PRIVATE|[A-Z]:\\/i);
    const error=JSON.parse(result.stderr.trim());
    assert.equal(error.code,'LIVE_RESOURCE_INVALID',result.stderr);
    assert.equal(error.field,'resources');assert.ok(error.hint.includes(label),error.hint);
    assert.equal(stop.failure,error.code);
  });
}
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

test('joined workshop: preview and rebuild twice, inspect a loop and a missing image, then verify cleanly',options,async t=>{
  const f=await fixture(t,true);
  const startSource=fs.readFileSync(f.script,'utf8')+'\n'+pairedRefresh;
  const revised=startSource.replace('+" 1"','+" 2"');
  fs.writeFileSync(f.script,startSource);
  const job=f.start(45);
  let current=await job.ready();
  const original=current;
  const target=()=>['--target','chrome:'+f.d(current.host)];
  const isolated=()=>[...target(),'--test-environment','yes'];
  const view=expr=>observe(f,current,expr);
  for(const k of [1,2]){
    const style=w=>'#redraw{width:'+w+'px}';
    const css=f.write('preview-'+k+'.css',style(152));
    const width='document.querySelector("#redraw").style.width||getComputedStyle(document.querySelector("#redraw")).width';
    const before=await view(width);
    const panel=f.p('preview-'+k);
    const preview=background(['inject',...isolated(),'--css',css,'--watch','2','--out',panel]);
    try{
      assert.equal((await preview.ready()).status,'watching');
      assert.equal(await view(width),'152px');
      const updated=preview.ready();
      fs.writeFileSync(css,style(173));
      assert.equal((await updated).applied,2);
      assert.equal(await view(width),'173px');
    }finally{await preview.exit}
    assert.equal((await preview.exit).code,0);
    assert.equal(json(path.join(panel,'manifest.json')).status,'reverted');
    assert.equal(await view(width),before);
    const prior=current,next=job.ready();
    if(k===1)fs.writeFileSync(f.script,revised);
    else fs.writeFileSync(f.label,':: Station\nSignal');
    current=await next;
    assert.notEqual(prior.documentSha256,current.documentSha256);
    assert.equal(await view('document.querySelector("p").textContent'),k===1?'Harbor 2':'Signal 2');
    const old=JSON.parse(run(['project','resume','--receipt',f.d(prior.receipt)]).stdout);
    assert.equal(old.history.behavior,'passed');
    assert.equal(old.current.source,'needs-rebuild');assert.equal(old.current.load,'unknown');
    assert.equal(current.behavior,'passed');
  }
  const cycle=f.p('incident');
  const watch=background(['star','watch',...isolated(),'--out',cycle,'--seconds','6']);
  try{
    assert.equal((await watch.ready()).status,'watching');
    await view('tick(true)');
  }finally{await watch.exit}
  assert.equal((await watch.exit).code,2);
  const incident=json(path.join(cycle,'incident.json'));
  assert.equal(incident.trigger.kind,'mutation-burst');assert.equal(incident.clues.repeatedCallSite,true);
  assert.equal(incident.reentry.responsibleMod,null);
  for(const op of ['missing','redraw']){
    const action=f.write(op+'.json',JSON.stringify({type:'web-click',selector:'#'+op}));
    run(['play','action',...isolated(),'--file',action,'--out',f.p('click-'+op)]);
    await view('window.assetReady.then(()=>true)');
    run(['audit','--mode','canvas',...target(),'--scope','#chart','--out',f.p(op)]);
    const light=json(f.p(op,'canvas.json')).layers[1].image;
    if(op==='missing')assert.equal(light.httpStatus,404);
    assert.equal(light.status,op==='missing'?'unavailable':'available');
  }
  fs.writeFileSync(f.script,'BROKEN');
  const failed=await job.exit;
  assert.equal(failed.code,1);assert.match(failed.errors,/BUILDER_FAILED/);
  assert.equal(json(f.d('session.json')).verified,3);
  assert.equal(fs.existsSync(f.d('round-0004','host')),false);
  fs.writeFileSync(f.script,revised);
  const clean=f.p('independent');
  const fresh=JSON.parse(run([...f.args.slice(0,-1),clean]).stdout.split('\n')[0]);
  assert.notEqual(json(path.join(clean,fresh.host)).profilePath,json(f.d(original.host)).profilePath);
  assert.equal(fresh.behavior,'passed');assert.notEqual(fresh.documentSha256,current.documentSha256);
  const local=where=>json(path.join(where,'verified.json'));
  const freshProof=local(path.join(clean,fresh.round)),lastProof=local(f.d(current.round));
  assert.equal(freshProof.scripts[0].observedTextSha256,lastProof.scripts[0].observedTextSha256);
  assert.equal(freshProof.resourceDigest,lastProof.resourceDigest);
  assert.equal(json(path.join(clean,'session.json')).cleanup,'closed');
});
