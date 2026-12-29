const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const journey=require('../scripts/lib/journey.cjs');
const documentClient=require('./fixtures/document-client.cjs');
function fixture(t){const root=fs.mkdtempSync(path.join(os.tmpdir(),'dol-journey-'));t.after(()=>fs.rmSync(root,{recursive:true,force:true}));return root}
const options=out=>({serial:'offline-device',package:'com.example.game',out,targetId:'page','test-app':require.resolve('./fixtures/journey-app.json'),testEnvironment:true});
function adbFixture(){
  const calls=[];let forwarded=false;
  const adb=async(...args)=>{
    calls.push(args);const text=args.join(' ');
    if(text==='shell am get-current-user')return Buffer.from('0');
    if(text==='shell pm path --user 0 com.example.game')return Buffer.from('package:/data/app/test/base.apk');
    if(text==='shell sha256sum /data/app/test/base.apk')return Buffer.from('a'.repeat(64)+'  /data/app/test/base.apk');
    if(text==='shell pm list packages -U --user 0 com.example.game')return Buffer.from('package:com.example.game uid:10101');
    if(text==='shell ps -p 123 -o UID,PID')return Buffer.from(' UID PID\n10101 123');
    if(text==='get-state')return Buffer.from('device');
    if(text.includes('ro.product.model'))return Buffer.from('test');
    if(text.includes('ro.build.version.release'))return Buffer.from('16');
    if(text.includes('date +%s'))return Buffer.from('1790000000');
    if(text.startsWith('shell dumpsys package'))return Buffer.from('versionName=1.0 versionCode=1');
    if(text.startsWith('shell pidof'))return Buffer.from('123');
    if(text==='shell cat /proc/net/unix')return Buffer.from('@webview_devtools_remote_123');
    if(text==='forward tcp:0 localabstract:webview_devtools_remote_123'){forwarded=true;return Buffer.from('55555')}
    if(text==='forward --list')return Buffer.from(forwarded?'offline-device tcp:55555 localabstract:webview_devtools_remote_123\n':'');
    if(text==='forward --remove tcp:55555'){forwarded=false;return Buffer.alloc(0)}
    if(text==='exec-out screencap -p'){const png=Buffer.alloc(24);Buffer.from([137,80,78,71,13,10,26,10]).copy(png);png.writeUInt32BE(1,16);png.writeUInt32BE(1,20);return png}
    return Buffer.alloc(0);
  };return {adb,calls};
}
const load=steps=>({plan:{schemaVersion:1,steps},sha256:'a'.repeat(64)});

test('Android web-step adapter samples the original bound object and releases it after ACK, including on evidence failure', async t => {
  const root = fixture(t);
  for (const failure of [false, true]) {
    const f = adbFixture(), out = path.join(root, failure ? 'interrupted' : 'observed');
    const calls = [];
    let emit;
    const report = await journey.run({ ...options(out), observeWebSteps: true, targetId: 'page' },
      load([{ type:'web-focus', selector:'#test' }]), {
        adb: f.adb,
        connect: async (_url, _timeout, onEvent, target) => {
          assert.equal(target, 'page');
          emit = onEvent;
          return documentClient({
            close() {},
            async send(method, params) {
              if (method === 'Runtime.evaluate') {
                calls.push('before');
                assert.equal(params.uniqueContextId, 'fixture-context');
                assert.ok(params.expression.includes(JSON.stringify('#test')), 'sample the requested control');
                return { result:{ type:'function', objectId:'original' } };
              }
              if (method === 'Runtime.callFunctionOn') {
                calls.push('after');
                assert.equal(params.objectId, 'original');
                if (failure) throw Error('evidence channel unavailable');
                return { result:{ value:{
                  focus:{before:'button#old', after:'body', fellBackToBody:true, previousDetached:true},
                  control:{match:'different', previousDetached:true, focusWithin:false, label:'private-label'},
                  macroErrors:{added:0}, variables:{changed:1},
                } } };
              }
              if (method === 'Runtime.releaseObject') {
                assert.equal(params.objectId, 'original');
                calls.push('release');
              }
              return {};
            },
          }, onEvent);
        },
        executeAction: async ctx => {
          calls.push('dispatch');
          ctx.markSideEffect();
          emit('Runtime.consoleAPICalled', { type:'error', args:[{ value:'private-log' }] });
        },
      });
    assert.deepEqual(calls, ['before', 'dispatch', 'after', 'release']);
    const entry = report.steps[0];
    const brief = require('../scripts/lib/play-summary.cjs').sequence(report);
    assert.doesNotMatch(brief, /#test|#old|private-|channel unavailable/);
    if (failure) {
      assert.match(brief, /已收到回执，观察不完整/);
      assert.notEqual(report.status, 'complete');
      assert.match(entry.outcome, /acknowledged.*incomplete/);
      assert.equal(entry.diff, undefined);
    } else {
      assert.equal(report.status, 'complete');
      const signal = JSON.parse(fs.readFileSync(path.join(out, 'step-0-diff.json')));
      assert.equal(signal.consoleErrors, 1);
      assert.equal(signal.focus.before, 'button#old');
      assert.equal(entry.diff.focus.before, 'button');
      assert.match(signal.documentHash, /^[a-f\d]{64}$/);
      assert.equal(entry.diff.focus.after, 'body');
      assert.equal(entry.diff.focus.previousDetached, true);
      assert.deepEqual(entry.diff.control, {match:'different', previousDetached:true, focusWithin:false});
      assert.deepEqual(signal.control, entry.diff.control);
      assert.match(brief, /匹配另一控件，原控件已移除，焦点在当前控件外/);
      assert.doesNotMatch(JSON.stringify(signal), /private-log|private-label/);
    }
    assert.ok(f.calls.some(a => a.join(' ') === 'forward --remove tcp:55555'));
  }
});

test('Journey diagnostics are additive and do not change legacy timeout categories or Unknown',async t=>{
  const root=fixture(t);
  for(const [code,stage,reason,mark] of [
    ['CDP_DISCOVERY_TIMEOUT','cdp.discovery','step-failed',false],
    ['ETIMEDOUT','cdp.discovery','deadline-or-command-timeout',false],
    ['CDP_CONNECT_TIMEOUT','cdp.connect','step-failed',false],
    ['ETIMEDOUT','cdp.command','deadline-or-command-timeout',true],
  ]){
    const f=adbFixture();let attempts=0;
    const report=await journey.run(options(path.join(root,stage+'-'+code)),load([{type:'home'},{type:'home'}]),{adb:f.adb,executeAction:async ctx=>{
      attempts++;if(mark)ctx.markSideEffect();throw Object.assign(Error('PRIVATE_RAW'),{code,cdpStage:stage,cdpMethod:'Runtime.evaluate'});
    }});
    assert.equal(attempts,1);assert.equal(report.steps.length,1);assert.equal(report.steps[0].reason,reason);
    assert.equal(report.steps[0].diagnostic.stage,stage);
    if(mark){
      assert.match(report.steps[0].outcome,/unknown/);
      assert.match(require('../scripts/lib/play-summary.cjs').sequence(report),/可能已产生效果，请先核对/);
    }else assert.equal(report.steps[0].outcome,undefined);
    assert(!JSON.stringify(report).includes('PRIVATE'));
  }
});
test('Journey validates the full plan before output and plan mode makes no device calls',async t=>{
  const root=fixture(t),f=adbFixture();
  const loaded=load([{type:'web-input',selector:'#test',value:'private-text'},{type:'wait',milliseconds:1}]);
  const r=await journey.run({...options(path.join(root,'plan')),plan:true},loaded,{adb:f.adb});
  assert.equal(r.status,'planned');assert.equal(f.calls.length,0);assert.equal(JSON.stringify(r).includes('private-text'),false);
  await assert.rejects(journey.run({...options(path.join(root,'unauthorized')),testEnvironment:false},loaded,{adb:f.adb}),/test environment/);
  await assert.rejects(journey.run(options(path.join(root,'bad')),load([{type:'home'},{type:'arbitrary-js'}]),{adb:f.adb}),/Invalid action/);
  assert.equal(fs.existsSync(path.join(root,'bad')),false);
  assert.throws(()=>journey.validate({schemaVersion:1,steps:[{type:'checkpoint',capture:['timeline'],scope:'#x'}]}));
  assert.equal(journey.validate({schemaVersion:1,scope:'#x',steps:[{type:'checkpoint',capture:['timeline','storage','selector-health'],timelineMs:20}]}).steps.length,1);
});
test('Journey preserves successful checkpoint files and stops after a later failed collector',async t=>{
  const root=fixture(t),f=adbFixture();let actions=0;
  const report=await journey.run(options(path.join(root,'capture')),load([{type:'checkpoint',scope:'#x',capture:['screenshot','dom']},{type:'home'}]),{
    adb:f.adb,connect:async(_e,_t,onEvent)=>documentClient({close(){},send:async()=>({}),evaluate:async()=>{throw Error('private exception')}},onEvent),executeAction:async()=>{actions++},
  });
  assert.equal(report.status,'partial');assert.equal(actions,0);assert.equal(report.steps.length,1);
  assert.equal(report.steps[0].artifacts[0].filename,'step-0-screenshot.png');
  assert.ok(fs.existsSync(path.join(root,'capture/step-0-screenshot.png')));
  assert.ok(f.calls.some(a=>a.join(' ')==='forward --remove tcp:55555'));
  assert.equal(JSON.stringify(report).includes('private exception'),false);
});

test('Journey preserves incomplete requested timeline and stops subsequent actions',async t=>{
 const root=fixture(t),f=adbFixture();let actions=0;
 const report=await journey.run(options(path.join(root,'timeline-failure')),load([{type:'checkpoint',scope:'#x',capture:['timeline'],timelineMs:20},{type:'home'}]),{adb:f.adb,connect:async(_e,_t,onEvent)=>documentClient({close(){},send:async()=>({}),evaluate:async()=>({capabilities:{cleanupConflicts:1}})},onEvent),executeAction:async()=>actions++});
 assert.equal(report.status,'partial');assert.equal(report.steps[0].status,'failed');assert.equal(actions,0);assert.ok(fs.existsSync(path.join(root,'timeline-failure/step-0-timeline.json')));
});

test('Journey detached checkpoint forwards its bounded CDP response option and continues after cleanup',async t=>{
 const root=fixture(t),f=adbFixture(),calls=[];let actions=0;
 const report=await journey.run(options(path.join(root,'detached')),load([{type:'checkpoint',capture:['leak-probe']},{type:'home'}]),{
  adb:f.adb,connect:async(_e,_t,onEvent)=>documentClient({close(){},send:async(method,params,settings)=>{
   calls.push({method,settings});
   if(method==='Performance.getMetrics')return{metrics:[{name:'JSHeapUsedSize',value:10}]};
   if(method==='Memory.getDOMCounters')return{nodes:20,documents:1,jsEventListeners:2};
   if(method==='DOM.getDetachedDomNodes')return{detachedNodes:[]};return{};
  }},onEvent),executeAction:async()=>actions++
 });
 assert.equal(report.status,'complete');assert.equal(actions,1);
 assert.equal(calls.find(c=>c.method==='DOM.getDetachedDomNodes').settings.maxResponseBytes,64*1024*1024);
 assert.ok(calls.find(c=>c.method==='DOM.disable'));
});
test('Journey deadline prevents subsequent side effects and marks the dispatched result unknown',async t=>{
  // Advance time after dispatch; fixture filesystem setup must not consume the action window.
  t.mock.timers.enable({apis:['setTimeout','Date'],now:Date.now()});
  const root=fixture(t),f=adbFixture();let count=0;
  const loaded=load([{type:'home'},{type:'home'}]);loaded.plan.timeoutMs=30;
  const report=await journey.run(options(path.join(root,'deadline')),loaded,{adb:f.adb,executeAction:async ctx=>{
    count++;ctx.markSideEffect();await new Promise(resolve=>{setTimeout(resolve,50);t.mock.timers.tick(50)});assert.equal(ctx.timedOut,true);ctx.assertActive();
  }});
  assert.equal(count,1);assert.equal(report.steps.length,1);assert.equal(report.steps[0].outcome,'unknown; side effect may have occurred');
  assert.equal(report.status,'failed');
});
test('Journey records disconnect ambiguity and cleanup failures without leaking errors',async t=>{
  const root=fixture(t),f=adbFixture();
  const report=await journey.run(options(path.join(root,'disconnect')),load([{type:'home'}]),{adb:f.adb,executeAction:async ctx=>{
    ctx.markSideEffect();ctx.cleanup.push(async()=>{throw Error('private-restore-error')});throw Error('private-disconnect');
  }});
  assert.match(report.steps[0].outcome,/unknown/);assert.ok(report.cleanup.some(c=>c.status==='failed'));
  assert.equal(JSON.stringify(report).includes('private'),false);
});
test('Journey reports uncertain forwarding ownership and never guesses a removal',async t=>{
  const root=fixture(t),f=adbFixture(),original=f.adb;
  const adb=async(...args)=>{if(args[0]==='forward'&&args[1]==='tcp:0')throw Object.assign(Error('lost stdout'),{code:'ETIMEDOUT'});return original(...args)};
  const report=await journey.run(options(path.join(root,'forward-unknown')),load([{type:'wait',selector:'#x',condition:'exists',timeoutMs:1000}]),{adb});
  assert.ok(report.cleanup.some(c=>c.reason?.startsWith('ownership-unknown')));
  assert.equal(f.calls.some(a=>a[0]==='forward'&&a[1]==='--remove'),false);
});

test('Journey preserves a collector command budget and cancellation without dispatching later steps',async t=>{
 const root=fixture(t),f=adbFixture(),child=new AbortController(),settings=[];
 f.adb.execute=async(args,options)=>{settings.push(options);if(options.signal.aborted)throw Error('cancelled command');return f.adb(...args)};
 let actions=0;
 const result=await journey.run(options(path.join(root,'collector-budget')),load([{type:'home'},{type:'home'}]),{adb:f.adb,executeAction:async ctx=>{
  actions++;child.abort();await ctx.adb.execute(['get-state'],{timeout:123,signal:child.signal});
 }});
 assert.equal(actions,1);assert.equal(result.steps.length,1);assert.equal(result.status,'failed');
 assert.equal(settings.at(-1).timeout,123);assert.equal(settings.at(-1).signal.aborted,true);
});

function chromeFixture(t) {
  const root=fixture(t),profilePath=path.join(root,'profile');fs.mkdirSync(profilePath);const profile=fs.realpathSync(profilePath);
  const profileId=require('node:crypto').createHash('sha256').update(profile).digest('hex');
  const target={host:'chrome',profileId,browserId:'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',processId:123,endpoint:'http://127.0.0.1:9222',targetId:'page',origin:'http://127.0.0.1:8000',profilePath:profile,document:{frameId:'frame',loaderId:'loader',url:'http://127.0.0.1:8000/index.html#scene',uniqueContextId:'context'}};
  const isolationId='f'.repeat(32); fs.writeFileSync(path.join(profile,'.ge-test-profile'),isolationId);
  const file=path.join(root,'host.json');fs.writeFileSync(file,JSON.stringify({format:'paisley-owned-chrome',version:1,isolationId,profilePath:profile,executable:'/chrome',resourceDigest:'a'.repeat(64),target}));
  return {root,file,target,options:out=>({host:'chrome','host-file':file,out,testEnvironment:true})};
}
function fakeChrome({evaluate=async()=>({ok:true}),send=async()=>({}),open=async()=>{}}={}) {
  let closes=0;const capture={snapshot:()=>({console:[],network:[],omittedConsole:0,omittedNetwork:0})};
  const host={capture,async open(){await open();return host},async assertBound(){},evaluate,send,close(){closes++}};
  return {host,get closes(){return closes}};
}
test('Chrome Journey executes shared web actions, waits and checkpoints without Android',async t=>{
 const f=chromeFixture(t),calls=[];
 const png=Buffer.alloc(24);Buffer.from([137,80,78,71,13,10,26,10]).copy(png);png.writeUInt32BE(1,16);png.writeUInt32BE(1,20);
 const mock=fakeChrome({evaluate:async source=>{calls.push(source);if(source.includes('waitProbe'))return {satisfied:true};if(source.includes('querySelectorAll')&&source.includes('node.click()'))return {ok:true};return {}},send:async method=>method==='Page.captureScreenshot'?{data:png.toString('base64')}: {}});
 const r=await journey.run(f.options(path.join(f.root,'run')),load([{type:'wait',selector:'#a',condition:'exists',timeoutMs:100},{type:'web-activate',selector:'#a'},{type:'checkpoint',scope:'body',capture:['screenshot','dom','css','console','network']}]),{chromeHostFactory:()=>mock.host,adb:async()=>{throw Error('Android called')}});
 assert.equal(r.status,'complete');assert.equal(r.host,'chrome');assert.equal(r.steps.length,3);assert.equal(r.steps[2].artifacts.length,5);assert.equal(mock.closes,1);assert.equal(r.cleanup[0].status,'completed');assert.ok(calls.some(s=>s.includes('node.click()')));
});
test('Chrome Journey rejects native action before output and preserves unsupported checkpoint before stopping',async t=>{
 const f=chromeFixture(t),native=path.join(f.root,'native');
 await assert.rejects(journey.run(f.options(native),load([{type:'home'}])),/Unsupported Chrome action/);assert.equal(fs.existsSync(native),false);
 let evaluations=0;const mock=fakeChrome({evaluate:async()=>{evaluations++;return {ok:true}}});
 const out=path.join(f.root,'unsupported');const r=await journey.run(f.options(out),load([{type:'checkpoint',capture:['performance']},{type:'web-click',selector:'#a'}]),{chromeHostFactory:()=>mock.host});
 assert.equal(r.status,'partial');assert.equal(r.steps.length,1);assert.equal(evaluations,0);
 assert.equal(JSON.parse(fs.readFileSync(path.join(out,'step-0-performance.json'))).data.collectorStatus,'unsupported');
});
test('Chrome deadline closes transport and preserves uncertain action without dispatching another',async t=>{
 t.mock.timers.enable({apis:['setTimeout','Date'],now:Date.now()});
 const f=chromeFixture(t);let attempts=0;
 const mock=fakeChrome({evaluate:async()=>{attempts++;assert.equal(mock.closes,0);await new Promise(r=>{setTimeout(r,50);t.mock.timers.tick(50)});assert.ok(mock.closes>=1);return {ok:true}}});
 const loaded=load([{type:'web-activate',selector:'#a'},{type:'web-click',selector:'#a'}]);loaded.plan.timeoutMs=20;
 const r=await journey.run(f.options(path.join(f.root,'deadline')),loaded,{chromeHostFactory:()=>mock.host});
 assert.equal(attempts,1);assert.equal(r.steps.length,1);assert.match(r.steps[0].outcome,/unknown/);assert.ok(mock.closes>=1);
});
test('Chrome supported storage, environment and performance use the bound host',async t=>{
 const f=chromeFixture(t),methods=[];
 const mock=fakeChrome({evaluate:async source=>source.includes('indexedDB')?{source:'storage',local:{status:'available'},session:{status:'available'},indexedDB:{status:'available'}}:{mods:{status:'unavailable'}},send:async method=>{methods.push(method);if(method==='Browser.getVersion')return {product:'Chrome/1',protocolVersion:'1',jsVersion:'1'};if(method==='Performance.getMetrics')return {metrics:[{name:'JSHeapUsedSize',value:1},{name:'Nodes',value:2},{name:'JSEventListeners',value:3}]};if(method==='Memory.getDOMCounters')return {nodes:2,jsEventListeners:3};return {}}});
 const r=await journey.run(f.options(path.join(f.root,'evidence')),load([{type:'checkpoint',capture:['storage','environment','web-performance']}]),{chromeHostFactory:()=>mock.host});
 assert.equal(r.status,'complete');assert.equal(r.steps[0].artifacts.length,3);assert.ok(methods.includes('Performance.disable'));
});
test('Chrome host open exceeding deadline is closed and cannot dispatch',async t=>{
 t.mock.timers.enable({apis:['setTimeout','Date'],now:Date.now()});
 const f=chromeFixture(t);let opens=0,calls=0;
 const mock=fakeChrome({open:()=>new Promise(r=>{opens++;setTimeout(r,35);t.mock.timers.tick(35)}),evaluate:async()=>{calls++;return {ok:true}}});
 const loaded=load([{type:'web-click',selector:'#a'}]);loaded.plan.timeoutMs=10;
 const r=await journey.run(f.options(path.join(f.root,'open-timeout')),loaded,{chromeHostFactory:()=>mock.host});
 assert.equal(opens,1);assert.equal(calls,0);assert.equal(r.steps.length,1);assert.equal(r.steps[0].outcome,undefined);assert.ok(mock.closes>=1);
});
test('Chrome records uncertainty before an action can dispatch',async t=>{
 const f=chromeFixture(t),out=path.join(f.root,'intent');const mock=fakeChrome({evaluate:async()=>{
  const pending=JSON.parse(fs.readFileSync(path.join(out,'manifest.json')));assert.match(pending.steps[0].outcome,/unknown/);return {ok:true};
 }});
 const r=await journey.run(f.options(out),load([{type:'web-activate',selector:'#a'}]),{chromeHostFactory:()=>mock.host});
 assert.equal(r.status,'complete');assert.equal(r.steps[0].outcome,undefined);
});
test('CLI Chrome plan accepts the owned host and rejects mixed Android options',async t=>{
 const f=chromeFixture(t),plan=path.join(f.root,'action.json');fs.writeFileSync(plan,JSON.stringify({type:'web-click',selector:'#a'}));
 const run=require('node:child_process').spawnSync,cli=path.resolve(__dirname,'../scripts/dol-dev.cjs');
 const args=[cli,'play','action','--file',plan,'--target','chrome:'+f.file,'--out',path.join(f.root,'plan'),'--plan'];
 const result=run(process.execPath,args,{encoding:'utf8'});assert.equal(result.status,0,result.stderr);assert.equal(JSON.parse(fs.readFileSync(path.join(f.root,'plan/manifest.json'))).status,'planned');
 const mixed=run(process.execPath,[...args,'--serial','device'],{encoding:'utf8'});assert.notEqual(mixed.status,0);
});

test('a task records each Android document, retires the old binding on restart and binds on demand',async t=>{
  const tasks=require('../scripts/lib/play-task.cjs');
  const pages=require('../scripts/lib/bound-page.cjs');
  const root=fixture(t);
  const web={type:'web-activate',selector:'#drawer'},restart={type:'restart'};
  for(const [name,steps] of [['reopen',[web,restart,web]],['closed',[web,restart]],['cold',[restart,web]]]){
    const f=adbFixture(),task=path.join(root,name);
    const o={...options(undefined),task};
    const log=await tasks.begin(o,steps.length);
    const seen=[];
    let generation=0,connects=0;
    try{
      const report=await journey.run({...o,out:log.out,taskLog:log},load(steps),{
        adb:f.adb,
        connect:async(_endpoint,_ms,onEvent,target)=>{
          assert.equal(target,'page');
          connects++;
          const n=generation;
          return {close(){},async send(method){
            if(method==='Runtime.enable')onEvent('Runtime.executionContextCreated',{context:{id:1,uniqueId:'ctx-'+n,auxData:{isDefault:true,frameId:'page'}}});
            if(method==='Page.getFrameTree')return {frameTree:{frame:{id:'page',loaderId:'loader-'+n,url:'https://fixture.invalid/',urlFragment:''}}};
            return {};
          }};
        },
        executeAction:async(ctx,step)=>{
          if(step.type==='restart')generation++;
          else{await ctx.ensureWebview();seen.push(pages.documentHash(ctx))}
          ctx.markSideEffect();
        }
      });
      assert.equal(report.status,'complete');
      assert.equal(connects,seen.length);
      assert.equal(seen.length,steps.length-1);
      if(seen.length===2)assert.notEqual(seen[0],seen[1]);
      const expected=name==='closed'?null:seen.at(-1);
      const history=tasks.inspect(task);
      assert.equal(history.document,expected);
      assert.deepEqual(report.steps.filter(s=>s.type===web.type).map(s=>s.document),seen);
      assert.equal(history.lastInput.document,expected);
    }finally{log.close()}
  }
});
