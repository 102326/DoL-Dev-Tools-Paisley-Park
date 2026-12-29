'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {browser,options,json,ChromeHost}=require('./owned-chrome.cjs');

const html=`<!doctype html><style>
  #sample{position:absolute;left:10px;top:10px;width:160px;height:40px;padding:0}
  span{display:block;height:100%}aside{position:absolute;inset:0;background:#ccc}
</style>
<button id="sample"><span>Private sample</span></button><aside></aside>
<script>
window.received=[];
document.addEventListener('click', e=>received.push([e.target.localName,e.isTrusted,e.clientX,e.clientY]),true);
</script>`;

test('web-click hits the rendered control, never falls through a cover or falls back to DOM activation',options,async t=>{
  const f=await browser(t,html);
  const host=await new ChromeHost(f.record.target).open();
  try{await assert.rejects(host.send('Input.dispatchMouseEvent',{type:'mousePressed',x:90,y:30}),/Unsupported/)}
  finally{host.close()}
  const act=(dir,type,exit=0,selector='#sample')=>{
    const r=f.run(['play','action',...f.isolated,'--file',f.write(dir+'.json',{type,selector}),'--out',f.file(dir)],exit);
    const report=json(f.file(dir,'manifest.json'));
    assert.equal(report.businessOutcome,'not-inferred');
    assert.doesNotMatch(r.stdout+r.stderr,/#sample|Private sample/);
    return {r,report};
  };
  for (const [dir,selector,reason] of [['covered','#sample','covered'],['absent','#sample.missing','missing']]) {
    const {r,report}=act(dir,'web-click',1,selector);
    assert.equal(report.status,'not-dispatched');assert.equal(report.failure.reason,reason);
    assert.match(r.stderr,new RegExp('reason='+reason));assert.deepEqual(await f.evaluate('received'),[]);
  }
  const dom=act('force','web-activate');
  assert.equal(JSON.parse(dom.r.stdout).input,'dom-activation');
  assert.deepEqual(await f.evaluate('received'),[['button',false,0,0]]);
  await f.evaluate('document.querySelector("aside").remove()');
  await f.evaluate('document.querySelector("button").setAttribute("aria-disabled","true")');
  assert.equal(act('disabled','web-click',1).report.status,'not-dispatched');
  await f.evaluate('document.querySelector("button").removeAttribute("aria-disabled")');
  assert.equal(act('invalid','web-click',1,'#bad[').report.failure.reason,'selector');
  assert.equal(act('ambiguous','web-click',1,'button,span').report.failure.reason,'ambiguous');
  const pointer=act('open','web-click');
  assert.equal(JSON.parse(pointer.r.stdout).input,'cdp-mouse');
  assert.equal(JSON.parse(pointer.r.stdout).diff.focus.after,'button');
  assert.equal(json(f.file('open','diff.json')).focus.after,'button#sample');
  assert.equal(pointer.report.status,'dispatch-acknowledged');
  assert.equal(pointer.report.action.type,'web-click');
  assert.deepEqual(await f.evaluate('received.slice(1)'),[['span',true,90,30]]);
  await f.evaluate('document.querySelector("button").style.top="200vh"');
  assert.equal(act('outside','web-click',1).report.failure.reason,'outside');
  assert.equal(await f.evaluate('received.length'),2);
});

test('a hover replacement cannot switch the held button or make Journey run its second step',options,async t=>{
  const f=await browser(t,html);
  await f.evaluate(`(()=>{
    document.querySelector('aside').remove();
    const old=document.querySelector('button');
    old.addEventListener('mouseenter',()=>old.replaceWith(old.cloneNode(true)));
  })()`);
  const steps=[{type:'web-click',selector:'#sample'},{type:'web-activate',selector:'#sample'}];
  f.run(['play','journey',...f.isolated,'--file',f.write('steps.json',{schemaVersion:1,steps}),'--out',f.file('run')],1);
  const report=json(f.file('run','manifest.json'));
  assert.equal(report.steps.length,1);
  assert.equal(report.steps[0].diagnostic.reason,'changed');
  assert.deepEqual(await f.evaluate('received'),[]);
});

test('a lost click after pointer down is uncertain and never replays',options,async t=>{
  const f=await browser(t,html);
  await f.evaluate(`(()=>{
    const lid=document.querySelector('aside');lid.hidden=true;
    document.querySelector('button').addEventListener('mousedown',()=>{lid.hidden=false;window.down=(window.down||0)+1});
  })()`);
  const args=['play','action',...f.isolated,'--file',f.write('act.json',{type:'web-click',selector:'#sample'}),'--out',f.file('run')];
  const r=f.run([...args,'--format','text'],1);
  assert.match(r.stderr,/pointer-unconfirmed/);
  assert.match(r.stderr,/输入结果未知，不要重放/);
  assert.doesNotMatch(r.stderr,/#sample|Private sample/);
  const report=json(f.file('run','manifest.json'));
  assert.equal(report.status,'dispatching-unknown');assert.equal(report.automaticReplay,false);
  assert.equal(report.pointer,'released');assert.equal(report.page,undefined);
  assert.equal(await f.evaluate('window.down'),1);
});

test('a single click with body initially focused can replace the control and focus its successor',options,async t=>{
  const f=await browser(t,`<!doctype html><button data-private="PRIVATE_CASE">Private label</button>
    <script>
      window.turns=0;
      const original=document.querySelector('button');
      original.onclick=()=>{
        window.turns++;
        const next=original.cloneNode(true);
        original.replaceWith(next);next.focus();
      };
    </script>`);
  const action=f.write('action.json',{type:'web-click',selector:'[data-private="PRIVATE_CASE"]'});
  const r=f.run(['play','action',...f.isolated,'--file',action,'--out',f.file('run'),'--format','text']);
  const diff=json(f.file('run','diff.json'));
  assert.equal(diff.focus.before,'body');
  assert.equal(diff.focus.previousDetached,false);
  assert.deepEqual(diff.control,{match:'different',previousDetached:true,focusWithin:true});
  assert.match(r.stdout,/匹配另一控件，原控件已移除，焦点在当前控件内/);
  assert.doesNotMatch(JSON.stringify(diff)+r.stdout+r.stderr,/PRIVATE_CASE|Private label/);
  assert.equal(await f.evaluate('window.turns'),1);
});
