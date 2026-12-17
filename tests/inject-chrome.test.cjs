'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {browser,options,json,example,background}=require('./owned-chrome.cjs');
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

const {setTimeout:delay}=require('node:timers/promises');
const path=require('node:path');
const {createHash}=require('node:crypto');
// Synthetic lossless 8x8 WebP: red, blue, 240 ms each.
const animated=Buffer.from('UklGRoQAAABXRUJQVlA4WAoAAAACAAAABwAABwAAQU5JTQYAAAAAAAAAAABBTk1GKAAAAAAAAAAAAAcAAAcAAPAAAAJWUDhMDwAAAC8HwAEABxD9j/4HIqL/AQBBTk1GKAAAAAAAAAAAAAcAAAcAAPAAAABWUDhMDwAAAC8HwAEABxDR//4HIqL/AQA=','base64');
const styleCount='document.querySelectorAll("style[data-ge-preview]").length';
test('inject --watch: atomic saves, partial writes, unchanged input, malformed CSS and private cleanup',options,async t=>{
  const f=await browser(t,'<!DOCTYPE html><style>button{width:40px}</style><button>Test</button>');
  const style=w=>'button{width:'+w+'px}';
  const css=f.write('PRIVATE.css',style(71));
  const width=()=>f.evaluate('document.querySelector("button").offsetWidth');
  const run=background(['inject',...f.isolated,'--css',css,'--watch','5','--out',f.file('track')]);
  const first=await run.ready();
  try{
    assert.equal(first.status,'watching');assert.equal(first.applied,1);
    assert.equal(await width(),71);
    fs.writeFileSync(css,style(71));f.write('PRIVATE-other.css',style(77));
    const invalid=run.ready();fs.writeFileSync(css,'not a rule');
    assert.equal((await invalid).status,'rejected');
    assert.equal(await width(),71);
    const update=run.ready();
    fs.renameSync(f.write('temporary.css',style(80)),css);
    const second=await update;
    assert.equal(second.applied,2);assert.equal(await width(),80);
    assert.equal(second.documentHash,first.documentHash);
    assert.equal(await f.evaluate(styleCount),1);
    const further=run.ready();
    fs.writeFileSync(css,'button{width:7');
    await delay(40);fs.appendFileSync(css,'8px}');
    const third=await further;
    assert.equal(third.applied,3);assert.equal(await width(),78);
    assert.equal(await f.evaluate(styleCount),1);
    const stale=f.run(['inject',...f.isolated,'--revert',f.file('track',first.ticket),'--out',f.file('old')],1);
    assert.match(stale.stderr,/PATCH_OWNERSHIP/);assert.equal(await width(),78);
  }finally{await run.exit}
  const result=await run.exit;
  assert.equal(result.code,0,result.errors);
  const m=json(f.file('track','manifest.json'));
  assert.equal(m.status,'reverted');assert.equal(m.applied,3);assert.equal(m.rejected,1);
  assert.equal(m.documentHash,first.documentHash);
  assert.doesNotMatch(result.stdout+JSON.stringify(m),/PRIVATE|width:|not a rule/);
  assert.equal(await width(),40);assert.equal(await f.evaluate(styleCount),0);
  assert.notEqual(m.before.sha256,m.after.sha256);
  assert.ok(fs.existsSync(f.file('track','compare.html')));
  assert.equal(fs.readdirSync(f.file('track')).filter(s=>s.endsWith('.png')).length,2);
});
test('inject --watch: animated WebP replacement paints both expected frames on one document',options,async t=>{
  const f=await browser(t,'<!DOCTYPE html><style>html{background:lime}</style><body>');
  const dir=path.dirname(process.env.GE_ARCHIVE_CLI||require.resolve('../scripts/dol-dev.cjs'));
  const {ChromeHost}=require(path.join(dir,'lib','chrome-host.cjs'));
  const page=await new ChromeHost(f.record.target).open();
  t.after(()=>page.close());
  const pixels=async()=>createHash('sha256').update((await page.send('Page.captureScreenshot',
    {format:'png',fromSurface:true,captureBeyondViewport:false})).data,'base64').digest('hex');
  const original=await pixels(),palette=new Set();
  for(const color of ['red','blue']){
    await page.evaluate('document.documentElement.style.background="'+color+'"');
    palette.add(await pixels());
  }
  assert.equal(palette.size,2);await page.evaluate('document.documentElement.removeAttribute("style")');
  const tile=f.file('normal.webp');
  const bytes=await page.evaluate('document.createElement("canvas").toDataURL("image/webp").split(",")[1]');
  fs.writeFileSync(tile,Buffer.from(bytes,'base64'),{flag:'wx'});
  const css=f.write('base.css','html{background:var(--ge-asset) repeat}');
  const run=background(['inject',...f.isolated,'--css',css,'--asset',tile,'--watch','5','--out',f.file('movie')]);
  const first=await run.ready();
  try{
    const bad=run.ready();fs.writeFileSync(tile,animated.subarray(0,85));
    assert.equal((await bad).status,'rejected');assert.equal(await page.evaluate(styleCount),1);
    const updated=run.ready();fs.writeFileSync(tile,animated);
    const next=await updated;
    assert.equal(next.applied,2);assert.equal(first.documentHash,next.documentHash);
    assert.equal(next.assetHash,createHash('sha256').update(animated).digest('hex'));
    const painted=new Set();
    for(let i=0;i<18&&painted.size<2;i++){
      const sha=await pixels();if(palette.has(sha))painted.add(sha);
      await delay(60);
    }
    assert.deepEqual(painted,palette);
    assert.equal(await page.evaluate(styleCount),1);
  }finally{await run.exit}
  const result=await run.exit;
  assert.equal(result.code,0,result.errors);
  assert.equal(await pixels(),original);
  assert.equal(await page.evaluate(styleCount),0);
  assert.doesNotMatch(result.stdout,/data:image/);
});
test('inject --watch: never swaps or deletes a peer edit, even on timeout',options,async t=>{
  const f=await browser(t,demo);
  const css=f.write('peer.css','body{color:blue}');
  const run=background(['inject',...f.isolated,'--css',css,'--watch','4','--out',f.file('watch')]);
  await run.ready();
  await f.evaluate('document.querySelector("style[data-ge-preview]").sheet.insertRule("button{padding:42px}")');
  fs.writeFileSync(css,'body{color:green}');
  const stopped=await run.exit;
  assert.equal(stopped.code,1);assert.match(stopped.errors,/PATCH_OWNERSHIP/);
  assert.equal(await f.evaluate(styleCount),1);
  assert.match(await f.evaluate('document.querySelector("style[data-ge-preview]").sheet.cssRules[0].cssText'),/42px/);
  const manifest=json(f.file('watch','manifest.json'));
  assert.equal(manifest.applied,1);assert.equal(manifest.cleanup,'unknown');
});

test('inject --watch: rejected final bytes keep the last good comparison and get no automatic retries',options,async t=>{
  const f=await browser(t,demo);
  const css=f.write('broken.css','body{color:green}');
  const run=background(['inject',...f.isolated,'--css',css,'--watch','3','--out',f.file('stopped')]);
  const first=await run.ready();
  fs.writeFileSync(css,'not a rule');
  const result=await run.exit;
  assert.equal(result.code,1);assert.match(result.errors,/PATCH_UNAVAILABLE/);
  const m=json(f.file('stopped','manifest.json'));
  assert.equal(m.applied,1);assert.equal(m.rejected,1);
  assert.equal(m.lastInput,'rejected');assert.equal(m.lastTicket,first.ticket);
  assert.equal(m.status,'incomplete');assert.equal(m.cleanup,'reverted');
  assert.ok(fs.existsSync(f.file('stopped','compare.html')));
  assert.equal(fs.readdirSync(f.file('stopped')).filter(d=>d.startsWith('revision-')).length,2);
  assert.equal(await f.evaluate(styleCount),0);
});

test('inject --watch: reloading the original URL stops updates and preserves the old receipt',options,async t=>{
  const f=await browser(t,demo);
  const css=f.write('restart.css','body{color:blue}');
  const run=background(['inject',...f.isolated,'--css',css,'--watch','5','--out',f.file('stale')]);
  const first=await run.ready();
  await f.evaluate('setTimeout(()=>location.reload(),100)');
  const result=await run.exit;
  assert.equal(result.code,1);assert.match(result.errors,/PC_DOCUMENT_CHANGED/);
  const m=json(f.file('stale','manifest.json'));
  assert.equal(m.documentHash,first.documentHash);assert.equal(m.applied,1);
  assert.equal(m.cleanup,'unknown');assert.equal(m.status,'incomplete');
  assert.ok(fs.existsSync(f.file('stale',first.ticket,'patch.json')));
  assert.equal(fs.existsSync(f.file('stale','after.png')),false);
});

test('owned Chrome previews CSS escapes and inline SVG, then removes its style without extra flags', options, async t => {
  const f = await browser(t, demo);
  const requestCount = () => f.evaluate('performance.getEntriesByType("resource").filter(x=>x.name.startsWith("http")).length');
  const before = await requestCount();
  const css = f.write('escaped.css', [
    '#\\66 ixture button::before{content:"\\2022"}',
    '#fixture button{background-image:url("data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\'/%3E")}',
  ].join('\n'));
  const apply = ['inject', ...f.target, '--css', css, '--out', f.file('escape')];
  assert.match(f.run([...apply, '--test-environment', 'no'], 1).stderr, /TEST_ONLY/);
  f.run(apply);
  assert.equal(await f.evaluate('getComputedStyle(document.querySelector("button"),"::before").content'), '"•"');
  assert.match(await f.evaluate('getComputedStyle(document.querySelector("button")).backgroundImage'), /data:image\/svg\+xml/);
  assert.equal(await requestCount(), before);
  f.run(['inject', ...f.target, '--revert', f.file('escape'), '--out', f.file('undo')]);
  assert.equal(await f.evaluate('document.querySelectorAll("style[data-ge-preview]").length'), 0);
});
