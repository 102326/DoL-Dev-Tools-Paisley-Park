'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {browser,options,background,json}=require('./owned-chrome.cjs');
const {sha}=require('../scripts/lib/local-evidence.cjs');
const fixture=`<!doctype html><title>Tile lab</title>
<canvas width=64 height=64 id=chart></canvas><canvas width=64 height=64 id=copy></canvas>
<script>
window.lookups=0;
const c=document.querySelector('#chart'),ctx=c.getContext('2d'),other=document.querySelector('#copy').getContext('2d');
const tile=document.createElement('canvas');tile.width=tile.height=16;tile.getContext('2d').fillRect(0,0,16,16);
const good=new Image();good.src=tile.toDataURL();
const broken=new Image();broken.src='/missing.png?q=PRIVATE';
window.Renderer={current:{ctx,layers:[
 {z:7,alpha:.55,blend:'#556677',filters:['mono'],modName:'PRIVATE_OWNER',name:'PRIVATE_TILE',image:good,src:good.src},
 {z:8,show:false,image:broken,src:'missing.png?q=PRIVATE'}
]}};
window.CanvasModel={canvas:other.canvas,layers:[{image:good}]};
Object.defineProperty(window,'PRIVATE_BAD',{get(){lookups++;throw Error()}});
window.initialDraw=ctx.drawImage;
window.draw=()=>{
  ctx.filter='grayscale(0.5)';ctx.setTransform(1,0,0,1,3,7);
  ctx.drawImage(good,3,4);ctx.drawImage(good,3,4);
  other.setTransform(1,0,0,1,3,7);other.drawImage(good,3,4);
  return c.toDataURL()===other.canvas.toDataURL();
};
</script>`;
const args=(f,name,keys=[],scope='#chart')=>['audit',...f.target,'--mode','canvas','--scope',scope,'--out',f.file(name),...keys];
const watch=['--observer-instrumentation','yes','--test-environment','yes','--milliseconds','800'];
test('canvas reads selected model and HTTP status without raw assets, invoking accessors or creating a context',options,async t=>{
  const f=await browser(t,fixture);
  await f.evaluate('Promise.all([good.decode(),broken.decode().catch(()=>null)]).then(()=>true)');
  const query=['audit',...f.target,'--mode','canvas','--scope','#chart'];
  const quick=f.run(query);
  assert.equal(JSON.parse(quick.stdout).layers,2);
  assert.doesNotMatch(quick.stdout,/PRIVATE|missing\.png|data:image|127\.0\.0\.1|canvas\.json/);
  assert.match(f.run([...query,...watch],1).stderr,/--out/);
  assert.equal(await f.evaluate('initialDraw===ctx.drawImage'),true);
  f.run(args(f,'read'));
  const a=json(f.file('read','canvas.json'));
  assert.equal(a.model,'bound');assert.equal(a.layers.length,2);assert.equal(a.draws,null);
  assert.equal(a.layers[0].z,7);assert.equal(a.layers[0].blend,'#556677');
  assert.equal(a.layers[0].modNameHash,sha('PRIVATE_OWNER'));
  assert.equal(a.layers[0].image.status,'available');
  assert.equal(a.layers[1].image.status,'unavailable');
  assert.equal(a.layers[1].image.httpStatus,404);
  assert.equal(a.layers[1].show,false);
  assert.doesNotMatch(JSON.stringify(a),/PRIVATE|missing\.png|data:image|127\.0\.0\.1/);
  f.run(args(f,'wrong',['--model','CanvasModel']),2);
  const wrong=json(f.file('wrong','canvas.json'));
  assert.equal(wrong.model,'unbound');assert.deepEqual(wrong.layers,[]);
  f.run(args(f,'getter',['--model','PRIVATE_BAD']),2);
  assert.equal(await f.evaluate('lookups'),0);
  assert.match(f.run(args(f,'bad',['--model','window.__proto__.PRIVATE']),1).stderr,/CANVAS_MODEL/);
  assert.match(f.run(args(f,'ambiguous',[],'canvas'),1).stderr,/AUDIT_SCOPE/);
  await f.evaluate(`(()=>{const n=document.createElement("canvas");n.id='unused';n.getContext=()=>{lookups++;throw Error()};document.body.append(n)})()`);
  f.run(args(f,'empty',[],'#unused'),2);
  assert.equal(await f.evaluate('lookups'),0);
});
test('a live draw window distinguishes two calls from one despite identical pixels and restores exact descriptors',options,async t=>{
  const f=await browser(t,fixture);
  assert.match(f.run(args(f,'reject',['--observer-instrumentation','yes']),1).stderr,/CANVAS_OPT_IN/);
  const process=background(args(f,'trace',watch));
  const ready=await process.ready();assert.equal(ready.status,'watching');
  assert.equal(ready.instrumented,'context');
  assert.equal(await f.evaluate('draw()'),true);
  const exit=await process.exit;assert.equal(exit.code,0,exit.errors);
  const a=json(f.file('trace','canvas.json'));
  assert.equal(a.cleanup,'restored');assert.equal(a.draws.length,2);
  assert.deepEqual(a.draws[0].layerCandidates,[0]);assert.deepEqual(a.draws[0].args,[3,4]);
  assert.deepEqual(a.draws[0].transform,[1,0,0,1,3,7]);
  assert.match(a.draws[0].filter,/grayscale/);assert.equal(a.draws[0].outcome,'returned');
  assert.equal(a.finalComposition,'unknown');assert.equal(a.dropped,0);
  assert.equal(await f.evaluate('ctx.drawImage===initialDraw&&!Object.hasOwn(ctx,"drawImage")'),true);
  assert.doesNotMatch(JSON.stringify(a),/PRIVATE|missing\.png|data:image|127\.0\.0\.1/);
});
test('a replacement keeps its own method, invalidates coverage and cannot be reported as a clean exit',options,async t=>{
  const f=await browser(t,fixture);
  const p=background(args(f,'conflict',watch));await p.ready();
  await f.evaluate('(()=>{ctx.fillRect(0,0,1,1);window.mine=ctx.drawImage=()=>42;return true})()');
  const e=await p.exit;assert.equal(e.code,1,e.errors);
  assert.equal(await f.evaluate('mine===ctx.drawImage && ctx.drawImage()===42 && !Object.hasOwn(ctx,"fillRect")'),true);
  assert.equal(json(f.file('conflict','canvas.json')).cleanup,'conflict');
});
test('unmapped draw calls keep their outcome and never imply real renderer layers or final composition',options,async t=>{
  const f=await browser(t,fixture);
  await f.evaluate('delete window.Renderer');
  const p=background(args(f,'raw',watch));
  assert.equal((await p.ready()).instrumented,'prototype');
  await f.evaluate(`(()=>{try{ctx.drawImage(null,1,2)}catch{window.caught=true}
    other.fillRect(1,1,1,1);
    for(let i=0;i<150;i++)ctx.fillRect(0,0,1,1);return true})()`);
  assert.equal((await p.exit).code,2);
  const r=json(f.file('raw','canvas.json'));
  assert.equal(r.draws.length,128);assert.equal(r.dropped,23);assert.equal(r.draws[0].outcome,'threw');
  assert.equal(r.model,'unbound');assert.equal(r.finalComposition,'unknown');
  assert.ok(r.gaps.includes('draw-limit'));assert.deepEqual(r.layers,[]);
  assert.equal(await f.evaluate('caught&&ctx.drawImage===initialDraw'),true);
});
test('a concurrent trace is refused, and canvas replacement is visible on the original trace',options,async t=>{
  const f=await browser(t,fixture);
  const argsA=args(f,'first',[...watch.slice(0,-1),'1800']);
  const first=background(argsA);
  await first.ready();
  assert.match(f.run(args(f,'second',watch),1).stderr,/CANVAS_ACTIVE/);
  await f.evaluate('(()=>{draw();Renderer.current.layers.reverse();c.replaceWith(c.cloneNode());return true})()');
  assert.equal((await first.exit).code,2);
  const result=json(f.file('first','canvas.json'));
  assert.ok(result.gaps.includes('model-changed'));
  assert.ok(result.gaps.includes('canvas-replaced'));
  assert.equal(result.cleanup,'restored');
});
test('bundled signal panel binds real image objects, identifies the earlier important rule and exposes a missing layer',options,async t=>{
  const fs=require('node:fs'),{example}=require('./owned-chrome.cjs');
  const f=await browser(t,fs.readFileSync(example('layers.html'),'utf8'));
  assert.equal(await f.evaluate('window.panelReady.then(()=>true)'),true);
  assert.equal(await f.evaluate('innerWidth<691||innerHeight<400||document.querySelector("footer").getBoundingClientRect().bottom<=innerHeight'),true);
  f.run(args(f,'panel'));
  const initial=json(f.file('panel','canvas.json'));
  assert.deepEqual(initial.layers.map(l=>[l.z,l.image.status]),[[1,'available'],[2,'available']]);
  f.run(['audit','--mode','cascade',...f.target,'--scope','#beacon','--property','color','--out',f.file('rule')]);
  const rule=json(f.file('rule','cascade.json'));
  assert.equal(rule.likelyDeclaration,0);assert.equal(rule.candidates[0].ownerHash,sha('coast-light'));
  const trace=background(args(f,'observe',watch));await trace.ready();
  await f.evaluate('document.querySelector("#redraw").click()');
  const result=await trace.exit;assert.equal(result.code,0,result.errors);
  const paint=json(f.file('observe','canvas.json'));
  assert.deepEqual(paint.draws.filter(d=>d.method==='drawImage').map(d=>d.layerCandidates),[[0],[1]]);
  assert.equal(await f.evaluate('document.querySelector("#missing").click(),window.assetReady.then(()=>true)'),true);
  f.run(args(f,'lost'));
  const missing=json(f.file('lost','canvas.json'));
  assert.equal(missing.layers[1].image.httpStatus,404);assert.equal(missing.layers[1].image.status,'unavailable');
  assert.equal(missing.layers[0].image.status,'available');
});

test('canvas exposes the omitted window of a large model and keeps absolute draw indices',options,async t=>{
  const f=await browser(t,fixture);
  const total=580;
  await f.evaluate(`good.decode().then(()=>{
    const layers=Object.fromEntries(Array.from({length:580},(_,i)=>['PRIVATE_'+i,{show:i===539,image:i===539?good:null}]));
    Renderer.lastModel={canvas:ctx,layers};
    delete Renderer.current;
    return true;
  })`);
  const first=JSON.parse(f.run(args(f,'first'),2).stdout);
  assert.deepEqual(first.layerWindow,{total,offset:0,count:128,nextOffset:128});
  assert.equal(first.modelSource,'Renderer.lastModel');
  const flags=['--layer-offset','512'];
  const last=JSON.parse(f.run(args(f,'last',flags),2).stdout);
  assert.deepEqual(last.layerWindow,{total,offset:512,count:68,nextOffset:null});
  assert.equal(last.declaredShown,1);
  const end=json(f.file('last','canvas.json'));
  assert.deepEqual(end.layerWindow,last.layerWindow);
  assert.equal(end.layers[0].index,512);
  assert.equal(end.layers.at(-1).index,579);
  assert.equal(end.finalComposition,'unknown');
  assert(end.gaps.includes('layer-limit'));
  assert.doesNotMatch(JSON.stringify(end),/PRIVATE/);
  const active=background(args(f,'later',[...flags,...watch]));
  await active.ready();await f.evaluate('draw()');
  assert.equal((await active.exit).code,2);
  const paint=json(f.file('later','canvas.json'));
  assert.deepEqual(paint.draws.map(d=>d.layerCandidates),[[539],[539]]);
  assert.equal(paint.cleanup,'restored');
  assert.equal(await f.evaluate('ctx.drawImage===initialDraw'),true);
  assert.match(f.run(args(f,'past',['--layer-offset','580']),1).stderr,/CANVAS_LAYER_RANGE/);
  assert.equal(require('node:fs').existsSync(f.file('past')),false);
});

test('a cached canvas draw maps by identity without inferring decoded assets or visible pixels',options,async t=>{
  const f=await browser(t,fixture);
  await f.evaluate(`(()=>{
    const out=window.processed=document.createElement('canvas');out.width=12;out.height=10;
    Renderer.current.layers=[{show:true,src:'PRIVATE_ART',imageSrc:'PRIVATE_ART',image:tile,cachedImage:out}];
    Renderer.ImageCaches={PRIVATE_ART:tile};
    tile.getContext=out.getContext=()=>{lookups++;throw Error('PRIVATE')};
    c.hidden=true;
    return true;
  })()`);
  const report=JSON.parse(f.run(args(f,'source'),2).stdout);
  assert.equal(report.hasArea,false);
  assert.equal(report.imagesAvailable,0);
  assert.equal(report.sourceCanvases,1);
  assert.equal(report.cachedCanvases,1);
  const active=background(args(f,'paint',watch));await active.ready();
  await f.evaluate('ctx.drawImage(processed,1,1),true');
  assert.equal((await active.exit).code,2);
  const paint=json(f.file('paint','canvas.json'));
  assert.equal(paint.finalComposition,'unknown');
  assert.equal(paint.cleanup,'restored');
  assert.equal(paint.layers[0].image.status,'unknown');
  assert.deepEqual(paint.layers[0].image.surface,{width:16,height:16});
  assert.deepEqual(paint.layers[0].cachedSurface,{width:12,height:10});
  assert.equal(paint.layers[0].cacheMatches,true);
  assert.equal(paint.layers[0].imageSrcMatches,true);
  assert.deepEqual(paint.draws[0].layerCandidates,[0]);
  assert.deepEqual(paint.draws[0].image.surface,paint.layers[0].cachedSurface);
  assert.doesNotMatch(JSON.stringify(paint),/PRIVATE/);
  assert.equal(await f.evaluate('lookups'),0);
  await f.evaluate("Renderer.current.layers[0].imageSrc='PRIVATE_OTHER',true");
  f.run(args(f,'mismatch'),2);
  assert(json(f.file('mismatch','canvas.json')).gaps.includes('source-mismatch'));
});

test('an undecodable canvas input and its repaired replacement retain distinct observed evidence',options,async t=>{
  const f=await browser(t,fixture);
  const result=await f.evaluate(`(async()=>{
    await good.decode();
    const brokenBytes=new Image();
    brokenBytes.src='data:image/png;base64,AAAA';
    Renderer.current.layers=[{show:true,desaturate:true,blend:'#224488',image:brokenBytes,src:brokenBytes.src}];
    try{await brokenBytes.decode();return 'decoded'}catch(e){return e.name}
  })()`);
  assert.equal(result,'EncodingError');
  f.run(args(f,'decode-error'));
  const read=json(f.file('decode-error','canvas.json'));
  assert.equal(read.layers[0].image.status,'unavailable');
  assert.equal(read.layers[0].image.httpStatus,null);
  assert.equal(read.layers[0].desaturate,true);
  assert.equal(read.finalComposition,'unknown');
  await f.evaluate('Object.assign(Renderer.current.layers[0],{src:good.src,image:good}),true');
  f.run(args(f,'repaired'));
  const restored=json(f.file('repaired','canvas.json'));
  assert.equal(restored.documentHash,read.documentHash);
  assert.equal(restored.layers[0].image.status,'available');
  assert.notEqual(restored.layers[0].image.srcHash,read.layers[0].image.srcHash);
  assert.deepEqual(json(f.file('decode-error','canvas.json')),read);
});

test('a filtered layer can change under an opaque cover without changing the screenshot',options,async t=>{
  const f=await browser(t,fixture);
  const {ChromeHost}=require('./owned-chrome.cjs');
  const view=await new ChromeHost(f.record.target).open();
  t.after(()=>view.close());
  const shot=async()=>sha(Buffer.from((await view.send('Page.captureScreenshot',
    {format:'png',fromSurface:true,captureBeyondViewport:false})).data,'base64'));
  const center=name=>{
    f.run(['audit','--mode','cascade',...f.target,'--scope','#chart','--property','display','--out',f.file(name)]);
    return json(f.file(name,'cascade.json')).surface.centerHit;
  };
  // Only this synthetic page reads its own pixels. The observer never exports them.
  const color=await view.evaluate(`good.decode().then(()=>{
    document.body.style.margin='0';
    c.style.display='block';
    const cover=document.createElement('div');
    cover.style.cssText='position:fixed;inset:0 auto auto 0;width:64px;height:64px;background:rgb(52,80,113)';
    cover.hidden=true;
    document.body.append(cover);
    window.cover=cover;
    window.paint=(filter='none')=>{
      ctx.save();
      ctx.filter=filter;
      ctx.drawImage(good,0,0,64,64);
      ctx.restore();
      return Array.from(ctx.getImageData(32,32,1,1).data);
    };
    return paint();
  })`);
  assert.deepEqual(color,[0,0,0,255]);
  assert.equal(center('exposed'),true);
  const original=await shot();
  const trace=background(args(f,'tint',[...watch.slice(0,-1),'1500']));
  await trace.ready();
  const inverted=await view.evaluate('paint("invert(1)")');
  assert.deepEqual(inverted,[255,255,255,255]);
  const tinted=await shot();assert.notEqual(tinted,original);
  await view.evaluate('cover.hidden=false');
  const covered=await shot();assert.notEqual(covered,tinted);
  assert.deepEqual(await view.evaluate('paint()'),color);
  assert.equal(await shot(),covered);
  const done=await trace.exit;assert.equal(done.code,0,done.errors);
  const traceData=json(f.file('tint','canvas.json'));
  assert.deepEqual(traceData.draws.map(d=>d.layerCandidates),[[0],[0]]);
  assert.match(traceData.draws[0].filter,/^invert\(/);
  assert.equal(traceData.draws[1].filter,'none');
  assert.equal(traceData.finalComposition,'unknown');assert.equal(traceData.cleanup,'restored');
  assert.equal(center('covered'),false);
  assert.equal(await view.evaluate('ctx.drawImage===initialDraw&&!Object.hasOwn(ctx,"drawImage")'),true);
  await view.evaluate('cover.remove()');
  assert.equal(center('exposed-again'),true);
  assert.equal(await shot(),original);
});
