'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {browser,options,background,json}=require('./owned-chrome.cjs');
const html=`<!doctype html><title>Neutral watch</title><input id="private_input" type="password">
<button id="one" onclick="window.count++">Read</button><div>Landmark</div>
<script>window.count=0;console.error('private_cached');</script>`;
async function watch(t,f,name,seconds=12){
  const monitor=background(['star','watch',...f.isolated,'--out',f.file(name),'--seconds',String(seconds)]);
  t.after(async()=>{if(monitor.child.exitCode===null&&!monitor.child.signalCode)monitor.child.kill();await monitor.exit});
  const status=await monitor.ready();
  assert.equal(status.status,'watching');
  assert.equal(fs.existsSync(f.file(name)),false);
  return monitor;
}
async function verify(f,name,monitor,kind){
  const result=await monitor.exit;
  assert.equal(result.code,2,JSON.stringify(result));
  assert.doesNotMatch(result.errors+result.stdout,/private_/);
  const incident=json(f.file(name,'incident.json'));
  const manifest=json(f.file(name,'manifest.json'));
  assert.equal(manifest.status,'captured');
  const summary=JSON.parse(result.stdout.trim().split('\n').at(-1));
  assert.deepEqual(summary.capsule,{status:'diagnostic',reason:'engine-unavailable'});
  assert.equal(manifest.capsule.status,summary.capsule.status);
  assert.equal(manifest.capsule.reason,summary.capsule.reason);
  assert.equal(incident.trigger.kind,kind);
  assert.ok(fs.statSync(f.file(name,'screenshot.png')).size>1000);
  assert.doesNotMatch(JSON.stringify([incident,manifest]),/private_/);
  return incident;
}
test('watch ignores initial console, same-origin child errors and short blanks, stops quietly with no output',options,async t=>{
  const f=await browser(t,html);
  const monitor=await watch(t,f,'clean',2);
  await f.evaluate(`(()=>{const child=document.createElement("iframe");document.body.append(child);
    child.contentWindow.console.error('private_frame');document.body.hidden=true;
    setTimeout(()=>{document.body.hidden=false},180);return true})()`);
  const result=await monitor.exit;
  assert.equal(result.code,0,result.errors);
  assert.match(result.stdout,/"status":"quiet"/);
  assert.equal(fs.existsSync(f.file('clean')),false);
});
test('watch captures the last 15 gestures including a separate CLI action and no typed or console payloads',options,async t=>{
  const f=await browser(t,html);
  const monitor=await watch(t,f,'caught');
  await f.evaluate(`(()=>{for(let i=0;i<25;i++){document.querySelector('button').click();console.log("private_console",i)}
    const field=document.querySelector('input');field.value='private_value';
    field.dispatchEvent(new InputEvent('input',{data:'private_input'}));return true})()`);
  f.run(['play','action',...f.isolated,'--file',f.write('click.json',{type:'web-click',selector:'#one'}),'--out',f.file('action')]);
  assert.equal(await f.evaluate('count'),26);
  await f.evaluate(`(()=>{console.error('private_broken');console.error('private_again');return true})()`);
  const incident=await verify(f,'caught',monitor,'console.error');
  assert.equal(incident.steps.length,15);
  assert.equal(incident.steps.at(-1).kind,'click');
  assert.equal(incident.steps.at(-2).kind,'input');
  assert.equal(incident.console.length,15);
  assert.ok(incident.trigger.stack.length);
});
test('watch records exceptions, promises and sustained layout symptoms separately',options,async t=>{
  const f=await browser(t,html);
  for(const [kind,action] of [
    ['error',"setTimeout(()=>{throw Error('private_unhandled')},10)"],
    ['unhandledrejection',"setTimeout(()=>Promise.reject(Error('private_promise')),10)"],
    ['overflow',"document.body.style.width='300vw'"],
    ['blank',"document.body.innerHTML='<div hidden>private_hidden</div>'"]
  ]){
    const monitor=await watch(t,f,kind);
    await f.evaluate(action);
    const incident=await verify(f,kind,monitor,kind);
    if(kind==='overflow')await f.evaluate("document.body.style.width=''");
    if(['error','unhandledrejection'].includes(kind))assert.ok(incident.trigger.stack.length);
  }
});
test('watch cannot adopt a different same-tab location',options,async t=>{
  const f=await browser(t,html);
  const monitor=await watch(t,f,'stale');
  await f.evaluate("setTimeout(()=>{location.hash='another';console.error('private_after')},50)");
  const result=await monitor.exit;
  assert.equal(result.code,1);
  assert.match(result.errors,/PC_DOCUMENT_CHANGED/);
  assert.equal(fs.existsSync(f.file('stale')),false);
});
