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
