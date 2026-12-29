'use strict';
const {test}=require('node:test'), assert=require('node:assert/strict');
const fs=require('node:fs'), os=require('node:os'), path=require('node:path');
const {background,json,options,run}=require('./owned-chrome.cjs');
const {open}=require('./session-client.cjs');

function fixture(t){
  const root=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'ge-two-views-')));
  const index=path.join(root,'first script.html');
  fs.writeFileSync(index,`<!doctype html><script>
    const initial=[innerWidth,innerHeight,devicePixelRatio,localStorage.count||'fresh'];
    localStorage.count=String(1+Number(localStorage.count||0));
    </script><script src="/private-file.js?private-query"></script><output id="selected" style="display:block"></output>
    <button onclick="show('selected')">Choose</button>
    <button onclick="window.open(location.pathname+'#extra')">Extra tab</button><script>
    function show(s){document.getElementById('selected').textContent=initial.join(' ')+ ' '+localStorage.count+' '+s}
    show('default');
  </script>`);
  const args=(name,size)=>['host','start','--file',index,'--chrome',process.env.GE_TEST_CHROME||process.execPath,
    '--mode','headless','--port','auto','--viewport',size,'--out',path.join(root,name)];
  const close=[];
  t.after(async()=>{
    for(const stop of close)await stop();
    fs.rmSync(root,{recursive:true,force:true,maxRetries:5});
  });
  return {root,args,close};
}
test('only a fresh host accepts automatic ports and explicit bounded viewports',t=>{
  const {root,args}=fixture(t);
  for(const size of ['0x0','120x700','390X844','390x2561','390x844x1','PRIVATE_SIZE']){
    const r=run(args('bad',size),1);
    assert.match(r.stderr,/PC_VIEWPORT_INVALID/);
    assert.doesNotMatch(r.stderr,/PRIVATE_SIZE/);
  }
  const bad=args('bad','390x844');
  run([...bad,'--resume-from','PRIVATE'],1);
  bad[bad.indexOf('auto')]='18711';
  assert.match(run([...bad,'--resume-from','PRIVATE'],1).stderr,/PC_VIEWPORT_INVALID/);
  assert(!fs.existsSync(path.join(root,'bad')));
  assert.match(run(['host','start','--help']).stdout,/--port auto/);
});

test('fresh narrow and wide Chrome see the correct viewport on first execution, one load and independent state',options,async t=>{
  const {root,args,close}=fixture(t);
  async function start(name,w,h){
    const host=background(args(name,w+'x'+h));
    let info;
    close.unshift(async()=>{
      if(host.child.exitCode===null&&!host.child.signalCode){
        if(process.platform==='win32'&&info)process.kill(info.processId);
        else host.child.kill('SIGINT');
      }
      const done=await host.exit;
      assert.equal(done.code,0,done.errors);
    });
    info=await host.ready();
    assert.equal(info.resourceFiles,0);
    assert.equal(info.missingAtReady.scriptOrStyle404s,1);
    assert.match(info.missingAtReady.hint,/--asset/);
    assert.doesNotMatch(JSON.stringify(info),/private-file|private-query/);
    assert.deepEqual(info.viewport,{width:w,height:h,deviceScaleFactor:1,mobile:false});
    const record=json(info.hostFile);
    assert.equal(record.target.document.url,info.url);
    assert.deepEqual(record.viewport,info.viewport);
    const target=['--target','chrome:'+info.hostFile];
    const task=path.join(root,name+'-history');
    const s=await open({isolated:[...target,'--test-environment','yes','--task',task]},fn=>close.unshift(fn));
    const read=async status=>{
      const r=await s.request({op:'read',scope:'#selected'});
      assert.equal(r.text,[w,h,1,'fresh',1,status].join(' '));
      assert.equal(r.document,s.hello.document);
      assert.deepEqual(r.viewport,[w,h]);
    };
    await read('default');
    return {record,s,read,target,task};
  }
  const a=await start('a',390,844);
  const ref=(await a.s.request({op:'look'})).controls[0].ref;
  assert((await a.s.request({op:'click',ref})).ok);
  await a.read('selected');
  const b=await start('b',1100,820);
  for(const field of ['targetId','profileId','origin','browserId'])assert.notEqual(a.record.target[field],b.record.target[field]);
  const refused=run(['audit','--mode','contact-sheet',...a.target,'--out',path.join(root,'sheet')],1);
  assert.match(refused.stderr,/PC_VIEWPORT_INVALID/);
  await a.read('selected');
  await b.read('default');
  const wide=(await b.s.request({op:'look'})).controls[0].ref;
  assert((await b.s.request({op:'click',ref:wide})).ok);
  const query=['play','history','--task',a.task,'--summary','yes','--also',b.task];
  const summary=JSON.parse(run(query).stdout);
  assert.equal(summary.businessResult,'not-inferred');
  assert.deepEqual(summary.comparison,{sameDocument:false,sameProfile:false,sameDelivery:null});
  assert.deepEqual(summary.tasks.map(row=>row.launchViewport),['390x844','1100x820']);
  assert(summary.tasks.every(row=>row.verifiedSegments===1&&row.received===1&&row.stepMs>=0));
  assert.match(run([...query,'--format','text']).stdout,/目标收到点击 1\/1/);
  const same=JSON.parse(run([...query.slice(0,-1),a.task]).stdout);
  assert(same.comparison.sameProfile&&same.comparison.sameDocument);
  // An explicit trip through a different tab must not lose the original
  // target's fixed metrics, nor attribute them to the new tab.
  const extra=(await a.s.request({op:'look',labels:true})).controls.find(r=>r.label==='Extra tab');
  assert((await a.s.request({op:'click',ref:extra.ref})).ok);
  const original=a.record.target;
  let tab;
  for(let i=0;i<15&&!tab;i++){
    const pages=JSON.parse(run(['host','pages',...a.target]).stdout);
    tab=pages.find(p=>p.url===original.document.url+'#extra'&&p.targetId!==original.targetId);
    if(!tab)await new Promise(r=>setTimeout(r,100));
  }
  assert(tab);
  const other=path.join(root,'other.json'),back=path.join(root,'back.json');
  run(['host','bind',...a.target,'--target-id',tab.targetId,'--url',tab.url,'--out',other]);
  assert.equal(json(other).viewport,undefined);
  run(['host','bind','--target','chrome:'+other,'--target-id',original.targetId,'--url',original.document.url,'--out',back]);
  assert.deepEqual(json(back).viewport,a.record.viewport);
  const override=run(['audit','--mode','contact-sheet','--target','chrome:'+back,'--out',path.join(root,'second-sheet')],1);
  assert.match(override.stderr,/PC_VIEWPORT_INVALID/);
});
