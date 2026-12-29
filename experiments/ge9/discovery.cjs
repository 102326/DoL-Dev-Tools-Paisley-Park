'use strict';
// Optional local Codex CLI test. The caller supplies the unpacked directory,
// a Codex executable and a fresh private output path. No thread or turn.
const {spawn,spawnSync}=require('node:child_process');
const {createInterface}=require('node:readline');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const skill='dol-dev-tools-paisley-park';
const digest=file=>createHash('sha256').update(fs.readFileSync(file)).digest('hex');

async function discover(bin,cwd,env){
  const app=spawn(bin,['app-server','--listen','stdio://'],{cwd,env,windowsHide:true,stdio:['pipe','pipe','ignore']});
  // Drain the process even when the host rejects a request. A broken
  // transport or watchdog shutdown cannot count as clean discovery.
  let transportError=false;
  app.on('error',()=>{transportError=true});
  app.stdin.on('error',()=>{transportError=true});
  const end=new Promise(resolve=>app.once('close',code=>resolve(code)));
  const timer=setTimeout(()=>app.kill(),20000);
  const output=createInterface({input:app.stdout})[Symbol.asyncIterator]();
  const send=data=>app.stdin.write(JSON.stringify(data)+'\n');
  const answer=async id=>{
    for(;;){
      const line=await output.next();
      if(line.done)throw Error('App server closed before replying to '+id);
      const message=JSON.parse(line.value);
      if(message.id===id){
        if(message.error)throw Error('Local discovery RPC failed '+message.error.code);
        return message.result;
      }
    }
  };
  try{
    send({id:1,method:'initialize',params:{clientInfo:{name:'ge_verification',title:'Local Skill check',version:'1.0.0'}}});
    await answer(1);
    send({method:'initialized',params:{}});
    send({id:2,method:'skills/list',params:{cwds:[cwd],forceReload:true}});
    const result=await answer(2);
    const groups=result.data.filter(g=>path.resolve(g.cwd)===cwd);
    assert.equal(groups.length,1,'No matching discovery root');
    const records=groups[0].skills.filter(s=>s.name===skill);
    assert(!groups[0].errors?.some(item=>item.path?.includes(skill)),'Host rejected this Skill');
    return records;
  } finally{
    app.stdin.end();
    const code=await end;
    clearTimeout(timer);
    assert.equal(code,0,'App server did not exit normally');
    assert.equal(transportError,false,'Discovery transport failed');
  }
}
async function main(){
  if(process.argv.length!==5) throw Error('Use discovery.cjs UNPACKED_ROOT CODEX_EXECUTABLE NEW_PRIVATE_DIR');
  const root=fs.realpathSync(process.argv[2]),bin=fs.realpathSync(process.argv[3]);
  const out=path.resolve(process.argv[4]);
  fs.mkdirSync(out,{mode:0o700});
  const home=fs.realpathSync(out),codex=path.join(home,'.codex'),cwd=path.join(home,'work');
  const skills=path.join(codex,'skills'),dest=path.join(skills,skill);
  for(const dir of [codex,skills,cwd])fs.mkdirSync(dir,{mode:0o700});
  const sentinel=path.join(codex,'config.toml');
  fs.writeFileSync(sentinel,'# Test marker. Preserve this local configuration.\n',{flag:'wx'});
  const config=digest(sentinel);
  const env={HOME:home,USERPROFILE:home,CODEX_HOME:codex,PATH:process.env.PATH,LANG:'en_US.UTF-8'};
  for(const name of ['TMPDIR','TMP','TEMP','SystemRoot','WINDIR','PATHEXT'])if(process.env[name])env[name]=process.env[name];
  const call=(cmd,args,exit=0)=>{
    const r=spawnSync(cmd,args,{cwd,env,encoding:'utf8',windowsHide:true,timeout:15000});
    assert.equal(r.status,exit,'Unexpected exit from '+path.basename(cmd));
    return r;
  };
  const node=(...args)=>call(process.execPath,args).stdout;
  const cli=path.join(root,'scripts','dol-dev.cjs'),version=node(cli,'--version').trim();
  const resolve=dir=>JSON.parse(node(path.join(dir,'scripts','resolve.cjs')));
  assert(!fs.existsSync(path.join(root,'node_modules')));
  const builtin=resolve(path.join(root,'.agents','skills',skill));
  assert.equal(builtin.root,root);
  const before=await discover(bin,cwd,env);
  assert.equal(before.length,0,'Preexisting skill in this work directory. Use an isolated location.');
  const install=[cli,'install','--out',dest];
  node(...install);
  const inventory=()=>fs.readdirSync(dest,{recursive:true}).sort().filter(name=>fs.statSync(path.join(dest,name)).isFile())
    .map(name=>[name,digest(path.join(dest,name))]);
  const saved=inventory();
  assert.equal(saved.length,5,'Review the changed installation inventory');
  const inspect=async()=>{
    const records=await discover(bin,cwd,env);
    assert.equal(records.length,1,'Skill missing or ambiguous');
    const item=records[0];
    assert.equal(item.enabled,true);
    assert.equal(item.scope,'user');
    assert.equal(fs.realpathSync(item.path),path.join(dest,'SKILL.md'));
    const actual=resolve(dest);
    assert.equal(actual.root,root);
    assert.equal(actual.cli,cli);
    assert.equal(actual.version,version);
    assert.equal(JSON.parse(node(actual.cli,'--help','json')).version,version);
    const doc=fs.readFileSync(item.path,'utf8');
    const links=[...doc.matchAll(/\]\(<([^>]+)>\)/g)];
    assert(links.length>0);
    for(const link of links){
      const target=fs.realpathSync(link[1].split('#')[0]);
      assert(target.startsWith(actual.docs+path.sep));
    }
    return {found:records.length,scope:item.scope,enabled:true,links:links.length};
  };
  const installed=await inspect();
  const repeat=call(process.execPath,install,1);
  assert.match(repeat.stderr,/SKILL_TARGET_EXISTS/);
  assert.deepEqual(await inspect(),installed);
  assert.deepEqual(inventory(),saved);
  assert.equal(digest(sentinel),config);
  console.log(JSON.stringify({version,host:call(bin,['--version']).stdout.trim(),before:before.length,
    installed,duplicate:'rejected',preservedFiles:saved.length,config:'preserved',modelTurns:0}));
}
main().catch(e=>{console.error(e.message);process.exitCode=1});
