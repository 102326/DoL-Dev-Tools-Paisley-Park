'use strict';
// Real CLI + Chrome. Intentionally terminate only our own input client, after
// release acknowledgement and before it can collect the page click witness.
const {background,json,port}=require('../../tests/owned-chrome.cjs');
const {spawnSync,execFileSync}=require('node:child_process');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const cli=process.env.GE_ARCHIVE_CLI||require.resolve('../../scripts/dol-dev.cjs');
const src=path.join(__dirname,'neutral','drawer');
async function main(){
  const root=path.resolve(process.argv[2]);
  assert(process.env.GE_TEST_CHROME);
  fs.mkdirSync(root,{mode:0o700});
  const file=name=>path.join(root,name);
  const write=(name,value)=>{fs.writeFileSync(file(name),typeof value==='string'?value:JSON.stringify(value),{flag:'wx'});return file(name)};
  const run=(args,expect=0)=>{
    const p=spawnSync(process.execPath,[cli,...args],{cwd:root,encoding:'utf8',timeout:132000});
    assert.equal(p.status,expect,p.stderr||p.stdout);
    return JSON.parse(p.stdout);
  };
  const ref=run(['project','pack','--file',path.join(src,'ge.json'),'--out','delivery']);
  execFileSync(process.env.DOL_PYTHON||(process.platform==='win32'?'python':'python3'),
    ['-m','zipfile','-e',file('delivery/mod.zip'),file('installed')]);
  const resources=write('resources.json',{schemaVersion:1,resources:[{urlPath:'/entry.js',file:file('installed/entry.js')}]});
  const owner=background(['host','start','--file',path.join(src,'index.html'),'--resources',resources,
    '--chrome',process.env.GE_TEST_CHROME,'--mode','headless','--port',await port(),'--out',file('host')]);
  let start;
  try {
    start=await owner.ready();
    const target=['--target','chrome:'+start.hostFile];
    const isolated=[...target,'--test-environment','yes'];
    const fixture=run(['play','fixture','save','--name','zero','--paths','$readings,$opens,$closed',...target]);
    run(['play','fixture','load','--name','zero',...isolated,'--out','task']);
    write('task/author.md','观察天气站记录。每次增加一条读数，累计 200 条，打开一次抽屉，然后用 Finish log 完成记录。核对计数、抽屉打开次数与提交结果。遇到断连先看当前页面，不要重放。只使用隔离测试副本。');
    write('task/notes.md','技术观察与待核实判断分开。原始证据保留，记录这轮执行中没有观察到的内容。');
    const plan=write('add.json',{schemaVersion:1,steps:Array.from({length:50},()=>({type:'web-activate',selector:'#add'}))});
    const args=['play','journey',...isolated,'--task','task','--round','north','--delivery','delivery','--file'];
    const begin=Date.now();
    for(let i=0;i<4;i++){
      assert.equal(run([...args,plan]).completed,50);
    }
    const open=write('drawer.json',{schemaVersion:1,steps:[{type:'web-click',selector:'#drawer'}]});
    const preload=write('disconnect.cjs',`
      const {StatementSync}=require('node:sqlite'),original=StatementSync.prototype.run;
      StatementSync.prototype.run=function(...params){
        const result=original.apply(this,params);
        if(params[1]===201&&params[2]==='in-progress'&&JSON.parse(params[3]).pointer==='released')
          process.kill(process.pid,'SIGKILL');
        return result;
      }`);
    const killed=spawnSync(process.execPath,['-r',preload,cli,...args,open],{cwd:root,timeout:30000});
    assert.ok(killed.signal==='SIGKILL'||(process.platform==='win32'&&killed.status!==0),String(killed.stderr));
    const latest=run(['play','history','--task','task'],2);
    assert.equal(latest.last.step,201);
    assert.equal(latest.last.page,'unknown');
    assert.equal(latest.last.dispatch,'acknowledged');
    assert.equal(latest.confirmed.step,200);
    assert.equal(latest.loaded.sha256,ref.sha256);
    assert.equal(latest.fixture,fixture.fixture);
    console.log(JSON.stringify({ready:true,completed:latest.confirmed.step,missing:latest.last.step,
      durationMs:Date.now()-begin,history:'task',hostStillRunning:process.argv.includes('--hold')}));
    if(process.argv.includes('--hold')){
      // For an independent handoff. No daemon or operation is resumed automatically.
      await new Promise(resolve=>{
        const done=()=>{clearTimeout(timer);process.stdin.pause();resolve()};
        const timer=setTimeout(done,15*60*1000);
        process.stdin.once('data',done);
        process.once('SIGINT',done);
      });
      const final=json(file('task/end.json'));
      assert.equal(final.kind,'end');
      assert.deepEqual(Object.fromEntries(final.state.rows),{'$readings':200,'$opens':1,'$closed':true});
      const current=run(['play','history','--task','task']);
      assert.equal(current.endpoint,'recorded');
      assert.equal(current.last.step,202);
      assert.equal(current.last.page,'click');
      assert.equal(current.outsideHistory,0);
      assert.deepEqual(current.recentGaps,[5]);
      assert.equal(run(['play','history','--task','task','--segment','5'],2).last.page,'unknown');
      console.log(JSON.stringify({handoffEndpoint:true,finalStep:current.last.step,unclosed:current.recentGaps}));
    }
  } finally{
    if(process.platform==='win32'&&start)process.kill(start.processId);
    else owner.child.kill('SIGINT');
    const stopped=await owner.exit;
    assert.equal(stopped.code,0,stopped.errors);
  }
}
main().catch(e=>{console.error(e);process.exitCode=1});
