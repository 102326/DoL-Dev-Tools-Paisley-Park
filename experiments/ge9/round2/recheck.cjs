'use strict';
// Independent of the participants' scripts and of GE's action/summary code.
// Inputs must be reviewed local neutral programs. Not a sandbox for unknown ZIPs.
const assert = require('node:assert/strict');
const {spawn, execFileSync} = require('node:child_process');
const {once} = require('node:events');
const {createInterface} = require('node:readline');
const {setTimeout:wait} = require('node:timers/promises');
const fs = require('node:fs'), path = require('node:path');
const {fresh,sha,json,put,command} = require('../trial.cjs');
const {connect} = require('../../../scripts/lib/cdp.cjs');
const baseline = require('./baseline.cjs');
const cli = process.env.GE_ARCHIVE_CLI || require.resolve('../../../scripts/dol-dev.cjs');

function readRoute(cwd,hostFile) {
  const lines=execFileSync(process.execPath,[cli,'play','session','--target','chrome:'+hostFile,'--test-environment','yes'],{
    cwd,encoding:'utf8',timeout:30000,windowsHide:true,
    input:'{"op":"read","scope":"#route"}\n{"op":"close"}\n'
  }).trim().split('\n').map(line=>JSON.parse(line));
  assert.equal(lines.length,3);
  const [ready,view,end]=lines;
  assert(ready.ready&&ready.document&&view.document===ready.document&&end.closing);
  assert(view.ok&&view.complete&&end.summary.completeReads===1&&end.summary.clickRequests===0);
  assert(Object.values(end.summary.notices).every(n=>n===0));
  return {document:view.document,selected:view.text.includes('河湾线')};
}

async function run([kind, archive, source, size, output, ...options]) {
  assert(['create','update','photo-old','photo-new','station-old','station-partial','station'].includes(kind));
  // Post-trial diagnostic only. The frozen comparison uses no switches.
  const restore=kind==='station'&&options.length===1&&options[0]==='--after-load';
  const single=restore||options.length===1&&options[0]==='--asset';
  assert(single||!options.length);
  assert(['390x844','1100x820'].includes(size) && process.env.GE_TEST_CHROME);
  const station=kind.startsWith('station'), narrow=size==='390x844';
  const root=fresh(output), file=name=>path.join(root,name);
  const zip=sha(fs.readFileSync(archive));
  const data=execFileSync(process.env.DOL_PYTHON||(process.platform==='win32'?'python':'python3'),['-I','-c',
    'import sys,zipfile\nwith zipfile.ZipFile(sys.argv[1]) as z:\n if z.namelist()!=["entry.js"] or z.infolist()[0].file_size>1048576: raise ValueError()\n sys.stdout.buffer.write(z.read("entry.js"))',path.resolve(archive)],{maxBuffer:2*1024*1024});
  assert(data.equals(fs.readFileSync(source)));
  const entry=file('entry.js');
  fs.writeFileSync(entry,data,{flag:'wx'});
  fs.copyFileSync(path.join(__dirname,'../neutral',station?'transfer':'','index.html'),file('index.html'));
  const resources=single?['--asset',entry]:['--resources',put(file('resources.json'),{schemaVersion:1,resources:[{file:entry,urlPath:'/entry.js'}]})];
  const owner=spawn(process.execPath,[cli,'host','start','--chrome',process.env.GE_TEST_CHROME,'--mode','headless',
    '--file',file('index.html'),...resources,'--port','auto','--viewport',size,'--stop-on-eof','yes','--out',file('host')],
    {stdio:['pipe','pipe','inherit'],windowsHide:true});
  const done=once(owner,'close'), lines=createInterface({input:owner.stdout})[Symbol.asyncIterator]();
  const errors=[], scripts=[], rows=[], track=[];
  const result={kind,size,zip,member:sha(data)};
  let client;
  try {
    const start=JSON.parse((await lines.next()).value);
    if(single)assert(start.resourceFiles===1&&!start.missingAtReady);
    const {target}=json(start.hostFile);
    const url=new URL('/entry.js',start.url).href;
    client=await connect(target.endpoint,10000,(kind,e)=>{
      if(kind==='Debugger.scriptParsed'&&e.url===url)scripts.push(e.scriptId);
      if(kind==='Runtime.exceptionThrown'||kind==='Runtime.consoleAPICalled'&&e.type==='error'||kind==='Page.javascriptDialogOpening')errors.push(kind);
    },target.targetId);
    const {send,evaluate}=client;
    const verifyDocument=async()=>{
      const frame=(await send('Page.getFrameTree')).frameTree.frame;
      assert.equal(frame.url,start.url);
      assert.equal(frame.loaderId,target.document.loaderId);
      assert.equal(frame.id,target.document.frameId);
      assert.equal(await evaluate('innerWidth+"x"+innerHeight'),size);
    };
    await send('Page.enable');
    await send('Runtime.enable');
    await verifyDocument();
    await send('Debugger.enable');
    assert.equal(scripts.length,1);
    const live=await send('Debugger.getScriptSource',{scriptId:scripts[0]});
    assert.equal(sha(live.scriptSource),result.member);
    await send('Debugger.disable');
    result.live=true;
    await evaluate(`window.__trialClicks=[]; window.addEventListener('click',e=>{
      __trialClicks.push({trusted:e.isTrusted,exact:e.composedPath().includes(window.__trialExpected)});
    },true);true`);
    async function click(selector, expectedCount=1, index=0, allowMiss=false){
      const p=await evaluate(`(async()=>{
        const list=Array.from(document.querySelectorAll(`+JSON.stringify(selector)+`)).filter(el=>el.getClientRects().length>0);
        if(list.length!==`+expectedCount+`)return {found:list.length};
        const el=window.__trialExpected=list[`+index+`];
        el.scrollIntoView({behavior:'instant',block:'nearest',inline:'nearest'});
        await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
        const rect=el.getBoundingClientRect(),x=rect.x+rect.width/2,y=rect.y+rect.height/2;
        return {x,y,previous:__trialClicks.length,hit:el.contains(document.elementFromPoint(x,y))};
      })()`);
      assert(p.hit,'No unique visible center for '+selector+' count='+p.found);
      assert.equal(p.previous,track.length);
      for(const type of ['mouseMoved','mousePressed','mouseReleased'])
        await send('Input.dispatchMouseEvent',{type,x:p.x,y:p.y,...(type==='mouseMoved'?{}:{button:'left',clickCount:1})});
      const seen=await evaluate('__trialClicks.slice('+p.previous+')');
      const matched=seen.length===1&&seen[0].trusted&&seen[0].exact;
      track.push({selector,index,seen,matched});
      if(!allowMiss)assert(matched,'Target click not witnessed for '+selector);
      return matched;
    }
    if(station){
      const state=()=>evaluate(`({open:!document.getElementById('drawer').hidden,
        focus:document.activeElement.id,visits:SugarCube.State.variables.visits,
        route:SugarCube.State.variables.route,expanded:document.getElementById('toggle').getAttribute('aria-expanded'),
        selected:document.getElementById('route').innerText.includes('河湾线')})`);
      const open=async n=>{
        await click('#toggle');
        const s=await state();
        assert.equal(s.visits,n);
        if(kind==='station-old'&&narrow)assert(!s.open);
        else assert(s.open&&s.expanded==='true'&&(!narrow||s.focus==='query'));
      };
      const closed=async()=>{
        const s=await state();
        assert(!s.open&&s.expanded==='false');
      };
      await open(1);
      if(!(kind==='station-old'&&narrow)){
        await click('#select');
        assert((await state()).route===1&&(await state()).selected);
        await closed();
        await open(2);await click('#toggle');await closed();
        await open(3);
        for(const type of ['keyDown','keyUp'])await send('Input.dispatchKeyEvent',{type,key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
        await closed();
        await open(4);
        result.outside=await click('#outside',1,0,kind!=='station');
        await closed();
        if(kind!=='station')assert(!result.outside);
      }
      await wait(400);
      await closed();
      result.visits=(await state()).visits;
      assert.equal(result.visits,kind==='station-old'&&narrow?1:4);
      if(restore){
        const before=await state();
        assert(before.selected&&before.route===1&&before.visits===4);
        await verifyDocument();
        const shown=readRoute(root,start.hostFile);
        assert.equal(shown.selected,true);
        assert.equal(await evaluate("window.__stationPassage = document.querySelector('.passage'); Boolean(__stationPassage)"),true);
        const args=['--name','selected','--target','chrome:'+start.hostFile];
        const saved=command(root,['play','fixture','save',...args,'--paths','$visits,$route']);
        assert(saved.fixture);
        const loaded=command(root,['play','fixture','load',...args,'--test-environment','yes']);
        assert.equal(loaded.fixture,saved.fixture);
        await wait(400);
        await verifyDocument();
        assert.equal(await evaluate("!__stationPassage.isConnected && !!document.querySelector('.passage')"),true);
        const after=await state();
        assert.equal(after.visits,before.visits);
        assert.equal(after.route,before.route);
        const restored=readRoute(root,start.hostFile);
        assert.equal(restored.document,shown.document);
        assert.equal(restored.selected,after.selected);
        result.afterLoad={passageReplaced:true,selectedState:true,routeText:after.selected,
          status:after.selected?'matched':'route-text-missing'};
      }
    }else{
      const text=()=>evaluate('document.getElementById("scene").innerText');
      await click('#places button');
      for(let i=0;i<6;i++){
        if(i)await click('#scene button');
        const evening=await text();
        const dialogue=await evaluate('Array.from(document.querySelectorAll("#scene article p"),el=>el.innerText)');
        await click('#scene button',2,i<3?0:1);
        const decision=await text();
        await click('#scene button');
        const morning=await text();
        assert(evening.trim()&&decision.trim()&&morning.trim());
        assert(evening!==decision&&morning!==decision);
        if(kind==='update')assert(!evening.includes('昨晚未选')&&morning.includes('昨晚未选'));
        rows.push({evening,decision,morning,dialogue});
      }
      if(kind.startsWith('photo')){
        baseline(rows);
        result.unselected=[0,3].map(start=>new Set(rows.slice(start,start+3).map(r=>r.dialogue[start?1:2])).size);
        assert(rows.every(r=>r.dialogue[1]&&r.dialogue[2]));
        assert.deepEqual(result.unselected,kind==='photo-new'?[3,3]:[1,1]);
      }
      await wait(400);
      assert.equal(track.length,18);
    }
    await verifyDocument();
    assert.equal(sha(fs.readFileSync(archive)),zip);
    assert.equal(sha(fs.readFileSync(source)),result.member);
    assert.equal(sha(fs.readFileSync(entry)),result.member);
    const all=await evaluate('__trialClicks');
    assert.equal(all.length,track.length);
    if(kind==='station-old'&&narrow)assert(errors.includes('Runtime.consoleAPICalled'));
    else assert.deepEqual(errors,[]);
    Object.assign(result,{received:track.filter(e=>e.matched).length,requests:track.length,errors:errors.length,
      trace:sha(JSON.stringify(rows)),checked:true});
  } finally {
    client?.close();
    owner.stdin.end();
    const [code]=await done;
    put(file('local.json'),{result,track,errors,rows,exit:code});
    assert.equal(code,0);
  }
  console.log(JSON.stringify(result));
  // State identity can survive while the extension loses its selected label.
  if(result.afterLoad&&!result.afterLoad.routeText)process.exitCode=2;
}
run(process.argv.slice(2)).catch(error=>{console.error(error);process.exitCode=1});
