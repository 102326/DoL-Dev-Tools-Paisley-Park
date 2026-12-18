'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {browser,options,run,json,example}=require('./owned-chrome.cjs');
const cmd=['audit','--mode','contact-sheet'];
test('sheet plan is offline and actual overrides need an isolated, exclusive target',t=>{
  const base=fs.mkdtempSync(path.join(os.tmpdir(),'ge-sheet-plan-'));
  t.after(()=>fs.rmSync(base,{recursive:true,force:true}));
  const plan=path.join(base,'plan'),out=path.join(base,'run');
  run([...cmd,'--plan','--out',plan]);
  const report=json(path.join(plan,'manifest.json'));
  assert.equal(report.status,'planned');
  assert.deepEqual(report.profiles.map(p=>p.name),['phone','tablet','desktop']);
  assert.deepEqual(report.fontScales,[100,120,150]);
  const android=[...cmd,'--target','android:TEST/com.example.app','--target-id','exact',
    '--test-environment','yes','--exclusive-metrics','yes','--out',out];
  assert.match(run(android,1).stderr,/SHEET_RENDERER.*--renderer chrome:HOST_JSON/);
  assert.equal(fs.existsSync(out),false);
  for(const args of [['--target','chrome:PRIVATE'],['--test-environment','yes','--target','chrome:PRIVATE'],
    ['--test-environment','yes','--exclusive-metrics','yes','--endpoint','http://127.0.0.1:1'],
    ['--test-environment','yes','--exclusive-metrics','yes','--target','android:TEST/com.example.app']]){
    const r=run([...cmd,...args,'--out',out],1);
    assert.match(r.stderr,/TEST_ONLY|INVALID_CLI_ARGUMENTS|INVALID_TARGET/);assert.doesNotMatch(r.stderr,/PRIVATE/);
    assert.equal(fs.existsSync(out),false);
  }
});
test('sheet has nine real CSS samples, renders a single bounded PNG and restores the original document',options,async t=>{
  const python=process.env.DOL_PYTHON;
  t.after(()=>{if(python===undefined)delete process.env.DOL_PYTHON;else process.env.DOL_PYTHON=python});
  process.env.DOL_PYTHON=path.resolve('no-python-for-this-test');
  const {run,file,target,evaluate}=await browser(t,fs.readFileSync(example('panel.html'),'utf8'));
  // A taller viewport can clamp the original page offset to zero.
  await evaluate('(()=>{document.body.style.minHeight="1050px";window.scrollTo(0,200);return true})()');
  assert.equal(await evaluate('scrollY'),200);
  const read=()=>evaluate('[innerWidth,innerHeight,devicePixelRatio,scrollX,scrollY,getComputedStyle(document.documentElement).fontSize,document.querySelectorAll("[data-ge-preview]").length]');
  const old=await read();
  const args = [...cmd, ...target, '--out', file('grid')];
  assert.match(run([...args, '--exclusive-metrics', 'no'], 1).stderr, /TEST_ONLY/);
  const pages=()=>JSON.parse(run(['host','pages',...target]).stdout).map(t=>t.targetId).sort();
  const original=pages();
  run(args);
  assert.deepEqual(pages(),original);
  assert.deepEqual(await read(),old);
  const result=json(file('grid','manifest.json'));
  assert.equal(result.status,'complete');
  assert.equal(result.observedViewportRestored,true);
  assert.equal(result.observedScrollRestored,true);
  assert.equal(result.cleanup[0].status,'acknowledged');
  assert.equal(result.sheet.filename,'contact-sheet.png');
  const png=fs.readFileSync(file('grid','contact-sheet.png'));
  assert.equal(require('node:crypto').createHash('sha256').update(png).digest('hex'),result.sheet.sha256);
  assert.equal(png.readUInt32BE(16),result.sheet.width);
  assert.equal(png.readUInt32BE(20),result.sheet.height);
  assert.deepEqual([result.sheet.width,result.sheet.height],[2120,2190]);
  for(const p of result.profiles){
    assert.deepEqual(p.samples.map(r=>r.percent),[100,120,150]);
    for(const r of p.samples){
      assert.equal(r.status,'complete');assert.equal(r.width,p.width);assert.equal(r.height,p.height);
      assert.ok(Math.abs(r.rootPx-16*r.percent/100)<0.05);
      assert.equal(r.cleanup,r.percent===100?'none':'restored');
      const shot=fs.readFileSync(file('grid',r.filename));
      assert.deepEqual([shot.readUInt32BE(16),shot.readUInt32BE(20)],[p.width,p.height]);
      assert.equal(require('node:crypto').createHash('sha256').update(shot).digest('hex'),r.sha256);
    }
  }
  const renderer=require('../scripts/lib/sheet-renderer.cjs');
  const plan={profiles:result.profiles};
  const grid=()=>renderer.grid(file('grid'),result.profiles,plan,result.fontScales);
  assert.equal(grid().match(/<img src=/g).length,9);
  const first=result.profiles[0].samples[0];
  first.cleanup='unknown';assert.throws(grid,/SHEET_COMPOSE/);
  first.cleanup='none';
  const originalFile=file('grid',first.filename);
  const changed=fs.readFileSync(originalFile);changed[changed.length-14]^=1;
  fs.writeFileSync(originalFile,changed);
  assert.throws(grid,/SHEET_COMPOSE/);
});
test('an unchangeable inline root size is partial, leaves the baseline intact and cannot produce a misleading sheet',options,async t=>{
  const {run,file,isolated,evaluate}=await browser(t,'<!doctype html><html style="font-size:17px!important"><body>Fixed size</body></html>');
  const before=await evaluate('[innerWidth,innerHeight]');
  const r=run([...cmd,...isolated,'--exclusive-metrics','yes','--out',file('partial')],1);
  assert.match(r.stderr,/SHEET_SCALE/);
  const result=json(file('partial','manifest.json'));
  assert.equal(result.status,'partial');assert.equal(result.profiles.length,1);
  assert.equal(result.profiles[0].samples[1].cleanup,'restored');
  assert.equal(fs.existsSync(file('partial','contact-sheet.png')),false);
  assert.deepEqual(await evaluate('[innerWidth,innerHeight]'),before);
  assert.equal(await evaluate('document.querySelectorAll("[data-ge-preview]").length'),0);
});

test('nine cells distinguish blocked centers, clipped buttons and normal scrolling without horizontal excess',options,async t=>{
  const page=`<!doctype html><style>
    body{margin:0;font:1rem system-ui}a,button{display:block;height:32px;width:100px}
    section{position:relative;margin:10px;width:200px}
    #scroll{overflow:auto;height:42px}#scroll button{margin-top:90px}
    #below{margin-top:110vh}
    @media(max-width:420px){#clip{overflow:hidden;width:64px}aside{position:absolute;inset:0;background:#b34}}
  </style>
  <section id="clip"><button>PRIVATE_LABEL</button></section>
  <section><a class="link-internal">PRIVATE_LINK</a><aside></aside></section>
  <section id="scroll"><button>Scroll to me</button></section>
  <button hidden style="display:none">Hidden</button><button id="below">Below</button>`;
  const f=await browser(t,page);
  const before=await f.evaluate('[innerWidth,innerHeight,scrollY,document.querySelector("#scroll").scrollTop]');
  const result=f.run([...cmd,...f.isolated,'--exclusive-metrics','yes','--out',f.file('cases')]);
  const summary=JSON.parse(result.stdout),report=json(f.file('cases','manifest.json'));
  assert.equal(summary.status,'complete');
  assert.deepEqual(summary.review,['phone-100','phone-120','phone-150']);
  assert.equal(summary.scrolledOrOutside,9);
  assert.equal(summary.limited,0);
  assert.equal(report.observedViewportRestored,true);
  assert.doesNotMatch(JSON.stringify([summary,report]),/PRIVATE_/);
  for(const p of report.profiles)for(const r of p.samples){
    const count=p.name==='phone'?1:0;
    assert.equal(r.overflowPx,0);
    assert.equal(r.controls.checked,4);
    assert.equal(r.controls.clipped,count);
    assert.equal(r.controls.centerMiss,count);
    assert.equal(r.controls.scroll,1);
    assert.equal(r.controls.outside,1);
    assert.equal(r.controls.truncated,false);
    assert.equal(r.controls.changed,false);
    assert.equal(r.controls.details.length,2+2*count);
    assert.deepEqual(r.controls.details.map(d=>d.reason).sort(),(count?['clipped','centerMiss','outside','scroll']:['outside','scroll']).sort());
  }
  assert.deepEqual(await f.evaluate('[innerWidth,innerHeight,scrollY,document.querySelector("#scroll").scrollTop]'),before);
});

test('a bounded sheet discloses unseen controls even when all nine images succeed',options,async t=>{
  const f=await browser(t,'<!doctype html><main>'+('<span>item</span>'.repeat(203))+'<button>outside budget</button></main>');
  const result=f.run([...cmd,...f.isolated,'--exclusive-metrics','yes','--out',f.file('limited')]);
  const summary=JSON.parse(result.stdout);
  assert.equal(summary.status,'complete');assert.equal(summary.limited,9);
  const report=json(f.file('limited','manifest.json'));
  for(const p of report.profiles)for(const r of p.samples){
    assert.equal(r.controls.checked,0);assert.equal(r.controls.truncated,true);
  }
  assert.equal(report.observedViewportRestored,true);
});
