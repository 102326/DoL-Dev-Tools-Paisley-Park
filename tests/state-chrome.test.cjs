'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {browser,options,json,example}=require('./owned-chrome.cjs');
const html=fs.readFileSync(example('panel.html'),'utf8');
const setup=`(()=>{
 const v=SugarCube.State.variables;
 v.kit={part:Array.from({length:1500},(_,i)=>({sku:i,level:7})),flag:true};
 v.clock=1;v.clockwise=2;v.money=1000;
 let n=0;const btn=document.querySelector('#signal');btn.onclick=null;
 btn.addEventListener('click',()=>{n++;v.kit.part[1499].level++;delete v.kit.flag;v.kit.badge=14;v.clock++;v.clockwise++;v.money-=10});
 window.numberOfClicks=()=>n;return true;
})()`;
test('state CLI sees nested writes in 3001 leaves, compares two exports, discloses filters, refuses substitution',options,async t=>{
  const f=await browser(t,html);
  await f.evaluate(setup);
  const snap=name=>f.run(['snapshot','--only','state',...f.target,'--out',f.file(name)]);
  snap('a');
  const act=f.write('click.json',{type:'web-click',selector:'#signal'});
  const res=f.run(['play','action',...f.isolated,'--file',act,'--out',f.file('click'),'--state-diff','yes','--ignore','$clock']);
  const changes=json(f.file('click','state-diff.json'));
  assert.equal(changes.complete,true);
  assert.equal(JSON.parse(res.stdout).stateDiff.changed,5);
  assert.equal(changes.before.ignored,1);
  assert.ok(changes.compared>3000);
  assert.deepEqual(changes.changes.map(x=>x.path).sort(),['$clockwise','$kit.badge','$kit.flag','$kit.part[1499].level','$money']);
  assert.equal(json(f.file('click','manifest.json')).businessOutcome,'not-inferred');
  assert.equal(fs.existsSync(f.file('click','state-before.json')),false);
  snap('b');
  const compare=['diff',f.file('a','state.json'),f.file('b','state.json')];
  f.run([...compare,'--out',f.file('all')]);
  assert.equal(json(f.file('all','diff.json')).changed,6);
  f.run([...compare,'--ignore','$clock','--out',f.file('picked')]);
  const report=json(f.file('picked','diff.json'));
  assert.equal(report.ignoredChanges,1);assert.deepEqual(report.changes,changes.changes);
  assert.match(f.run([...compare,'--out',f.file('all')],1).stderr,/OUTPUT_EXISTS/);
  const bad=json(f.file('a','state.json'));bad.rows.pop();
  assert.match(f.run(['diff',f.write('bad.json',bad),f.file('b','state.json'),'--out',f.file('wrong')],1).stderr,/STATE_MISMATCH/);
  assert.equal(fs.existsSync(f.file('wrong')),false);
  assert.equal(await f.evaluate('numberOfClicks()'),1);
});
test('state gaps stay partial, explicitly narrowed paths work, per-step Journey stops after incomplete evidence',options,async t=>{
  const f=await browser(t,html);
  await f.evaluate(setup);
  await f.evaluate(`(()=>{const v=SugarCube.State.variables;v.kit.loop=v.kit;v.privateToken='PRIVATE_TEST';return true})()`);
  const r=f.run(['snapshot','--only','state',...f.target,'--out',f.file('partial')],2);
  assert.equal(JSON.parse(r.stdout).complete,false);
  const partial=json(f.file('partial','state.json'));
  assert.ok(partial.gaps.some(g=>g.reason==='cycle'));
  assert.doesNotMatch(JSON.stringify(partial),/privateToken|PRIVATE_TEST/);
  const file=f.write('steps.json',{schemaVersion:1,steps:[{type:'web-click',selector:'#signal'},{type:'web-click',selector:'#signal'}]});
  const base=['play','journey',...f.isolated,'--file',file,'--state-diff','yes'];
  f.run([...base,'--out',f.file('stopped')],1);
  assert.equal(await f.evaluate('numberOfClicks()'),1);
  const stopped=json(f.file('stopped','manifest.json'));
  assert.equal(stopped.status,'partial');assert.match(stopped.steps[0].outcome,/acknowledged/);
  f.run([...base,'--paths','$money,$kit.part[1499].level','--out',f.file('verified')]);
  assert.equal(await f.evaluate('numberOfClicks()'),3);
  for(let i=0;i<2;i++)assert.equal(json(f.file('verified','step-'+i+'-state-diff.json')).changed,2);
});
test('missing state cannot dispatch a requested state-dependent action',options,async t=>{
  const f=await browser(t,'<button id="plain" onclick="window.clicks++">Test</button><script>window.clicks=0</script>');
  const r=f.run(['play','action',...f.isolated,'--file',f.write('a.json',{type:'web-click',selector:'#plain'}),
    '--state-diff','yes','--out',f.file('absent')],1);
  assert.match(r.stderr,/STATE_UNAVAILABLE/);
  assert.equal(json(f.file('absent','manifest.json')).status,'not-dispatched');
  assert.equal(await f.evaluate('clicks'),0);
});

test('action summaries separate UI, clock, delayed settlement and a single acknowledged click',options,async t=>{
  const f=await browser(t,'<!doctype html><button id="panel">Show</button><button id="order">Order</button><p hidden>Open</p>');
  await f.evaluate(`(()=>{
    const v={stock:{count:7},clock:0,flag:true};
    window.SugarCube={State:{variables:v}};window.orders=0;
    document.querySelector('#panel').onclick=()=>{document.querySelector('p').hidden=false};
    document.querySelector('#order').onclick=()=>{
      orders++;v.clock++;
      new Promise(resolve=>{window.release=resolve}).then(()=>{v.stock.count--;delete v.flag;v.reward=50;window.complete=true});
    };
    return true;
  })()`);
  const click=(selector,key,extra=[])=>JSON.parse(f.run(['play','action',...f.isolated,
    '--file',f.write(key+'.json',{type:'web-click',selector}),'--out',f.file(key),'--state-diff','yes',...extra]).stdout);
  const view=click('#panel','open');
  assert.equal(await f.evaluate('document.querySelector("p").hidden'),false);
  assert.equal(view.stateDiff.changed,0);assert.equal(view.stateDiff.complete,true);
  const snap=name=>f.run(['snapshot','--only','state',...f.target,'--out',f.file(name)]);
  snap('start');
  const result=click('#order','buy',['--ignore','$clock']);
  assert.equal(result.status,'dispatch-acknowledged');assert.equal(result.businessOutcome,'not-inferred');
  assert.equal(result.stateDiff.evidence,'state-diff.json');
  assert.equal(result.stateDiff.changed,0);assert.equal(result.stateDiff.ignoredBefore,1);assert.equal(result.stateDiff.ignoredAfter,1);
  assert.deepEqual(await f.evaluate('[orders,Boolean(window.complete),SugarCube.State.variables.stock.count]'),[1,false,7]);
  assert.equal(await f.evaluate('(window.release(), true)'),true);
  assert.equal(await f.evaluate('window.complete'),true);
  snap('done');
  const compare=['diff',f.file('start','state.json'),f.file('done','state.json')];
  const all=JSON.parse(f.run([...compare,'--out',f.file('all')]).stdout);
  const brief=JSON.parse(f.run([...compare,'--ignore','$clock','--out',f.file('work')]).stdout);
  assert.equal(all.changed,4);assert.equal(brief.changed,3);
  assert.equal(brief.ignoredChanges,1);assert.equal(brief.evidence,'diff.json');
  assert.deepEqual(brief.kinds,{added:1,removed:1,updated:1});
  assert.deepEqual(json(f.file('work','diff.json')).changes.map(c=>c.path).sort(),['$flag','$reward','$stock.count']);
  assert.equal(await f.evaluate('orders'),1);
});

test('offline diff can opt into bounded path samples without printing stored values',options,async t=>{
  const f=await browser(t,html);
  const snap=d=>f.run(['snapshot','--only','state',...f.target,'--paths','$readings,$items,$label,$other,$tick',
    '--show-strings','yes','--out',f.file(d)]);
  await f.evaluate('Object.assign(SugarCube.State.variables,{label:"OLD_VALUE",items:[{weight:7}],other:1,tick:1}),true');
  snap('first');
  await f.evaluate('Object.assign(SugarCube.State.variables,{label:"NEW_VALUE",items:[{weight:8}],readings:1,other:2,tick:2}),true');
  snap('second');
  const diff=['diff',f.file('first','state.json'),f.file('second','state.json'),'--ignore','$tick'];
  const plain=f.run([...diff,'--out',f.file('plain')]);
  assert.doesNotMatch(plain.stdout,/readings|weight|label|VALUE|tick/);
  const brief=f.run([...diff,'--sample-paths','yes','--out',f.file('view')]);
  const r=JSON.parse(brief.stdout),full=json(f.file('view','diff.json'));
  assert.equal(r.changed,4);assert.equal(r.remaining,1);assert.equal(r.ignoredChanges,1);
  assert.deepEqual(r.sample,full.changes.slice(0,3).map(({path,kind})=>({path,kind})));
  assert.deepEqual(json(f.file('plain','diff.json')),full);
  assert.doesNotMatch(brief.stdout,/OLD_VALUE|NEW_VALUE|\$tick/);
  f.run([...diff,'--sample-paths','no','--out',f.file('invalid')],1);
  assert.equal(fs.existsSync(f.file('invalid')),false);
});
