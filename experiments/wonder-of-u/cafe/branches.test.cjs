'use strict';
// Explicit opt-in. The private E46 lab inputs do not ship with this project.
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const {createHash} = require('node:crypto');
const {spawnSync} = require('node:child_process');
const pc = require('../../../scripts/lib/pc-session.cjs');
const {ChromeHost} = require('../../../scripts/lib/chrome-host.cjs');
const {inspect} = require('../loaded-script.cjs');
const {snapshot,targetIdentity} = require('../../../scripts/lib/dev-receipt-store.cjs');
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const {GE_CAFE_E46:input, GE_CAFE_CHROME:chrome} = process.env;

const {suggest} = require('../playtest.cjs');
const startScene = {passage:'Start',turn:1,time:'20:50',cups:0,net:0,memory:null,
  text:'20:50，每杯卖 4 枚，成本 1 枚。',tonight:'',morning:'',routes:'rush,stay'};
const endings = {
  rush:{cups:3,net:9,memory:'timetable',
    tonight:'当晚，两位客人攥着热咖啡跑向车站。等你擦干净台面，阿梨已经带着纸袋走了。',
    morning:'第二天早上，乘客捎来一张新的末班车时刻表。'},
  stay:{cups:1,net:3,memory:'photo',
    tonight:'当晚，你谢绝了外带单。纸袋里是一张泛黄的老照片。阿梨指着照片里的小店，说那就是你现在的咖啡店。',
    morning:'第二天早上，阿梨把你们昨晚发现的老照片挂在吧台旁。'}
};
function resultScene({cups,net,memory,tonight,morning}) {
  return {passage:'Start',turn:1,time:'08:00',cups,net,memory,tonight,morning,routes:'restore',
    text:`卖出 ${cups} 杯，净赚 ${net} 枚。\n${tonight}\n${morning}`};
}

test('Cafe Recipe rejects missing, crossed and leftover scenes even with the right earnings', () => {
  const operations = require('./recipe.cjs').operations;
  const restore = operations.find(o=>o.id==='restore');
  for (const [id,other] of [['rush','stay'],['stay','rush']]) {
    const choice = operations.find(o=>o.id===id);
    const ending = endings[id], result = resultScene(ending);
    assert.deepEqual(choice.outcome(startScene,result),{occurred:true,spent:0});
    assert.deepEqual(restore.outcome(result,startScene),{occurred:true,spent:0});
    for (const field of ['tonight','morning']) {
      for (const wrong of ['',endings[other][field],ending[field]+endings[other][field]]) {
        const crossed = resultScene({...ending,[field]:wrong});
        assert.equal(choice.outcome(startScene,crossed).occurred,false,id+' '+field);
      }
      const stale = {...startScene,[field]:ending[field],text:startScene.text+'\n'+ending[field]};
      assert.equal(restore.outcome(result,stale).occurred,false);
      assert.equal(choice.quote(stale),null);
    }
    assert.equal(choice.outcome(startScene,{...result,text:result.text+'\n'+endings[other].morning}).occurred,false);
  }
});

// Operation IDs appear in assertions, never in the brief or the selection policy.
for (const scenario of [
  {priorities:['backstory','net'],maxActions:4,expected:['stay','restore','rush'],stop:'planned-branches-observed'},
  {priorities:['net','backstory'],maxActions:2,expected:['rush'],stop:'budget'}
]) test('E46 Start · '+scenario.priorities.join(' then ')+' · '+scenario.stop, {
  skip: !input && !chrome && 'Needs isolated E46 lab inputs and explicit Chrome'
}, async t => {
  assert.ok(input && chrome && path.isAbsolute(input) && path.isAbsolute(chrome));
  const root = path.resolve(__dirname,'../../..');
  // This research checkout can contain uncommitted work under the same HEAD.
  // Keep the reviewed inputs with the run; do not infer them on the next handoff.
  const source = () => snapshot(root,[
    'examples/creator/cafe.html','experiments/wonder-of-u/playtest.cjs',
    'experiments/wonder-of-u/cafe/cafe.js','experiments/wonder-of-u/cafe/recipe.cjs',
    'experiments/wonder-of-u/cafe/branches.test.cjs','scripts/dol-dev.cjs',
    'scripts/lib/game-project-provider.cjs','scripts/lib/game-goal.cjs','scripts/lib/game-capabilities.cjs'
  ]);
  const inputs = source();
  const base = fs.readFileSync(path.join(input,'host-new/index.html'));
  const loader = fs.readFileSync(path.join(input,'new.zip.js'));
  assert.equal(digest(base),'eac0b43ee46aa6cae800cc9805ff34301d8bd8fa31e1ab7ed700a06e6cad19fc');
  assert.equal(digest(loader),'9c04406a1ceb26822b4a14c0cb75d2cabeba5537960939ce427372ae31e35c3f');
  const addon = fs.readFileSync(path.join(__dirname,'cafe.js'));
  const recipe = require.resolve('./recipe.cjs'), recipeSha256 = digest(fs.readFileSync(recipe));
  const artifacts = path.join(root,'artifacts');
  fs.mkdirSync(artifacts,{recursive:true});
  const out = fs.mkdtempSync(path.join(artifacts,'ger-cafe-'));
  t.diagnostic('Local evidence: '+path.basename(out));
  const write = (name,value) => {
    const file = path.join(out,name);
    fs.writeFileSync(file,Buffer.isBuffer(value)||typeof value==='string'?value:JSON.stringify(value,null,2),{flag:'wx'});
    return file;
  };
  write('inputs.json',inputs);
  assert.equal(inputs.files.find(f=>f.name.endsWith('/cafe.js')).sha256,digest(addon));
  assert.equal(inputs.files.find(f=>f.name.endsWith('/recipe.cjs')).sha256,recipeSha256);
  const html = base.toString('utf8').replace('</head>','<script defer src="/cafe.js"></script></head>');
  const resources = write('resources.json',{schemaVersion:1,resources:[
    {urlPath:'/loader.js',file:write('loader.js',loader)},
    {urlPath:'/cafe.js',file:write('cafe.js',addon)}
  ]});
  const host = await pc.start({chrome,file:write('index.html',html),resources,
    mode:'headless',port:'19249',out:path.join(out,'pc')});
  t.after(()=>host.stop());
  const {target} = host.record, dir = path.join(out,'goal');
  const browser = await new ChromeHost(target).open();
  t.after(()=>browser.close());
  const probe = () => browser.evaluate('('+require(recipe).operations[0].read.toString()+')()');
  let opening;
  for (let i=0;i<100;i++){
    if (await browser.evaluate('!!document.querySelector("#sf-native-inspector-open") && !!document.querySelector("#ge-rain-cafe")')){
      opening = await probe();
      if (opening.routes==='rush,stay') break;
    }
    await new Promise(resolve=>setTimeout(resolve,200));
  }
  assert.deepEqual(opening,startScene);
  write('opening.json',opening);
  const loaded = await inspect(host.record,'/cafe.js',digest(addon));
  write('loaded.json',loaded);
  assert.equal(loaded.status,'matched');
  assert.equal(loaded.comparableTextSha256,digest(addon));
  const run = (name,...args) => {
    const {status,stdout,stderr} = spawnSync(process.execPath,
      [path.join(root,'scripts/dol-dev.cjs'),...args,'--test-environment','yes'],
      {encoding:'utf8',windowsHide:true,timeout:60000,maxBuffer:8*1024*1024});
    write(name+'.log',{status,stdout,stderr});
    assert.equal(status,0,name);
    const v = JSON.parse(stdout);
    assert.equal(v.pending,false);
    assert.ok((name==='cancel'?['cancelled']:['active','completed']).includes(v.status));
    return v;
  };
  const brief = {recipeSha256,location:'雨夜咖啡店',actor:'阿梨',priorities:scenario.priorities,
    changed:['net'],maxActions:scenario.maxActions,allowRestore:true};
  write('brief.json',brief);
  const steps = ['first','return','contrast'];
  const request = {name:'cafe',mode:'development',requiredCheckpoints:steps,
    goal:{kind:'project-experiment',recipe,predicate:{kind:'reach-passage',passage:'Start'},
      scope:{host:'chrome',profileId:target.profileId,origin:target.origin,workspace:__dirname,
        intents:['experiment'],dataDomain:'chrome-origin-storage'}},
    budget:{timeoutMs:240000,maxActions:4,maxObservations:18,maxReplans:5,maxSpend:0}};
  let v = run('initial','game-goal-start','--file',write('request.json',request),'--store',path.join(out,'ger.sqlite'),
    '--host','chrome','--host-file',host.hostFile,'--out',dir);
  const start=v, trace=[];
  let advice;
  for (let i=0;i<steps.length;i++){
    const cmd = (op,value) => run(i+'-'+op,'game-session','--goal',dir,'--operation',op,
      ...(value?['--file',write(i+'-'+op+'.json',value)]:[]));
    if (v.phase==='observing') v = cmd('request');
    advice = suggest(brief,start,v);
    write(i+'-advice.json',advice);
    if (advice.stop) break;
    const {operation,proposal}=advice;
    const choice=v.decision.scene.choices.find(c=>c.ref===proposal.actionRef);
    assert.equal(choice.playtest.operation,operation);
    if (i && choice.playtest.role==='choice') assert.equal(proposal.sameStartAs,trace[0].attemptId);
    const ready = cmd('propose',proposal);
    assert.equal(ready.phase,'ready');
    if (proposal.sameStartAs) assert.equal(ready.matchedStartAttemptId,proposal.sameStartAs);
    const after = cmd('dispatch');
    const w = after.decision.outcomes.find(x=>x.evidence?.operation===operation);
    assert.equal(w?.outcome,'occurred');
    assert.equal(w.evidence.recipeSha256,recipeSha256);
    const seen = await probe();
    write(i+'-seen.json',seen);
    if (operation==='restore') assert.deepEqual(seen,opening);
    else assert.deepEqual(seen,resultScene(endings[operation]));
    trace.push({operation,attemptId:w.attemptId,forecast:choice.playtest.forecast,observed:seen});
    advice = suggest(brief,start,after);
    write(i+'-after-advice.json',advice);
    v = cmd('checkpoint',{name:steps[i],predicate:'operation-occurred',operation,
      intent:'experiment',attemptId:w.attemptId,recipeSha256});
    if (advice.stop) break;
  }
  assert.equal(advice.stop,scenario.stop);
  assert.deepEqual(trace.map(x=>x.operation),scenario.expected);
  assert.equal(v.actions,trace.length);
  assert.deepEqual(v.checkpoints.filter(c=>c.passed).map(c=>c.attemptId),trace.map(x=>x.attemptId));
  if (advice.stop==='budget') {
    assert.deepEqual(advice.untried,['stay']);
    assert.equal(v.status,'active');
    v=run('cancel','game-session','--goal',dir,'--operation','cancel');
    assert.equal(v.status,'cancelled');
    assert.deepEqual(await probe(),JSON.parse(fs.readFileSync(path.join(out,'0-seen.json'))));
  } else {
    assert.deepEqual(advice.untried,[]);
    assert.equal(v.status,'completed');
  }
  await browser.assertBound();
  const finalInputs = source();
  assert.equal(finalInputs.head,inputs.head);
  assert.equal(finalInputs.sha256,inputs.sha256);
  write('summary.json',{status:v.status,pending:v.pending,actions:v.actions,checkpoints:v.checkpoints,trace,advice,
    head:inputs.head,inputsSha256:inputs.sha256,binding:targetIdentity(target),resourceDigest:host.record.resourceDigest,
    html:digest(html),loader:digest(loader),addon:digest(addon),recipeSha256,loaded});
});
