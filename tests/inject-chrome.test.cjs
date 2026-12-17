'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {browser,options,json,example}=require('./owned-chrome.cjs');
const fs=require('node:fs');
const demo=fs.readFileSync(example('index.html'),'utf8');
test('preview: local CSS, private comparison slider and exact undo in another CLI process',options,async t=>{
  const {file,write,run,isolated,evaluate}=await browser(t,demo);
  const css=write('new.css','#fixture button { width:48px; height:48px; background:#289576; border-radius:12px }');
  const width=()=>evaluate('document.querySelector("button").offsetWidth');
  const apply=['inject',...isolated,'--css',css,'--out',file('preview')];
  assert.equal(await width(),20);
  run(apply);
  assert.equal(await width(),48);
  const receipt=json(file('preview','manifest.json'));
  assert.equal(receipt.status,'applied');
  assert.notEqual(receipt.before.sha256,receipt.after.sha256);
  assert.equal(receipt.documentHash.length,64);
  assert.match(run(apply,1).stderr,/OUTPUT_EXISTS/);
  const html=fs.readFileSync(file('preview','compare.html'),'utf8');
  assert.equal(html.includes(css),false);
  assert.equal((html.match(/data:image\/png;base64,/g)||[]).length,2);
  const undo=['inject',...isolated,'--revert',file('preview'),'--out'];
  run([...undo,file('undo')]);
  assert.equal(await width(),20);
  assert.equal(json(file('undo','manifest.json')).after.sha256,receipt.before.sha256);
  assert.equal(json(file('undo','manifest.json')).status,'reverted');
  assert.match(run([...undo,file('twice')],1).stderr,/PATCH_OWNERSHIP/);
  const offline=await browser(t,html);
  const range='document.querySelector("input[type=range]")';
  assert.equal(await offline.evaluate('Array.from(document.images).every(i=>i.complete && i.naturalWidth>0)'),true);
  const clip='getComputedStyle(document.querySelector("#after")).clipPath';
  const oldClip=await offline.evaluate(clip);
  await offline.evaluate('(()=>{const input='+range+';input.value=90;input.dispatchEvent(new Event("input"))})()');
  assert.notEqual(await offline.evaluate(clip),oldClip);
  await offline.evaluate('document.querySelector("button[data-at=\\"0\\"]").click()');
  assert.equal(await offline.evaluate(range+'.value'),'0');
  await offline.evaluate('(()=>{const input='+range+';input.value=50;input.dispatchEvent(new Event("input"))})()');
  offline.run(['snapshot','--only','page',...offline.target,'--out',offline.file('slider')]);
});
test('preview: a foreign replacement, edited CSSOM or another document is never removed',options,async t=>{
  const {file,write,run,isolated,evaluate}=await browser(t,demo);
  const css=write('trusted.css','#fixture button { width:49px; }');
  const apply=name=>run(['inject',...isolated,'--css',css,'--out',file(name)]);
  const undo=name=>run(['inject',...isolated,'--revert',file(name),'--out',file('undo-'+name)],1);
  apply('first');
  await evaluate('(()=>{const n=document.querySelector("style[data-ge-preview]");n.replaceWith(n.cloneNode(true))})()');
  assert.match(undo('first').stderr,/PATCH_OWNERSHIP/);
  assert.equal(await evaluate('document.querySelector("button").offsetWidth'),49);
  apply('second');
  await evaluate('document.querySelector("style[data-ge-preview]:last-child").sheet.insertRule("body{color:#445566}")');
  assert.match(undo('second').stderr,/PATCH_OWNERSHIP/);
  assert.equal(await evaluate('document.querySelectorAll("style[data-ge-preview]").length'),2);
  const other=await browser(t,demo);
  const denied=other.run(['inject',...other.isolated,'--revert',file('first'),'--out',other.file('wrong')],1);
  assert.match(denied.stderr,/PATCH_DOCUMENT/);
  assert.equal(fs.existsSync(other.file('wrong')),false);
});
test('preview: CSS token consumes local WebP and restores original pixels without network requests',options,async t=>{
  const {file,write,run,isolated,evaluate}=await browser(t,demo);
  const bytes=await evaluate(`(()=>{
    const canvas=document.createElement("canvas");canvas.width=8;canvas.height=8;
    const ctx=canvas.getContext('2d');ctx.fillStyle='#f06060';ctx.fillRect(0,0,8,8);
    return canvas.toDataURL("image/webp").split(",")[1];
  })()`);
  fs.writeFileSync(file('tile.webp'),Buffer.from(bytes,'base64'));
  const css=write('preview.css','body { background-image: var(--wallpaper); }');
  const ports=()=>evaluate('performance.getEntriesByType("resource").filter(item=>item.name.startsWith("http")).length');
  const count=await ports();
  run(['inject',...isolated,'--css',css,'--asset',file('tile.webp'),'--token','wallpaper','--out',file('tile')]);
  assert.match(await evaluate('getComputedStyle(document.body).backgroundImage'),/^url\("data:image\/webp;/);
  assert.equal(await ports(),count);
  run(['inject',...isolated,'--revert',file('tile'),'--out',file('clean')]);
  assert.equal(await evaluate('getComputedStyle(document.body).backgroundImage'),'none');
  assert.equal(json(file('clean','manifest.json')).after.sha256,json(file('tile','manifest.json')).before.sha256);
  const invalid=write('invalid.css','this is not css');
  assert.match(run(['inject',...isolated,'--css',invalid,'--out',file('invalid')],1).stderr,/PATCH_UNAVAILABLE/);
  assert.equal(await evaluate('document.querySelectorAll("style[data-ge-preview]").length'),0);
});
test('bundled survey preview changes both the illustration and controls and restores the original pixels',options,async t=>{
  const f=await browser(t,fs.readFileSync(example('panel.html'),'utf8'));
  // Stable CSS viewport for the neutral showcase. The owner closes only its
  // own isolated browser. Normal previews make no metrics changes.
  const {ChromeHost}=require('../scripts/lib/chrome-host.cjs');
  const metrics=await new ChromeHost(f.record.target,{allowMetrics:true}).open();
  try{
    // Windows Chrome 159 also changes edge pixels on the first plain resize
    // round-trip, without injecting CSS. Compare two repaints of this fixture,
    // keeping an exact pixel check rather than accepting a difference threshold.
    const size=async width=>{
      await metrics.send('Emulation.setDeviceMetricsOverride',{width,height:820,deviceScaleFactor:1,mobile:false});
      assert.deepEqual(await f.evaluate('[innerWidth,innerHeight]'),[width,820]);
    };
    for(const width of [1360,1359]){
      await size(width);
      const shot=await require('../scripts/lib/local-evidence.cjs').screenshot(metrics,f.file('paint-'+width+'.png'));
      assert.equal(shot.width,width);
    }
    await size(1360);
    const colors=()=>f.evaluate(`['svg circle','#add'].map((s,i)=>getComputedStyle(document.querySelector(s))[i?'backgroundColor':'fill'])`);
    const before=await colors();
    f.run(['inject',...f.isolated,'--css',example('night.css'),'--out',f.file('coast')]);
    const after=await colors();
    assert.ok(after.every((v,i)=>v!==before[i]));
    const sheet=json(f.file('coast','manifest.json'));
    assert.notEqual(sheet.after.sha256,sheet.before.sha256);
    assert.equal(sheet.before.width,1360);
    f.run(['inject',...f.isolated,'--revert',f.file('coast'),'--out',f.file('revert')]);
    assert.equal(json(f.file('revert','manifest.json')).after.sha256,sheet.before.sha256);
    assert.deepEqual(await colors(),before);
    assert.equal(await f.evaluate('document.querySelectorAll("style[data-ge-preview]").length'),0);
  }finally{
    try{await metrics.send('Emulation.clearDeviceMetricsOverride')}finally{metrics.close()}
  }
});
