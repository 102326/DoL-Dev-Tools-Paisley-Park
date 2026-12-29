const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {spawnSync}=require('node:child_process');
const cli=process.env.GE_ARCHIVE_CLI||path.resolve(__dirname,'../scripts/dol-dev.cjs');
// Preloads must exercise the exact installation under test, including a ZIP
// extracted outside the checkout. Never fall through to an actual collector.
const fromCLI=require('node:module').createRequire(path.resolve(cli));
const run=(args,extra=[])=>spawnSync(process.execPath,[...extra,cli,...args],{encoding:'utf8',windowsHide:true});

test('only known loopback startup failures get a local listen hint, before browser launch',t=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'ge listen '));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const html=path.join(root,'PRIVATE_SOURCE.html');
  fs.writeFileSync(html,'<!doctype html><title>Test</title>');
  for(const [code,expected] of [
    ['EPERM',/PC_LOOPBACK_DENIED stage=pc.listen.*loopback/i],
    ['EACCES',/PC_LOOPBACK_DENIED stage=pc.listen.*loopback/i],
    ['EADDRINUSE',/PC_LOOPBACK_BUSY stage=pc.listen.*--port auto.*resume/i],
    ['EUNKNOWN',/COMMAND_FAILED/]
  ]){
    const shim=path.join(root,code+'.cjs'),out=path.join(root,code);
    fs.writeFileSync(shim,`require('node:http').Server.prototype.listen=function(){
      this.emit('error',Object.assign(Error('PRIVATE_SOCKET'),{code:${JSON.stringify(code)}}));
    }`);
    const r=run(['host','start','--file',html,'--chrome',path.join(root,'PRIVATE_CHROME'),
      '--port','17173','--mode','headless','--out',out],['--require',shim]);
    assert.equal(r.status,1,r.stderr);
    assert.match(r.stderr,expected);
    assert.doesNotMatch(r.stderr,/PRIVATE|ge listen/);
    assert.equal(r.stdout,'');
    assert.deepEqual(fs.readdirSync(out),['resources.json']);
  }
});

test('focused help recognizes shared syntax and leaves project help with its own command',()=>{
  for(const [cmd,pattern] of [['evidence',/--css yes/],['evidence reference',/--snapshots/],['play journey',/--plan/],
    ['diff',/BEFORE AFTER/],['install',/--diagnose/],['project',/prepare-handoff/],['source',/"kind":"selector"/]]){
    const r=run([...cmd.split(' '),'--help']);
    assert.equal(r.status,0,r.stderr);assert.match(r.stdout,pattern);assert.doesNotMatch(r.stdout,/game-goal-start/);
    if(['install','diff','source','evidence reference'].includes(cmd))assert.doesNotMatch(r.stdout,/TARGET =|--webview-socket/);
    if(cmd==='play journey'||cmd==='evidence')assert.match(r.stdout,/TARGET = chrome:HOST_JSON/);
  }
  assert.equal(run(['unknown-command','--help']).status,1);
  for (const flags of [['--help'],['--file','PRIVATE.json']]) {
    const reply=run(['play','act',...flags]);
    assert.equal(reply.status,1);
    assert.match(reply.stderr,/PLAY_ACTION_NAME.*play action --help.*play session --help/);
    assert.doesNotMatch(reply.stderr,/PRIVATE/);
  }
  for (const retired of ['start','step','checkpoint','resume','status','propose','dispatch','request','cancel','reconcile'])
    assert.equal(run(['play',retired,'--help']).status,1);
  assert.doesNotMatch(run(['play','journey','--help']).stdout,/--probe/);
});

test('overview points to detailed help; retired commands cannot dispatch',()=>{
  const brief=run(['--help']), full=run(['--help','all']);
  assert.equal(brief.status,0);assert.equal(full.status,0);
  assert.match(brief.stdout,/--help all/);
  assert.match(brief.stdout,/README\.en\.md/);
  assert.doesNotMatch(brief.stdout,/--goal/);
  assert.ok(brief.stdout.length<full.stdout.length);
  assert.equal((full.stdout.match(/action \| journey --file/g)||[]).length,1);
  for(const name of ['game-goal-status','game-open-wardrobe']){
    assert.ok(!full.stdout.includes(name));
    assert.equal(run([name,'--help']).status,1);
  }
  assert.doesNotMatch(run(['play','--help']).stdout,/play status|--goal|--store/);
});

test('retired scene and replay operations stop at CLI validation before opening a host or a store',t=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'ge-route-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const out=path.join(root,'out'),secret=path.join(root,'PRIVATE_INPUT');
  const full=run(['--help','all']);
  assert.equal(full.status,0);
  assert.doesNotMatch(full.stdout,/star (stage|freeze|jump)|play smoke|--(freeze|prefs|capsule)\b/);
  for(const cmd of ['star stage','star freeze','star jump','play smoke']){
    assert.equal(run([...cmd.split(' '),'--help']).status,1);
    const r=run([...cmd.split(' '),'--target','chrome:'+secret,'--out',out,'--test-environment','yes']);
    assert.equal(r.status,1);
    assert.match(r.stderr,/INVALID_CLI_ARGUMENTS|UNKNOWN_COMMAND/);
    assert.doesNotMatch(r.stderr,/PRIVATE_INPUT/);
  }
  for(const cmd of ['start','request','resume']){
    const r=run(['play',cmd,'--freeze',secret,'--out',out]);
    assert.equal(r.status,1);
    assert.match(r.stderr,/INVALID_CLI_ARGUMENTS/);
    assert.doesNotMatch(r.stderr,/PRIVATE_INPUT/);
  }
  assert.deepEqual(fs.readdirSync(root),[]);
  for(const sub of ['action','journey']){
    const r=run(['play',sub,'--help']);
    assert.equal(r.status,0);
    assert.match(r.stdout,/--state-diff/);
    assert.doesNotMatch(r.stdout,/play (start|status|matrix)/);
  }
});

test('Android matrix plan validates a Journey without a connected device',t=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'ge-plan-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const file=path.join(root,'matrix.json');
  fs.writeFileSync(file,JSON.stringify({schemaVersion:1,cases:[
    {name:'idle',serial:'offline-device',package:'com.example.game',journey:{schemaVersion:1,steps:[{type:'home'}]}}
  ]}));
  const r=run(['play','matrix','--file',file,'--out',path.join(root,'result'),'--plan']);
  assert.equal(r.status,0,r.stderr);
  assert.match(r.stdout,/matrix planned/);
  assert.doesNotMatch(r.stdout,/offline-device/);
});

test('performance help distinguishes Android target selection from Chrome evidence',t=>{
  const perf=run(['evidence','--help']);
  assert.equal(perf.status,0);
  assert.match(perf.stdout,/--webview yes/);
  assert.match(perf.stdout,/--target-id ID/);
  assert.match(perf.stdout,/--webview-socket/);
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'pp-private-option-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const out=path.join(root,'new-output');
  const bad=run(['evidence','--target','android:PRIVATE_DEVICE/local.private','--web-performance','yes','--out',out]);
  assert.equal(bad.status,1);
  assert.match(bad.stderr,/stage=cli\.validate.*--web-performance.*Chrome.*--profile series --webview yes/);
  assert.doesNotMatch(bad.stderr,/PRIVATE_DEVICE|local\.private|pp-private-option-/);
  assert(!fs.existsSync(out));
});

test('existing output is identified before device checks, with no path disclosure or overwrite',t=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'PRIVATE_EXISTING_'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const file=path.join(root,'doctor.json');fs.writeFileSync(file,'untouched');
  for(const args of [['doctor','--out',file],['evidence','--out',root],['evidence','reference','--from',root,'--out',root]]){
    const r=run(args);assert.equal(r.status,1);assert.match(r.stderr,/OUTPUT_EXISTS.*new --out/);
    assert.doesNotMatch(r.stderr,/PRIVATE_EXISTING/);
  }
  assert.equal(fs.readFileSync(file,'utf8'),'untouched');
});

test('retired session calls never inspect or create legacy stores',t=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'paisley-store-missing-'));t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const dir=path.join(root,'goal'),store=path.join(root,'PRIVATE_STORE','sessions.sqlite');fs.mkdirSync(dir);
  fs.writeFileSync(path.join(dir,'goal.json'),JSON.stringify({format:'paisley-session-link',version:2,store,sessionId:'00000000-0000-4000-8000-000000000001'}));
  for(const args of [['play','status','--goal',dir],['play','resume','--goal',dir,'--test-environment','yes']]){
    const result=run(args);assert.equal(result.status,1);assert.match(result.stderr,/INVALID_CLI_ARGUMENTS/);
    assert(!result.stderr.includes(root));assert(!result.stderr.includes('PRIVATE_STORE'));
    assert.equal(fs.existsSync(path.dirname(store)),false);assert.deepEqual(fs.readdirSync(dir),['goal.json']);
  }
});

test('safe CDP diagnostics retain method and phase while omitting supplied data and unknown method names',t=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'paisley-cdp-error-'));t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const shim=path.join(root,'shim.cjs');
  for(const [phase,method,expected] of [['cdp.command','Page.getFrameTree',/ETIMEDOUT stage=cdp.command.*method=Page.getFrameTree/],['cdp.connect','PRIVATE_METHOD',/ETIMEDOUT stage=cdp.connect/],['PRIVATE_PHASE','PRIVATE_METHOD',/ETIMEDOUT stage=command.timeout/]]){
    fs.writeFileSync(shim,`require(${JSON.stringify(fromCLI.resolve('./lib/pc-session.cjs'))}).pages=async()=>{throw Object.assign(Error('PRIVATE_RAW'),{code:'ETIMEDOUT',cdpStage:${JSON.stringify(phase)},cdpMethod:${JSON.stringify(method)}})};`);
    const result=run(['host','pages','--target','chrome:PRIVATE_HOST'],['-r',shim]);
    assert.equal(result.status,1);assert.match(result.stderr,expected);assert(!result.stderr.includes('PRIVATE'));assert.match(result.stderr,/Do not blindly replay/);
  }
});

test('known Action input errors keep fixed fields and refuse before output or devices',t=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'paisley-action-error-'));t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const file=path.join(root,'PRIVATE_INPUT.json'),out=path.join(root,'out');fs.writeFileSync(file,JSON.stringify({type:'web-input',selector:'#PRIVATE'}));
  const result=run(['play','action','--file',file,'--target','android:offline/com.example.fixture','--out',out,'--plan']);
  assert.equal(result.status,1);assert.match(result.stderr,/ACTION_FIELD_MISSING stage=action.validate.*field=value/);assert(!result.stderr.includes('PRIVATE'));assert.equal(fs.existsSync(out),false);
});
test('checkpoint field errors remain before output/device I/O and disclose only the fixed field',t=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'paisley-cli-error-'));t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const file=path.join(root,'PRIVATE_FILE.json'),out=path.join(root,'out');
  fs.writeFileSync(file,JSON.stringify({schemaVersion:1,steps:[{type:'checkpoint',name:'PRIVATE_NAME',capture:['screenshot']}]}));
  const result=run(['play','journey','--file',file,'--target','android:offline-device/com.example.game','--out',out,'--plan']);
  assert.equal(result.status,1);assert.match(result.stderr,/UNSUPPORTED_CHECKPOINT_NAME stage=journey.validate.*field=name/);assert.equal(result.stderr.includes('PRIVATE'),false);assert.equal(result.stderr.includes(root),false);assert.equal(fs.existsSync(out),false);
  const invalid=run(['doctor','--PRIVATE_FLAG','PRIVATE_VALUE']);assert.equal(invalid.stderr.includes('PRIVATE'),false);
  assert.match(invalid.stderr,/INVALID_CLI_ARGUMENTS stage=cli.parse/);
});
test('unknown page listing failures expose stage without inventing a cause or leaking arbitrary errors',t=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'paisley-cli-error-'));t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const shim=path.join(root,'shim.cjs'),goalFile=fromCLI.resolve('./lib/pc-session.cjs');
  fs.writeFileSync(shim,`require(${JSON.stringify(goalFile)}).pages=async()=>{throw Object.assign(Error('PRIVATE_ERROR'),{code:'PRIVATE_CODE',cliOperation:'PRIVATE_STAGE',stack:'PRIVATE_STACK'})};`);
  const result=run(['host','pages','--target','chrome:PRIVATE_HOST'],['-r',shim]);
  assert.equal(result.status,1);assert.match(result.stderr,/COMMAND_FAILED stage=command/);assert.match(result.stderr,/cause unknown/);assert.equal(result.stderr.includes('PRIVATE'),false);
});
test('seconds is restricted to timed evidence and star watch without device I/O',t=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'paisley-seconds-'));t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const shim=path.join(root,'boundary.cjs');
  fs.writeFileSync(shim,`require(${JSON.stringify(fromCLI.resolve('./lib/evidence.cjs'))}).evidence=async options=>{console.log('BOUNDARY:'+JSON.stringify({profile:options.profile,logcatSeconds:options.logcatSeconds,recordSeconds:options.recordSeconds,deepSeconds:options.deepSeconds}));return {status:'complete',steps:[],completed:[]}};`);
  const common=['--target','android:offline-device/com.example.fixture','--out',path.join(root,'out')];
  for(const command of ['capture','performance']){
    const r=run(['evidence','--profile',command,...common,'--seconds','PRIVATE_SECONDS'],['-r',shim]);
    assert.equal(r.status,1);assert.match(r.stderr,/CLI_OPTION_NOT_APPLICABLE stage=cli.validate.*field=seconds/);assert.match(r.stderr,/omit --seconds/);
    assert(!r.stderr.includes('PRIVATE'));assert(!r.stdout.includes('BOUNDARY'));assert(!fs.existsSync(path.join(root,'out')));
  }
  for(const [command,extra,expected] of [['logcat',[],{profile:'logcat',logcatSeconds:2}],['record',[],{profile:'record',recordSeconds:2}],['performance',['--deep','--sensitive','yes'],{profile:'deep',deepSeconds:2}]]){
    const r=run(['evidence','--profile',command,...common,'--seconds','2',...extra],['-r',shim]);assert.equal(r.status,0,r.stderr);
    assert.deepEqual(JSON.parse(r.stdout.split('\n').find(v=>v.startsWith('BOUNDARY:')).slice(9)),expected);
  }
  const help=run(['--help','all']);assert.equal(help.status,0);
  const timed=help.stdout.split('\n').filter(v=>v.includes('--seconds'));
  assert.equal(timed.length,4);
  for(const line of timed)assert.match(line,/^  evidence --profile (?:record|logcat|performance --deep)|^star watch /);
  assert.match(help.stdout,/star watch .*\[--seconds 60\]/);
  assert.match(help.stdout,/logcat --target.*\[--seconds N\]/);assert.match(help.stdout,/record --target.*\[--seconds N\]/);
});
test('known installation input failures are actionable without disclosing the supplied path',t=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'paisley-install-errors-'));t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const dest=path.join(root,'PRIVATE_PARENT','dol-dev-tools-paisley-park');fs.mkdirSync(dest,{recursive:true});fs.writeFileSync(path.join(dest,'sentinel'),'unchanged');
  const existing=run(['install','--out',dest]);assert.equal(existing.status,1);assert.match(existing.stderr,/SKILL_TARGET_EXISTS stage=install.preflight.*field=out/);assert.match(existing.stderr,/target path that does not exist/);assert(!existing.stderr.includes(root));assert(!existing.stderr.includes('PRIVATE'));
  assert.equal(fs.readFileSync(path.join(dest,'sentinel'),'utf8'),'unchanged');
  const empty=path.join(root,'empty/dol-dev-tools-paisley-park');fs.mkdirSync(empty,{recursive:true});
  const refused=run(['install','--out',empty]);assert.equal(refused.status,1);assert.match(refused.stderr,/SKILL_TARGET_EXISTS.*target path that does not exist/);assert.deepEqual(fs.readdirSync(empty),[]);
  const invalid=run(['install','--out',path.join(root,'PRIVATE_WRONG')]);assert.equal(invalid.status,1);assert.match(invalid.stderr,/INVALID_SKILL_TARGET stage=install.preflight.*field=out/);assert.match(invalid.stderr,/target path that does not exist/);assert(!invalid.stderr.includes('PRIVATE'));
});
test('installation success reports file installation without guaranteeing host discovery',t=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'paisley-discovery-'));t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const result=run(['install','--out',path.join(root,'dol-dev-tools-paisley-park')]);assert.equal(result.status,0,result.stderr);
  assert(!result.stdout.includes('available on the next turn'));assert.match(result.stdout,/Host discovery is not verified/);assert.match(result.stdout,/SKILL_INSTALL.md/);
});
test('known timeouts do not claim device failure, cancellation or safe replay',t=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'paisley-timeout-'));t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const shim=path.join(root,'timeout.cjs');fs.writeFileSync(shim,`require(${JSON.stringify(fromCLI.resolve('./lib/pc-session.cjs'))}).pages=async()=>{throw Object.assign(Error('PRIVATE_TIMEOUT_PATH'),{code:'ETIMEDOUT'})};`);
  const result=run(['host','pages','--target','chrome:PRIVATE_HOST'],['-r',shim]);
  assert.equal(result.status,1);assert.match(result.stderr,/ETIMEDOUT stage=command.timeout/);assert.match(result.stderr,/not proof of device failure/);assert.match(result.stderr,/Do not blindly replay/);assert(!result.stderr.includes('PRIVATE'));
});
test('offline version, help and Skill installation do not load Gameplay dependencies',t=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'paisley-no-runtime-'));t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const shim=path.join(root,'no-runtime.cjs');
  fs.writeFileSync(shim,`const Module=require('node:module'),original=Module._load;Module._load=function(id,...args){if(id==='xstate'||id==='node:sqlite'||/game-runtime[.]cjs$/.test(id))throw Error('Unexpected Gameplay dependency');return original.call(this,id,...args)};`);
  for(const args of [['--version'],['--help'],['install','--out',path.join(root,'dol-dev-tools-paisley-park')]]){
    const result=run(args,['-r',shim]);assert.equal(result.status,0,result.stderr);
  }
});
test('incomplete Skill sources and owned write failures expose fixed recovery advice only',t=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'paisley-install-io-'));t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const sourceShim=path.join(root,'source.cjs');
  fs.writeFileSync(sourceShim,`const fs=require('node:fs'),read=fs.readFileSync;fs.readFileSync=function(file,...args){if(typeof file==='string'&&file.replaceAll('\\\\','/').endsWith('/agents/openai.yaml'))throw Object.assign(Error('PRIVATE_SOURCE_PATH'),{code:'EACCES'});return read.call(this,file,...args)};`);
  const source=run(['install','--out',path.join(root,'source/dol-dev-tools-paisley-park')],['-r',sourceShim]);
  assert.equal(source.status,1);assert.match(source.stderr,/SKILL_SOURCE_INCOMPLETE stage=install.preflight/);assert(!source.stderr.includes('PRIVATE'));assert(!fs.existsSync(path.join(root,'source')));
  const identityShim=path.join(root,'identity.cjs');
  fs.writeFileSync(identityShim,`const fs=require('node:fs'),mkdtemp=fs.mkdtempSync,lstat=fs.lstatSync;let stage;fs.mkdtempSync=function(...args){stage=mkdtemp.apply(this,args);return stage};fs.lstatSync=function(file,...args){if(file===stage)throw Object.assign(Error('PRIVATE_STAGE_PATH'),{code:'EIO'});return lstat.call(this,file,...args)};`);
  const identityParent=path.join(root,'identity'),identity=run(['install','--out',path.join(identityParent,'dol-dev-tools-paisley-park')],['-r',identityShim]);
  assert.equal(identity.status,1);assert.match(identity.stderr,/SKILL_INSTALL_INCOMPLETE stage=install.cleanup/);assert(!identity.stderr.includes('PRIVATE'));assert(!identity.stderr.includes(root));
  const retained=fs.readdirSync(identityParent);assert.equal(retained.length,1);assert(retained[0].startsWith('.dol-dev-tools-install-'));assert.deepEqual(fs.readdirSync(path.join(identityParent,retained[0])),[]);
  const writeShim=path.join(root,'write.cjs');fs.writeFileSync(writeShim,`const fs=require('node:fs');fs.writeFileSync=()=>{throw Object.assign(Error('PRIVATE_WRITE_PATH'),{code:'EACCES'})};`);
  const failed=run(['install','--out',path.join(root,'write/dol-dev-tools-paisley-park')],['-r',writeShim]);
  assert.equal(failed.status,1);assert.match(failed.stderr,/SKILL_INSTALL_FAILED stage=install.write/);assert.match(failed.stderr,/retry an unused target/);assert(!failed.stderr.includes('PRIVATE'));assert(!failed.stderr.includes(root));
});

test('initial PC refusal is actionable while arbitrary startup metadata stays private',t=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'paisley-startup-cli-'));t.after(()=>fs.rmSync(root,{recursive:true,force:true}));const shim=path.join(root,'shim.cjs');
 for(const reason of ['initial-empty-document','PRIVATE_REASON']){
  fs.writeFileSync(shim,`require(${JSON.stringify(fromCLI.resolve('./lib/pc-session.cjs'))}).start=async()=>{throw Object.assign(Error('PRIVATE_RAW'),{code:'PC_DOCUMENT_CHANGED',pcDocumentReason:${JSON.stringify(reason)},url:'PRIVATE_URL'})};`);
  const result=run(['host','start'],['-r',shim]);assert.equal(result.status,1);assert.match(result.stderr,/PC_DOCUMENT_CHANGED stage=pc.document/);assert.equal(result.stderr.includes('PRIVATE'),false);
  if(reason==='initial-empty-document'){assert.match(result.stderr,/reason=initial-empty-document/);assert.match(result.stderr,/startup-failure.json/)}else assert.equal(result.stderr.includes('reason='),false);
 }
});
test('owned PC cleanup uncertainty exposes a fixed phase and recovery advice without raw causes',t=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'paisley-cleanup-cli-'));t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 const shim=path.join(root,'shim.cjs');
 fs.writeFileSync(shim,`require(${JSON.stringify(fromCLI.resolve('./lib/pc-session.cjs'))}).start=async()=>{throw Object.assign(new AggregateError([Error('PRIVATE_PRIMARY'),Error('PRIVATE_CLEANUP')],'PRIVATE_MESSAGE',{cause:Error('PRIVATE_CAUSE')}),{code:'PC_CLEANUP_UNCONFIRMED'})};`);
 const result=run(['host','start','--file','PRIVATE_HTML','--chrome','PRIVATE_CHROME','--port','18784','--mode','headless','--out','PRIVATE_OUT'],['-r',shim]);
 assert.equal(result.status,1);assert.match(result.stderr,/PC_CLEANUP_UNCONFIRMED stage=pc.cleanup/);
 assert.match(result.stderr,/Retain/);assert.match(result.stderr,/No automatic cleanup retry/);
 assert.ok(!result.stderr.includes('PRIVATE'));assert.ok(!result.stderr.includes(root));
});

test('Android watch reports changed document or process without exposing the raw WebView identity',t=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'ge-changed-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const shim=path.join(root,'shim.cjs');
  for(const [code,hint] of [['ANDROID_DOCUMENT_CHANGED',/android\.document.*page ID/],['ANDROID_TARGET_CHANGED',/android\.target.*PID/]]){
    const watch=fromCLI.resolve('./lib/watch.cjs');
    fs.writeFileSync(shim,'require('+JSON.stringify(watch)+').run=async()=>{throw Object.assign(Error("PRIVATE_URL"),{code:'+JSON.stringify(code)+'})};');
    const r=run(['star','watch','--target','android:PRIVATE/com.example.game','--target-id','PRIVATE','--out',path.join(root,'out'),'--test-environment','yes'],['-r',shim]);
    assert.equal(r.status,1);
    assert.ok(r.stderr.includes(code));assert.match(r.stderr,hint);
    assert.doesNotMatch(r.stderr,/PRIVATE/);
    assert.equal(fs.existsSync(path.join(root,'out')),false);
  }
});

test('doctor lists only unavailable required checks, without printing tool paths or diagnosing a device',t=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'ge-cli-doctor-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const out=path.join(root,'report.json'),env={...process.env};
  for(const name of ['ADB','SCRCPY','ANDROID_CLI','PYTHON'])env['DOL_'+name]=path.join(root,'PRIVATE_MISSING_'+name);
  const brief=spawnSync(process.execPath,[cli,'doctor'],{env,encoding:'utf8',windowsHide:true});
  assert.equal(brief.status,1,brief.stderr);
  assert.match(brief.stdout,/Doctor partial/);
  assert.doesNotMatch(brief.stdout,/PRIVATE|output-parent/);
  assert.deepEqual(fs.readdirSync(root),[]);
  const r=spawnSync(process.execPath,[cli,'doctor','--out',out],{env,encoding:'utf8',windowsHide:true});
  assert.equal(r.status,1,r.stderr);
  assert.match(r.stdout,/Doctor partial/);
  assert.match(r.stdout,/Required checks unavailable: adb \(ENOENT\), devices \(ENOENT\)/);
  assert.doesNotMatch(r.stdout,/PRIVATE|scrcpy|offline|disconnected/i);
  assert.match(r.stdout,/PC Chrome.*host start --help/);
  const android=spawnSync(process.execPath,[cli,'doctor','--target','android:TEST/com.example.app','--out',path.join(root,'android.json')],{env,encoding:'utf8',windowsHide:true});
  assert.equal(android.status,1,android.stderr);
  assert.match(android.stdout,/Required checks unavailable: adb/);
  assert.doesNotMatch(android.stdout,/PC Chrome|host start|PRIVATE/);
  assert.deepEqual(JSON.parse(fs.readFileSync(out)).data.checks.filter(c=>c.required&&c.status==='unavailable').map(c=>c.name),['adb','devices']);
});

test('preview interrupted before first apply reports a stop, not invalid CSS',t=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'ge-early-stop-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const out=path.join(root,'first'),css=path.join(root,'PRIVATE.css'),shim=path.join(root,'stop.cjs');
  fs.writeFileSync(css,'button { color: red }');
  // Deliver Ctrl+C through the real CLI listener as the first screenshot finishes.
  // A process kill on Windows would skip the signal handler entirely.
  const pages=fromCLI.resolve('./lib/bound-page.cjs');
  fs.writeFileSync(shim,`require(`+JSON.stringify(pages)+`).use=async(_,fn)=>fn({
    host:'chrome',documentHash:'a'.repeat(64),
    async send(){
      process.emit('SIGINT');
      return {data:'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='};
    },
    async evaluate(){throw Error('No page change expected')}
  });`);
  const r=run(['inject','--target','chrome:PRIVATE','--test-environment','yes','--css',css,'--watch','1','--out',out],['-r',shim]);
  assert.equal(r.status,1,r.stderr);
  const m=JSON.parse(fs.readFileSync(path.join(out,'manifest.json')));
  assert.equal(m.status,'incomplete');assert.equal(m.applied,0);assert.equal(m.cleanup,'not-needed');
  assert.equal(fs.existsSync(path.join(out,'revision-0001')),false);
  assert.equal(fs.existsSync(path.join(out,'compare.html')),false);
  assert.match(r.stderr,/PATCH_WATCH_STOPPED.*before the first/i);
  assert.doesNotMatch(r.stderr,/PATCH_INPUT|PRIVATE|COMMAND_FAILED/);
});

test('compact help lists CLI features without loading any runtime, target or installer',t=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'ge-help-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const hook=path.join(root,'offline.cjs');
  fs.writeFileSync(hook,`
    const mod=require('node:module'),load=mod._load;
    mod._load=function(id,...args){
      if(/(?:cli-play|cli-host|pc-session|chrome-host|game-goal|game-store|install-skill|doctor|execution-context|xstate|node:sqlite|child_process|node:net|node:http)/.test(id))
        throw Error('unexpected runtime '+id);
      return load.call(this,id,...args);
    };
  `);
  const result=run(['--help','json'],['--require',hook]);
  assert.equal(result.status,0,result.stderr);
  const index=JSON.parse(result.stdout);
  assert.equal(index.schemaVersion,1);
  assert.equal(index.version,run(['--version']).stdout.trim());
  assert.equal(index.scope,'cli-only');
  assert.deepEqual(index.commands,Object.keys(fromCLI('./lib/cli-help.cjs').usage));
  assert.match(index.project.pack,/--file ge\.json.*--previous/);
  assert.match(index.project.verify,/--from DIR.*--host/);
  assert.match(run(['project','pack','--help']).stdout,/"checks":\["verify.mjs"\]/);
  assert.match(run(['project','verify','--help']).stdout,/--previous OLD_DIR/);
  assert.equal(index.play.fixture.android.identity,'dedicated-apk-sha256');
  assert.equal(index.play.fixture.externalRollback,false);
  assert.deepEqual(index.play.action.observeMs,{host:'chrome',min:1,max:5000});
  assert.equal(index.play.journey.observeMs,undefined);
  for(const mode of ['action','journey']) {
    assert.equal(index.play[mode].controlDiff,true);
    assert.equal(index.play[mode].text,true);
    assert.match(run(['play',mode,'--help']).stdout,/--format text/);
  }
  assert.equal(index.play.compare.offline,true);
  assert.equal(index.play.compare.actionGaps,true);
  assert.equal(index.star.watch.mainFrameDialog,true);
  assert.equal(index.star.watch.automaticReply,false);
  assert.ok(result.stdout.length < 1600);
  assert.equal(run(['--help','json','--target','chrome:PRIVATE_TARGET']).status,1);
  assert.equal(run(['--help','unknown']).status,1);
});

test('focused fixture help exposes both operations or exactly the requested one',()=>{
  for(const op of ['save','load']){
    const r=run(['play','fixture',op,'--help']);
    assert.equal(r.status,0,r.stderr);
    assert.match(r.stdout,new RegExp('^play fixture '+op+' --name'));
    assert.match(r.stdout,/--test-app/);
    assert.match(r.stdout,/--target-id/);
    assert.match(r.stdout,/--test-environment yes/);
    if(op==='load'){
      assert.match(r.stdout,/--out NEW_RUN_DIR/);
      assert.doesNotMatch(r.stdout,/--paths|play fixture save/);
    }else{
      assert.match(r.stdout,/--paths/);
      assert.doesNotMatch(r.stdout,/--out|play fixture load/);
    }
  }
  const both=run(['play','fixture','--help']);
  assert.match(both.stdout,/play fixture save/);
  assert.match(both.stdout,/play fixture load/);
  assert.equal(run(['play','fixture','unknown','--help']).status,1);
  assert.doesNotMatch(run(['play','journey','--help']).stdout,/--observe-ms|--probe/);
  assert.match(run(['play','action','--help']).stdout,/--observe-ms 1\.\.5000/);
});

test('brief plans and malformed options are offline and leave private inputs out of the terminal',t=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'ge-brief-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const file=path.join(root,'PRIVATE_ACTION.json'), out=path.join(root,'output');
  fs.writeFileSync(file,JSON.stringify({type:'web-click',selector:'#PRIVATE_ITEM'}));
  const args=['play','action','--file',file,'--target','android:PRIVATE_PHONE/com.example.app','--out',out,'--plan'];
  for(const flags of [['--format','xml'],['--format','text','--format','text'],['--observe-ms','20']]){
    const refused=run([...args,...flags]);
    assert.equal(refused.status,1);
    assert.doesNotMatch(refused.stderr,/PRIVATE_/);
    assert.equal(fs.existsSync(out),false);
  }
  const plan=run([...args,'--format','text']);
  assert.equal(plan.status,0,plan.stderr);
  assert.match(plan.stdout,/仅检查计划，共 1 步，未执行/);
  assert.doesNotMatch(plan.stdout,/PRIVATE_/);
});

test('brief observations keep unknown counts and focus distinct from zero and suppress raw data',()=>{
  const brief=fromCLI('./lib/play-summary.cjs');
  const unknown=brief.observe({controls:{visible:'PRIVATE_LABEL',hits:{blocked:0},truncated:true}});
  assert.match(unknown,/可见控件 未知（仅部分）/);
  assert.match(unknown,/被挡 0/);
  assert.doesNotMatch(unknown,/PRIVATE_LABEL/);
  const partial=brief.action({status:'dispatch-acknowledged',
    diff:{warnings:[],focus:null,macroErrorsAdded:null,consoleErrors:0,exceptions:0},
    stateDiff:{changed:0,complete:false}});
  const first={match:'same',previousDetached:false,focusWithin:true};
  assert.equal(brief.initialControl(first,{...first}),'');
  assert.match(brief.initialControl(first,{match:'missing',previousDetached:true,focusWithin:null}),/首次采样时仍匹配原控件/);
  assert.match(partial,/焦点未知/);
  assert.match(partial,/新增宏错误 未知/);
  assert.match(partial,/所选状态变化 0（仅部分可比）/);
  const stopped=brief.sequence({status:'partial',steps:[...Array.from({length:16},()=>({type:'wait',status:'completed'})),
    {status:'failed',type:'web-click',diagnostic:{code:'WEB_ACTION_REJECTED',reason:'covered'}}]});
  assert.match(stopped,/step-16.*WEB_ACTION_REJECTED.*covered/);
  assert.match(stopped,/不要重放/);
  const guarded=brief.sequence({status:'partial',steps:[
    {type:'web-activate',status:'completed'},
    {type:'web-click',status:'failed',outcome:'not dispatched; guard rejection acknowledged'},
  ]});
  assert.match(guarded,/step-0.*DOM 激活，跳过遮挡检查/);
  assert.match(guarded,/step-1.*未派发输入/);
});
