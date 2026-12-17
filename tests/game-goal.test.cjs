const {test}=require('node:test'), assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),vm=require('node:vm');
const goal=require('../scripts/lib/game-goal.cjs');
function fixture(t,config={}) {
  // This coordinator fixture has a toy synchronous receiver, not a real DoL
  // link/Engine/profile. Its explicit local Outcome hook owns that test path.
  const native=require('../scripts/lib/game-native-provider.cjs');
  if(native.prepare){t.mock.method(native,'prepare');native.prepare=undefined;}
  const base=fs.mkdtempSync(path.join(os.tmpdir(),'dol-goal-'));
  t.after(()=>{assert.ok(path.resolve(base).startsWith(path.resolve(os.tmpdir())+path.sep));fs.rmSync(base,{recursive:true,force:true})});
  const state={passage:'Bedroom',turns:1,variables:{...(config.project?{money:5}:{}),location:'home',timeStamp:100,worn:{head:{variable:'naked',colour:null}}}};
  Object.defineProperty(state.variables,'wardrobe',{get(){if(config.purchaseInventory)return{head:config.purchaseInventory};throw Error('Full inventory must not be read by Goal coordinator')}});
  let clicks=0,forward=false,lost=false,user='0',evaluations=0,quoted=false;
  class Element {
    isConnected=true;tagName='A';textContent='normal game choice';
    getAttribute(name){return name==='data-passage'?this===root?state.passage:'Wardrobe':name==='href'?null:name==='aria-label'?this.textContent:null}
    getBoundingClientRect(){return{left:1,top:1,width:100,height:30}}
    getClientRects(){return[1]} contains(n){return n===this||(this.children||[]).some(child=>child.contains(n))}
    querySelectorAll(){return config.hideChoice?[]:[node]} querySelector(){return null}
    closest(selector){if(selector==='[inert]'||selector==='form')return null;if(selector.includes('.buy-button'))return quoted?root:null;if(selector.includes('#saves'))return config.save?root:null;return selector.includes('#passages')?root:null}
    matches(selector){if(selector.startsWith(':disabled'))return false;return !!config.save && selector.includes('.deleteButton')}
    click(){clicks++;state.passage=config.routes?.shift()||'Wardrobe';state.turns++;state.variables.timeStamp++;if(config.equip)state.variables.worn.head={variable:'test_cap',colour:'black'}}
  }
  const root=new Element(),node=new Element(),html={children:[root],classList:{contains:()=>false}};root.tagName='DIV';root.parentElement=html;root.children=[node];node.parentElement=root;node.children=[];
  const globals={TextEncoder,window:{SugarCube:{State:state}},HTMLElement:Element,innerWidth:400,innerHeight:700,
    getComputedStyle:()=>({display:'block',visibility:'visible',opacity:'1',pointerEvents:'auto'}),
    document:{documentElement:html,querySelector:()=>root,
      querySelectorAll:s=>s.startsWith('html > ')?[node]:s==='#passages > .passage'?[root]:s.includes('data-passage="Wardrobe"')?(state.passage==='Bedroom'?[node]:[]):s==='#choice'?[node]:[],elementFromPoint:()=>node}};
  if(config.progressingNarrative)globals.document.createTreeWalker=()=>{let read=false;return{nextNode:()=>read?null:(read=true,{parentElement:root,textContent:'Ordinary conversation stage '+clicks})}};
  const adb=async(...args)=>{
    const c=args.join(' ');
    if(c.includes('run-as')){if(c.endsWith(' pwd'))return Buffer.from('/data/user/0/com.example.game');if(c.endsWith(' id -u'))return Buffer.from('10042');if(c.endsWith('stat -c %d:%i .'))return Buffer.from('1:42');if(c.includes('files/.paisley-data-generation'))return Buffer.from('ABSENT')}
    if(c==='get-state')return Buffer.from('device');
    if(c==='shell am get-current-user')return Buffer.from(user);
    if(c.startsWith('shell dumpsys package'))return Buffer.from(`Package [com.example.game]\nversionName=1.0 versionCode=1\n signatures=PackageSignatures{fixture version:3, signatures:[${config.signingHash||'a11ce'}], past signatures:[]}\n User ${user}: installed=true`);
    if(c.includes('dumpsys activity'))return Buffer.from(`mResumedActivity: ActivityRecord{ u${user} com.example.game/.Main }`);
    if(c.includes('dumpsys window displays'))return Buffer.from(`mCurrentFocus=Window{ u${user} com.example.game/.Main }`);
    if(c==='shell pidof com.example.game')return Buffer.from('123');
    if(c==='shell cat /proc/net/unix')return Buffer.from('@webview_devtools_remote_123');
    if(c==='forward tcp:0 localabstract:webview_devtools_remote_123'){forward=true;return Buffer.from('55555')}
    if(c==='forward --list')return Buffer.from(forward?'test-device tcp:55555 localabstract:webview_devtools_remote_123\n':'');
    if(c==='forward --remove tcp:55555')forward=false;
    return Buffer.alloc(0);
  };
  const connect=async(_e,_t,onEvent)=>require('./fixtures/document-client.cjs')({close(){},isOpen:()=>true,
    async evaluate(expression){evaluations++;return vm.runInNewContext(expression,globals)},
    async send(method,params){
      if(method==='Runtime.evaluate')return{result:{objectId:config.project&&params.expression.includes('#passages > .passage')?'project-root':'node'}};
      if(method!=='Runtime.callFunctionOn')return{};
      if(config.commerceDrift&&params.functionDeclaration.includes('const observedRoot'))quoted=true;
      const args=(params.arguments||[]).map(a=>a.objectId==='passage-root'?root:a.value);
      const result=await vm.runInNewContext(`(${params.functionDeclaration})`,globals).call(params.objectId==='project-root'?root:node,...args);
      if(params.returnByValue===false && result===root)return {result:{objectId:'passage-root'}};
      if(config.nativeAckLost&&result?.receipt&&!lost){lost=true;throw Error('Native acknowledgement lost')}
      if(config.nativeContextLost&&result?.receipt&&!lost){lost=true;globals.window={SugarCube:globals.window.SugarCube}}
      if(config.userDrift && !params.functionDeclaration.includes('observedRoot'))user='1';
      if(config.disconnect && clicks && !lost){lost=true;throw Error('Acknowledgement lost')}
      return{result:{value:result}};
    }},onEvent);
  const file=path.join(base,'action.json');fs.writeFileSync(file,JSON.stringify({type:'web-click',selector:'#choice'}));
  // Explicit reviewed local receiver hook; returning no proof deliberately
  // exercises unknown/pending without claiming that the mock click is terminal.
  return{base,file,state,globals,options:{serial:'test-device',package:'com.example.game',out:path.join(base,'goal'),store:path.join(base,'sessions.sqlite'),testEnvironment:true},overrides:{adb,connect,readOutcome:async()=>[]},
    stats:()=>({clicks,forward,evaluations}),request:{name:'wardrobe',mode:'gameplay',goal:{kind:'reach-passage',passage:'Wardrobe'},budget:{timeoutMs:60000,maxActions:8,maxObservations:20}}};
}
const step=f=>({testEnvironment:true,file:f.file,intent:'navigation'});
test('existing Session links refuse unavailable Stores before database creation or host I/O',async t=>{
  for(const shape of ['missing','empty','directory'])await t.test(shape,async t=>{
    const f=fixture(t);await goal.start(f.options,f.request,f.overrides);await goal.advance(f.options.out,step(f),f.overrides);
    const original=goal.status(f.options.out),backup=f.options.store+'.preserved';fs.renameSync(f.options.store,backup);
    assert.equal(original.openEffects.length,1);
    if(shape==='empty')fs.writeFileSync(f.options.store,'');
    if(shape==='directory'){fs.mkdirSync(f.options.store);fs.writeFileSync(path.join(f.options.store,'sentinel'),'preserved');}
    let io=0;const overrides={...f.overrides,adb:async()=>{io++;throw Error('Unexpected host I/O')}};
    const calls=[()=>goal.status(f.options.out),()=>goal.advance(f.options.out,{testEnvironment:true},overrides),
      ...['status','request','propose','dispatch','resume','reconcile','checkpoint','cancel'].map(operation=>()=>goal.session(f.options.out,operation,{testEnvironment:true,file:f.file},overrides))];
    for(const call of calls){await assert.rejects(async()=>call(),{code:'SESSION_STORE_UNAVAILABLE'});assert.equal(io,0);
      if(shape==='missing')assert.equal(fs.existsSync(f.options.store),false);
      if(shape==='empty')assert.equal(fs.statSync(f.options.store).size,0);
      if(shape==='directory')assert.deepEqual(fs.readdirSync(f.options.store),['sentinel']);
    }
    if(shape!=='missing')fs.rmSync(f.options.store,{recursive:shape==='directory'});
    fs.renameSync(backup,f.options.store);assert.deepEqual(goal.status(f.options.out),original);
  });
});
function projectFixture(t,config={}){
 const f=fixture(t,{...config,project:true}),file=path.join(f.base,'project.cjs');
 const source=`module.exports={schemaVersion:1,operations:[{id:'prepare-money',label:'Prepare test currency',intent:'experiment',
  read:()=>({money:window.SugarCube.State.variables.money}),quote:()=>0,
  execute:async inputs=>{window.__projectRuns=(window.__projectRuns||0)+1;await Promise.resolve();window.SugarCube.State.variables.money=inputs.amount;return 'script returned'},
  outcome:(before,after,inputs)=>({occurred:after.money===inputs.amount,spent:0})}]}`;
 fs.writeFileSync(file,source);
 f.request.goal={kind:'project-experiment',recipe:file,inputs:{amount:10},
  scope:{workspace:f.base,serial:f.options.serial,package:f.options.package,userId:'0',signingHash:'a11ce',intents:['experiment'],dataDomain:'app-user-data'},
  predicate:{kind:'native-state',conditions:[{field:'money',op:'eq',value:10}]}};
 return {...f,source,recipe:file};
}
async function projectProposal(f,current){
 const d=current.decision,a=d.scene.choices.find(a=>a.capability.provider==='project-experiment');assert.ok(a);
 const p={...Object.fromEntries(['protocol','requestId','sessionId','bindingGeneration','epoch','revision','planRevision','memoryRevision'].map(k=>[k,d[k]])),actionRef:a.ref,reason:'Prepare authorized project state',plan:[],beliefs:[]};
 const file=path.join(f.base,'project-proposal.json');fs.writeFileSync(file,JSON.stringify(p));return file;
}

function playtestFixture(t){
 const f=projectFixture(t);
 delete f.overrides.readOutcome;
 f.request.mode='development';f.request.requiredCheckpoints=['last'];
 f.request.goal.predicate.conditions[0].value=7;
 const source=`
 const read=()=>({money:window.SugarCube.State.variables.money});
 const base={read,intent:'experiment',quote:()=>0};
 const choice={role:'choice',location:'Market',actor:'Vendor',expectedConsequence:'A different balance'};
 module.exports={schemaVersion:1,operations:[
  {...base,id:'first',label:'Earn',playtest:choice,execute:()=>window.SugarCube.State.variables.money+=5,
   outcome:(a,b)=>({occurred:b.money===a.money+5,spent:0})},
  {...base,id:'reset',label:'Restore',playtest:{...choice,role:'restore'},execute:()=>window.SugarCube.State.variables.money=5,
   outcome:(a,b)=>({occurred:b.money===5,spent:0})},
  {...base,id:'second',label:'Trade',playtest:choice,execute:()=>window.SugarCube.State.variables.money+=2,
   outcome:(a,b)=>({occurred:b.money===a.money+2,spent:0})},
  {...base,id:'different-reader',label:'Other contract',playtest:choice,read:()=>({money:5}),
   execute:()=>{},outcome:()=>({occurred:false,spent:0})}
 ]}`;
 fs.writeFileSync(f.recipe,source);
 const call=(op,input)=>{
   const file=path.join(f.base,'proposal.json');
   if(input)fs.writeFileSync(file,JSON.stringify(input));
   return goal.session(f.options.out,op,{testEnvironment:true,file},f.overrides);
 };
 const propose=(v,name,extra={})=>{
   const d=v.decision,action=d.scene.choices.find(c=>c.playtest?.operation===name);
   assert.ok(action);
   return call('propose',{...Object.fromEntries(['protocol','requestId','sessionId','bindingGeneration','epoch','revision','planRevision','memoryRevision'].map(k=>[k,d[k]])),
     actionRef:action.ref,reason:'Compare a reviewed branch',plan:[],beliefs:[],...extra});
 };
 return {...f,source,call,propose};
}

test('playtest compares two choices only against the settled starting projection in this Session',async t=>{
 const f=playtestFixture(t),start=await goal.start(f.options,f.request,f.overrides);
 const choice=start.decision.scene.choices.find(c=>c.playtest);
 assert.deepEqual(choice.playtest,{operation:'first',recipeSha256:require('node:crypto').createHash('sha256').update(f.source).digest('hex'),
   role:'choice',location:'Market',actor:'Vendor',expectedConsequence:'A different balance'});
 assert.ok(!('selected' in choice)&&!('before' in choice));
 const mismatch={code:'PLAYTEST_START_MISMATCH'};
 await assert.rejects(f.propose(start,'first',{sameStartAs:require('node:crypto').randomUUID()}),mismatch);
 await f.propose(start,'first');
 const sold=await f.call('dispatch'),first=sold.decision.outcomes[0];
 assert.equal(first.evidence.before,'private');assert.equal(first.evidence.after,'private');
 assert.equal(first.outcome,'occurred');assert.equal(f.state.variables.money,10);
 const match={sameStartAs:first.attemptId};
 await assert.rejects(f.propose(sold,'second',match),mismatch);
 assert.equal(goal.status(f.options.out).revision,sold.revision);
 await f.propose(sold,'reset');
 const restored=await f.call('dispatch'),reset=restored.decision.outcomes.find(o=>o.evidence.operation==='reset');
 assert.equal(f.state.variables.money,5);assert.equal(restored.pending,false);
 await assert.rejects(f.propose(restored,'reset',match),mismatch);
 await assert.rejects(f.propose(restored,'second',{sameStartAs:reset.attemptId}),mismatch);
 await assert.rejects(f.propose(restored,'different-reader',match),mismatch);
 const resumed=await f.call('resume');
 await assert.rejects(f.propose(restored,'second',match),/Stale decision/);
 const approved=await f.propose(resumed,'second',match);
 assert.equal(approved.matchedStartAttemptId,first.attemptId);
 const last=await f.call('dispatch');assert.equal(last.pending,false);assert.equal(last.actions,3);
 assert.equal(f.state.variables.money,7);
 const w=last.decision.outcomes.find(o=>o.evidence.operation==='second');
 const done=await f.call('checkpoint',{name:'last',predicate:'operation-occurred',intent:'experiment',operation:'second',attemptId:w.attemptId,recipeSha256:w.evidence.recipeSha256});
 assert.equal(done.status,'completed');
 f.options.out=path.join(f.base,'other');f.state.variables.money=5;
 const other=await goal.start(f.options,f.request,f.overrides);
 await assert.rejects(f.propose(other,'second',match),mismatch);
 assert.equal(goal.status(f.options.out).actions,0);
});

test('playtest metadata cannot expand authority and a matched proposal still checks live state',async t=>{
 const f=playtestFixture(t);
 for(const bad of ["role:'unknown'","role:'choice',selector:'#secret'","role:'choice',raw:'private'",
    "role:'choice',forecast:{net:Infinity}","role:'choice',forecast:{net:'private'}","role:'choice',forecast:{}"]){
   fs.writeFileSync(f.recipe,f.source.replace("role:'choice'",bad));
   assert.throws(()=>goal.validate(f.request),/Invalid playtest/);
 }
 fs.writeFileSync(f.recipe,f.source);
 const original=await goal.start(f.options,f.request,f.overrides);
 await f.propose(original,'first');const after=await f.call('dispatch');
 const sameStartAs=after.decision.outcomes[0].attemptId;
 await f.propose(after,'reset');const restored=await f.call('dispatch');
 fs.writeFileSync(f.recipe,f.source+'\n// changed');
 await assert.rejects(f.propose(restored,'second',{sameStartAs}),/Recipe changed/);
 fs.writeFileSync(f.recipe,f.source);
 await f.propose(restored,'second',{sameStartAs});
 f.state.variables.money=20;
 const blocked=await f.call('dispatch');
 assert.equal(f.state.variables.money,20);assert.equal(blocked.pending,false);
 assert.ok(!blocked.decision?.outcomes.some(o=>o.evidence?.operation==='second'&&o.outcome==='occurred'));
});

test('save-only scope accepts a structurally valid multi-operation Recipe and never observes or dispatches load/delete',async t=>{
 const f=projectFixture(t);delete f.overrides.readOutcome;f.request.goal.scope.intents=['save'];
 fs.writeFileSync(f.recipe,f.source.replace("intent:'experiment'","intent:'save'").replace(/\]\}$/,`,{id:'load',label:'Load',intent:'load-save',read:()=>{throw Error('Unauthorized load read')},quote:()=>0,execute:()=>{},outcome:()=>({occurred:true,spent:0})},{id:'delete',label:'Delete',intent:'delete-save',read:()=>{throw Error('Unauthorized delete read')},quote:()=>0,execute:()=>{},outcome:()=>({occurred:true,spent:0})}]}`));
 const current=await goal.start(f.options,f.request,f.overrides);
 assert.deepEqual(current.decision.scene.choices.map(a=>a.kind),['save']);
 const file=await projectProposal(f,current);await goal.session(f.options.out,'propose',{testEnvironment:true,file},f.overrides);
 const done=await goal.session(f.options.out,'dispatch',{testEnvironment:true},f.overrides);
 assert.equal(done.status,'completed');assert.equal(done.actions,1);assert.equal(done.pending,false);assert.equal(f.globals.window.__projectRuns,1);
 const p=require('../scripts/lib/game-project-provider.cjs'),sha=require('node:crypto').createHash('sha256').update(fs.readFileSync(f.recipe,'utf8')).digest('hex');
 for(const [operation,intent] of [['load','load-save'],['delete','delete-save']])assert.throws(()=>p.validateAction({type:p.id,operation,recipeSha256:sha,sourceHash:'a'.repeat(64),before:{},cost:0},intent,f.request.goal),/scope/);
 const broken=fs.readFileSync(f.recipe,'utf8').replace("id:'delete'","id:'load'");fs.writeFileSync(f.recipe,broken);
 assert.throws(()=>p.validateRequest(f.request),/Invalid/,'out-of-scope exports still receive structural validation');
});

test('completion observations verify native marker/root generation while fresh document connections remain automatic',async t=>{
 for(const mode of ['same-generation','marker','root','during-observation','checkpoint']){
  const f=projectFixture(t);delete f.overrides.readOutcome;
  const crypto=require('node:crypto'),target={serial:f.options.serial,package:f.options.package,userId:'0'},facts={target,signingHash:'a11ce',root:'/data/user/0/com.example.game',uid:'10042',inode:'1:42'};
  let token='a'.repeat(64),inode=facts.inode,connections=0,drift=false;
  const id=crypto.createHash('sha256').update(JSON.stringify({...facts,token})).digest('hex'),k=crypto.createHash('sha256').update(JSON.stringify([target.serial,target.package,target.userId])).digest('hex');
  const adb=f.overrides.adb,connect=f.overrides.connect;
  f.overrides.adb=async(...args)=>{const c=args.join(' ');if(c.includes('run-as')){if(c.endsWith(' pwd'))return facts.root;if(c.endsWith(' id -u'))return facts.uid;if(c.endsWith('stat -c %d:%i .'))return inode;if(c.endsWith('cat files/.paisley-data-generation'))return token}return adb(...args)};
  f.overrides.connect=async(...args)=>{connections++;const client=await connect(...args),evaluate=client.evaluate.bind(client);client.evaluate=async expression=>{const value=await evaluate(expression);if(drift&&mode==='during-observation')token='b'.repeat(64);return value};return client};
  const r=goal.open(f.options.store);try{r.db.exec('CREATE TABLE resources(k TEXT NOT NULL,generation INTEGER NOT NULL,doc TEXT NOT NULL,PRIMARY KEY(k,generation)); PRAGMA user_version=3');r.db.prepare('INSERT INTO resources VALUES(?,?,?)').run(k,1,JSON.stringify({status:'ready',generation:1,id}))}finally{r.close()}
  if(mode==='checkpoint'){f.request.mode='development';f.request.requiredCheckpoints=['saved-state']}
  const started=await goal.start(f.options,f.request,f.overrides);assert.equal(started.status,'active');f.state.variables.money=10;drift=true;
  if(mode==='marker'||mode==='checkpoint')token='b'.repeat(64);if(mode==='root')inode='1:43';
  if(mode==='same-generation'){const done=await goal.session(f.options.out,'resume',{testEnvironment:true},f.overrides);assert.equal(done.status,'completed');assert.equal(done.actions,0);assert.equal(connections,2,'new observation connection binds current document automatically')}
  else{let operation='request',settings={testEnvironment:true};if(mode==='checkpoint'){operation='checkpoint';settings.file=path.join(f.base,'checkpoint.json');fs.writeFileSync(settings.file,JSON.stringify({name:'saved-state',predicate:'goal-satisfied'}))}
   await assert.rejects(goal.session(f.options.out,operation,settings,f.overrides),/generation changed/);
   const state=goal.status(f.options.out);assert.notEqual(state.machine.value,'completed');assert.equal(state.checkpoints.length,0);assert.equal(state.actions,0);
  }
 }
});

test('unsupported quantity/slot preparation is refused before creating SQLite effects; a production Recipe can then settle and continue',async t=>{
 const f=projectFixture(t);delete f.overrides.readOutcome;
 const initial=await goal.start(f.options,f.request,f.overrides);
 for(const selected of [{type:'dol-shop',operation:'quantity-one'},{type:'sw-wardrobe',operation:'select-slot',slot:'head'}]){
  fs.writeFileSync(f.file,JSON.stringify(selected));
  await assert.rejects(goal.advance(f.options.out,{testEnvironment:true,file:f.file,intent:'menu'},f.overrides),{code:'MAPPING_UNAVAILABLE'});
  const r=goal.open(f.options.store);try{assert.equal(r.db.prepare('SELECT COUNT(*) AS n FROM effects').get().n,0);assert.equal(r.status(initial.goalId).actions,0)}finally{r.close()}
 }
 const fresh=await goal.session(f.options.out,'request',{testEnvironment:true},f.overrides),file=await projectProposal(f,fresh);
 await goal.session(f.options.out,'propose',{testEnvironment:true,file},f.overrides);
 const completed=await goal.session(f.options.out,'dispatch',{testEnvironment:true},f.overrides);
 assert.equal(completed.status,'completed');assert.equal(completed.pending,false);assert.equal(completed.actions,1);assert.equal(f.globals.window.__projectRuns,1);
});

test('shipped native save Recipe runs through production coordinator with save-only scope and its own durable operation witness',async t=>{
 const f=projectFixture(t);delete f.overrides.readOutcome;const records=new Map(),details=new Map();let saves=0,loads=0,deletes=0;
 Object.assign(f.state,{marshalForSave:function(){return {index:0,history:[{title:this.passage,variables:{money:this.variables.money,timeStamp:this.variables.timeStamp}}]}},deltaDecode:function(delta){return structuredClone(delta)}});
 const idb={active:true,async saveState(slot,_title,metadata){saves++;await Promise.resolve();records.set(slot,{slot,data:f.state.marshalForSave()});details.set(slot,{slot,data:{metadata}})},async getItem(slot){return records.get(slot)},async getSaveDetails(){return [...details.values()]},async deleteItem(){deletes++},async loadState(){loads++}};
 Object.assign(f.globals,{crypto:require('node:crypto').webcrypto,structuredClone});Object.assign(f.globals.window,{idb,StartConfig:{version:'0.5.12.13'}});f.globals.window.SugarCube.Save={onSave:{handlers:[]},onLoad:{handlers:[]}};
 const sha=v=>require('node:crypto').createHash('sha256').update(JSON.stringify(v)).digest('hex');
 const inputs={gameVersion:'0.5.12.13',slot:1,trial:'save-only-production',operation:'save',marshalDigest:sha(f.state.marshalForSave.toString()),decoderDigest:sha(f.state.deltaDecode.toString()),apiDigest:sha({sources:Object.fromEntries(['saveState','getItem','getSaveDetails','deleteItem','loadState'].map(k=>[k,idb[k].toString()])),hooks:{onSave:[],onLoad:[]}})};
 f.request.goal.recipe=path.resolve(__dirname,'../docs/recipes/dol-save-state.cjs');f.request.goal.scope.workspace=path.resolve(__dirname,'..');f.request.goal.scope.intents=['save'];f.request.goal.inputs=inputs;
 // An initially true state predicate is intentional. This workflow requires a
 // settled save witness before recording its requested development checkpoint.
 f.request.goal.predicate.conditions[0]={field:'money',op:'gte',value:0};f.request.mode='development';f.request.requiredCheckpoints=['save-witness'];
 const initial=await goal.start(f.options,f.request,f.overrides);assert.equal(initial.proof.satisfied,true);assert.equal(initial.actions,0);assert.deepEqual(initial.decision.scene.choices.map(a=>a.kind),['save']);
 const file=await projectProposal(f,initial);await goal.session(f.options.out,'propose',{testEnvironment:true,file},f.overrides);
 const after=await goal.session(f.options.out,'dispatch',{testEnvironment:true},f.overrides);assert.equal(after.pending,false);assert.equal(after.actions,1);assert.equal(saves,1);assert.equal(loads,0);assert.equal(deletes,0);
 const r=goal.open(f.options.store);try{const e=r.outcomeContext(r.status(initial.goalId)).effects[0];assert.equal(e.status,'settled');assert.equal(e.action.kind,'save');assert.equal(e.result.evidence.operation,'save-slot');assert.equal(e.result.evidence.executionCompleted,true);assert.equal(e.result.evidence.after.exists,true);assert.equal(e.result.evidence.after.metadata,inputs.trial)}finally{r.close()}
 const checkpoint=path.join(f.base,'save-checkpoint.json');
 const witness=after.decision.outcomes[0];
 const request={name:'save-witness',predicate:'operation-occurred',attemptId:witness.attemptId,
   intent:'save',operation:'save-slot',recipeSha256:witness.evidence.recipeSha256};
 // Test only copies of the actual stored result. No fabricated receipt reaches settlement.
 const store=goal.open(f.options.store);let effect,original;
 try{effect=store.effect(witness.attemptId);original=store.status(initial.goalId).config.goal}finally{store.close()}
 const project=require('../scripts/lib/game-project-provider.cjs');
 const valid=(e,g=original)=>project.validateReceipt(e.result,e,{goal:g,expected:request});
 assert.equal(valid(effect),true);
 assert.equal(valid(effect,{...original,inputs:{...original.inputs,slot:2}}),false);
 for(const breakProof of [
   e=>{e.result.outcome='not-occurred'},e=>{e.result.remoteClosed=false},
   e=>{e.result.evidence.executionCompleted=false},e=>{e.executionBinding.requestDigest='0'.repeat(64)},
   e=>{e.executionBinding.contract='unknown'},e=>{e.result.attemptId=require('node:crypto').randomUUID()}
 ]){
  const copy=structuredClone(effect);breakProof(copy);assert.equal(valid(copy),false);
 }
 const check=override=>{
  fs.writeFileSync(checkpoint,JSON.stringify({...request,...override}));
  return goal.session(f.options.out,'checkpoint',{testEnvironment:true,file:checkpoint},f.overrides);
 };
 for(const bad of [{operation:'load-slot'},{intent:'experiment'},{recipeSha256:'0'.repeat(64)},{attemptId:require('node:crypto').randomUUID()}])
   await assert.rejects(check(bad),{code:'CHECKPOINT_WITNESS_UNAVAILABLE'});
 await assert.rejects(check({passed:true}),/Invalid requested/);
 assert.equal(goal.status(f.options.out).observations,after.observations);
 const resumed=await goal.session(f.options.out,'resume',{testEnvironment:true},f.overrides);
 assert.equal(resumed.decision.outcomes[0].attemptId,witness.attemptId);
 fs.writeFileSync(checkpoint,JSON.stringify(request));
 const {main}=require('../scripts/dol-dev.cjs'),session=goal.session;
 t.mock.method(goal,'session',(d,o,s)=>session(d,o,s,f.overrides));
 const log=t.mock.method(console,'log',()=>{});
 await main(['play','checkpoint','--goal',f.options.out,'--file',checkpoint,'--test-environment','yes']);
 const done=JSON.parse(log.mock.calls.at(-1).arguments[0]);assert.equal(done.status,'completed');assert.equal(done.pending,false);
 assert.equal(done.checkpoints[0].attemptId,witness.attemptId);assert.equal(done.checkpoints[0].passed,true);
 assert.ok(done.checkpoints[0].source.includes(witness.evidence.recipeSha256));
 assert.equal(saves,1);assert.equal(loads+deletes,0);
 const second=path.join(f.base,'second-goal');
 const fresh=await goal.start({...f.options,out:second},f.request,f.overrides);
 assert.equal(fresh.actions,0);assert.equal(fresh.proof.satisfied,true);
 await assert.rejects(session(second,'checkpoint',{testEnvironment:true,file:checkpoint},f.overrides),{code:'CHECKPOINT_WITNESS_UNAVAILABLE'});
 assert.equal(goal.status(second).revision,fresh.revision);
});

test('GER text status uses the original Store and cannot turn a zero-action state into an operation',async t=>{
 const f=projectFixture(t);delete f.overrides.readOutcome;f.request.goal.predicate.conditions[0].value=5;
 const initial=await goal.start(f.options,f.request,f.overrides);
 assert.equal(initial.status,'completed');assert.equal(initial.actions,0);
 const run=(op,...args)=>require('node:child_process').spawnSync(process.execPath,[path.resolve(__dirname,'../scripts/dol-dev.cjs'),
   'play',op,'--goal',f.options.out,...args],{encoding:'utf8',windowsHide:true});
 const text=run('status','--format','text');
 assert.equal(text.status,0,text.stderr);assert.match(text.stdout,/零动作/);
 assert.doesNotMatch(text.stdout,/com\.example|project\.cjs|[\\/]|prepare-money/);
 const json=run('status');assert.equal(json.status,0);assert.equal(JSON.parse(json.stdout).actions,0);
 assert.equal(run('cancel','--test-environment','yes','--format','text').status,1);
 assert.equal(goal.status(f.options.out).revision,initial.revision);
});

test('operation checkpoint rejects an acknowledged but unproven effect without observing or dispatching again',async t=>{
 const f=projectFixture(t);delete f.overrides.readOutcome;
 f.request.mode='development';f.request.requiredCheckpoints=['prepared'];
 fs.writeFileSync(f.recipe,f.source.replace('occurred:after.money===inputs.amount','occurred:false'));
 const initial=await goal.start(f.options,f.request,f.overrides),file=await projectProposal(f,initial);
 await goal.session(f.options.out,'propose',{testEnvironment:true,file},f.overrides);
 const after=await goal.session(f.options.out,'dispatch',{testEnvironment:true},f.overrides);
 assert.equal(after.proof.satisfied,true);assert.equal(after.pending,true);
 fs.writeFileSync(file,JSON.stringify({name:'prepared',predicate:'operation-occurred',intent:'experiment',
  operation:'prepare-money',attemptId:after.pendingEffects.items[0].effectId,
  recipeSha256:require('node:crypto').createHash('sha256').update(fs.readFileSync(f.recipe)).digest('hex')}));
 await assert.rejects(goal.session(f.options.out,'checkpoint',{testEnvironment:true,file},f.overrides),{code:'CHECKPOINT_WITNESS_UNAVAILABLE'});
 const current=goal.view(goal.status(f.options.out));assert.equal(current.pending,true);
 assert.equal(current.revision,after.revision);assert.equal(current.checkpoints.length,0);assert.equal(f.globals.window.__projectRuns,1);
 const text=require('node:child_process').execFileSync(process.execPath,[path.resolve(__dirname,'../scripts/dol-dev.cjs'),
   'play','status','--goal',f.options.out,'--format','text'],{encoding:'utf8',windowsHide:true});
 assert.match(text,/本会话 1 项/);assert.match(text,/不要重放/);assert(!text.includes(after.pendingEffects.items[0].effectId));
});

test('a persisted ready legacy slot proposal is refused before production dispatch creates an Effect',async t=>{
 const f=fixture(t,{project:true,purchaseInventory:[]});delete f.overrides.readOutcome;
 f.request.goal={kind:'purchase-one',slot:'head',variable:'hairpin',colour:'black',accessoryColour:'black',baselineMoney:5,baselineCount:0,unitCost:1,maxSpend:1};
 const initial=await goal.start(f.options,f.request,f.overrides),r=goal.open(f.options.store);
 try{const old=r.status(initial.goalId),a={ref:'legacy-slot',kind:'menu',cost:0,risk:'normal',selected:{type:'sw-wardrobe',operation:'select-slot',slot:'head'},capability:{provider:'clothing',name:'wardrobe'}};
  const d=r.observe(old.id,{...old.scene,revision:old.epoch+1,choices:[a]}).decision;
  r.propose(old.id,{...Object.fromEntries(['protocol','requestId','sessionId','bindingGeneration','epoch','revision','planRevision','memoryRevision'].map(k=>[k,d[k]])),actionRef:a.ref,reason:'Persisted old preparation proposal',plan:[],beliefs:[]});
 }finally{r.close()}
 await assert.rejects(goal.session(f.options.out,'dispatch',{testEnvironment:true},f.overrides),{code:'MAPPING_UNAVAILABLE'});
 const after=goal.open(f.options.store);try{assert.equal(after.db.prepare('SELECT COUNT(*) AS n FROM effects').get().n,0);assert.equal(after.status(initial.goalId).actions,0)}finally{after.close()}
});

test('schema-2 Android Sessions also reject native root/marker replacement without resetting data or upgrading the Store',async t=>{
 for(const mode of ['same','root','marker','legacy']){
  const f=fixture(t);delete f.overrides.readOutcome;const adb=f.overrides.adb;let inode='1:42',marker='ABSENT';
  f.overrides.adb=async(...args)=>{const c=args.join(' ');if(c.includes('run-as')){if(c.endsWith(' pwd'))return '/data/user/0/com.example.game';if(c.endsWith(' id -u'))return '10042';if(c.endsWith('stat -c %d:%i .'))return inode;if(c.includes('files/.paisley-data-generation'))return marker}return adb(...args)};
  const initial=await goal.start(f.options,f.request,f.overrides);f.state.passage='Wardrobe';
  if(mode==='root')inode='1:43';if(mode==='marker')marker='b'.repeat(64);
  if(mode==='legacy'){const r=goal.open(f.options.store);try{const s=r.load(initial.goalId);delete s.nativeIdentity;r.save(s)}finally{r.close()}}
  if(mode==='same'){assert.equal((await goal.session(f.options.out,'resume',{testEnvironment:true},f.overrides)).status,'completed')}
  else{await assert.rejects(goal.session(f.options.out,'resume',{testEnvironment:true},f.overrides),/identity unavailable|generation changed/);assert.notEqual(goal.status(f.options.out).machine.value,'completed')}
  const r=goal.open(f.options.store);try{assert.equal(r.db.prepare('PRAGMA user_version').get().user_version,2);assert.equal(r.db.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE name='resources'").get().n,0)}finally{r.close()}
 }
});

test('checkpoint checks native identity again after the fresh observation and before committing completion',async t=>{
 const f=projectFixture(t);delete f.overrides.readOutcome;f.request.mode='development';f.request.requiredCheckpoints=['state'];
 const adb=f.overrides.adb;let inode='1:42',markers=0,tamper=false;
 f.overrides.adb=async(...args)=>{const c=args.join(' ');if(c.endsWith('stat -c %d:%i .'))return inode;
  if(c.includes('files/.paisley-data-generation')){markers++;if(tamper&&markers===5)inode='1:43';return 'ABSENT'}return adb(...args)};
 await goal.start(f.options,f.request,f.overrides);assert.equal(markers,3);f.state.variables.money=10;tamper=true;
 const file=path.join(f.base,'checkpoint.json');fs.writeFileSync(file,JSON.stringify({name:'state',predicate:'goal-satisfied'}));
 await assert.rejects(goal.session(f.options.out,'checkpoint',{testEnvironment:true,file},f.overrides),/generation changed/);
 const s=goal.status(f.options.out);assert.notEqual(s.machine.value,'completed');assert.equal(s.checkpoints.length,0);assert.equal(s.actions,0);assert.equal(markers,6);
});
test('project experiment is reachable through existing CLI request/propose/dispatch with separate original predicate and settled receipt',async t=>{
 const f=projectFixture(t),{main}=require('../scripts/dol-dev.cjs'),start=goal.start,session=goal.session;
 t.mock.method(goal,'start',(o,r)=>start(o,r,f.overrides));t.mock.method(goal,'session',(d,o,s)=>session(d,o,s,f.overrides));
 const file=path.join(f.base,'request.json');fs.writeFileSync(file,JSON.stringify(f.request));
 await main(['play','start','--file',file,'--target','android:'+f.options.serial+'/'+f.options.package,'--out',f.options.out,'--store',f.options.store,'--test-environment','yes']);
 let current=goal.view(goal.status(f.options.out));assert.equal(current.proof.satisfied,false);assert.equal(current.pending,false);
 const proposal=await projectProposal(f,current);
 await main(['play','propose','--goal',f.options.out,'--file',proposal,'--test-environment','yes']);
 await main(['play','dispatch','--goal',f.options.out,'--test-environment','yes']);
 current=goal.status(f.options.out);assert.equal(current.machine.value,'completed');assert.equal(current.actions,1);assert.equal(current.spent,0);assert.equal(current.openEffects.length,0);
 assert.equal(f.state.variables.money,10);assert.equal(f.globals.window.__projectRuns,1);assert.equal(f.stats().clicks,0);
 const {Runtime}=require('../scripts/lib/game-runtime.cjs'),r=new Runtime(f.options.store,{provider:goal.provider});try{
  const e=r.outcomeContext(current).effects[0];assert.equal(e.result.evidence.kind,'project-experiment');assert.equal(e.result.evidence.before.money,5);assert.equal(e.result.evidence.after.money,10);
 }finally{r.close()}
});
test('project script acknowledgement without independently confirmed side effect remains pending even when Goal predicate is satisfied',async t=>{
 const f=projectFixture(t);fs.writeFileSync(f.recipe,f.source.replace('occurred:after.money===inputs.amount','occurred:false'));
 const current=await goal.start(f.options,f.request,f.overrides),file=await projectProposal(f,current);
 await goal.session(f.options.out,'propose',{testEnvironment:true,file},f.overrides);
 const result=await goal.session(f.options.out,'dispatch',{testEnvironment:true},f.overrides);
 assert.equal(result.pending,true);assert.equal(result.proof.satisfied,true);assert.notEqual(result.status,'completed');assert.equal(f.globals.window.__projectRuns,1);
 // Changing current Recipe code cannot retroactively close the old started attempt.
 fs.writeFileSync(f.recipe,f.source);
 const resumed=await goal.session(f.options.out,'resume',{testEnvironment:true},f.overrides);
 assert.equal(resumed.pending,true);assert.equal(resumed.actions,1);assert.equal(f.globals.window.__projectRuns,1);
});
test('project effect completion is separate from Goal completion and virtual spend uses observed cost with explicit zero respected',async t=>{
 for(const limit of [undefined,0,1]){
  const f=projectFixture(t);f.request.goal.inputs.amount=4;f.request.goal.predicate.conditions[0].value=0;
  fs.writeFileSync(f.recipe,f.source.replace('quote:()=>0','quote:before=>before.money-4').replace('spent:0','spent:before.money-after.money'));
  if(limit!==undefined)f.request.budget.maxSpend=limit;
  const current=await goal.start(f.options,f.request,f.overrides);
  assert.ok(current.decision.scene.choices.every(a=>a.kind==='experiment'),'native actions outside this scope are not offered');
  if(limit===0){assert.equal(current.decision.scene.choices.length,0);assert.equal(f.globals.window.__projectRuns,undefined);continue}
  const file=await projectProposal(f,current);await goal.session(f.options.out,'propose',{testEnvironment:true,file},f.overrides);
  const after=await goal.session(f.options.out,'dispatch',{testEnvironment:true},f.overrides);
  assert.equal(after.pending,false);assert.equal(after.status,'active');assert.equal(after.proof.satisfied,false);assert.equal(after.budget.spent,1);assert.equal(f.state.variables.money,4);
 }
});
test('project scope target, signer and source changes refuse before script dispatch without hidden retry',async t=>{
 const wrong=projectFixture(t);wrong.request.goal.scope.serial='other-device';
 await assert.rejects(goal.start(wrong.options,wrong.request,wrong.overrides),{code:'PROJECT_SCOPE_TARGET_CHANGED'});assert.equal(fs.existsSync(wrong.options.out),false);
 const signer=projectFixture(t,{signingHash:'bad'});await assert.rejects(goal.start(signer.options,signer.request,signer.overrides),{code:'PROJECT_SCOPE_SIGNER_CHANGED'});
 const f=projectFixture(t),current=await goal.start(f.options,f.request,f.overrides),file=await projectProposal(f,current);
 await goal.session(f.options.out,'propose',{testEnvironment:true,file},f.overrides);fs.appendFileSync(f.recipe,'\n// authorized source iteration\n');
 await assert.rejects(goal.session(f.options.out,'dispatch',{testEnvironment:true},f.overrides),/Recipe changed/);
 assert.equal(goal.status(f.options.out).actions,0);assert.equal(f.globals.window.__projectRuns,undefined);
 const next=await goal.session(f.options.out,'request',{testEnvironment:true},f.overrides);assert.ok(next.decision.scene.choices.some(a=>a.capability.provider==='project-experiment'));
});
test('project Recipe must resolve inside the authorized workspace and expose all independent evidence functions',t=>{
 const f=projectFixture(t);f.request.goal.scope.workspace=path.join(f.base,'missing');assert.throws(()=>goal.validate(f.request));
 f.request.goal.scope.workspace=f.base;fs.writeFileSync(f.recipe,'module.exports={schemaVersion:1,operations:[{id:"execute-only",label:"No evidence",intent:"experiment",execute:()=>true}]}');
 assert.throws(()=>goal.validate(f.request),/independent/);
});
test('old project terminal survives host interruption and missing current Recipe without using new code to reinterpret it',async t=>{
 const f=projectFixture(t),{Runtime}=require('../scripts/lib/game-runtime.cjs'),observe=Runtime.prototype.observe;
 let interrupted=false;
 t.mock.method(Runtime.prototype,'observe',function(id,scene,resolutions,...rest){
  if(!interrupted&&resolutions?.some(r=>r.evidence?.kind==='project-experiment')){interrupted=true;throw Error('Controlled host interruption before durable settlement')}
  return observe.call(this,id,scene,resolutions,...rest);
 });
 const current=await goal.start(f.options,f.request,f.overrides),file=await projectProposal(f,current);
 await goal.session(f.options.out,'propose',{testEnvironment:true,file},f.overrides);
 await assert.rejects(goal.session(f.options.out,'dispatch',{testEnvironment:true},f.overrides),/Controlled host interruption/);
 assert.equal(goal.status(f.options.out).openEffects.length,1);assert.equal(f.globals.window.__projectRuns,1);
 fs.unlinkSync(f.recipe);
 const resumed=await goal.session(f.options.out,'resume',{testEnvironment:true},f.overrides);
 assert.equal(resumed.status,'completed');assert.equal(resumed.pending,false);assert.equal(resumed.actions,1);assert.equal(f.globals.window.__projectRuns,1);
 const observations=fs.readdirSync(f.options.out).filter(f=>f.startsWith('observation-')).map(dir=>JSON.parse(fs.readFileSync(path.join(f.options.out,dir,'semantic.json'))));
 assert.ok(observations.some(o=>o.capabilities.project.status==='failed'&&o.capabilities.project.reason==='recipe-file-unavailable'));
});
test('Goal entry normalizes omitted spend to explicit null while zero survives request, view and resume',async t=>{
 for(const limit of [undefined,null,0,100]){
  const f=fixture(t);if(limit!==undefined)f.request.budget.maxSpend=limit;
  const first=await goal.start(f.options,f.request,f.overrides);assert.equal(first.budget.maxSpend,limit===undefined?null:limit);assert.equal(first.budget.actualSpendExceeded,false);
  const resumed=await goal.session(f.options.out,'resume',{testEnvironment:true},f.overrides);assert.equal(resumed.budget.maxSpend,first.budget.maxSpend);assert.equal(resumed.decision.budget.maxSpend,first.budget.maxSpend);assert.equal(resumed.budget.deadline,first.budget.deadline);assert.equal(f.stats().clicks,0);
 }
});

test('coordinator rejects a decision replaced by another SQLite connection between status and prepare',async t=>{
  const f=fixture(t),{Runtime}=require('../scripts/lib/game-runtime.cjs');
  await goal.start(f.options,f.request,f.overrides);
  const propose=(r,id,ref)=>{const d=r.status(id).decision;return r.propose(id,{...Object.fromEntries(['protocol','requestId','sessionId','bindingGeneration','epoch','revision','planRevision','memoryRevision'].map(k=>[k,d[k]])),actionRef:ref,reason:'reviewed decision',plan:[],beliefs:[]})};
  const r2=new Runtime(f.options.store,{provider:goal.provider,leaseMs:120000});
  // Close the second connection before the fixture's directory cleanup hook.
  try{
    const s=goal.status(f.options.out);propose(r2,s.id,s.scene.choices[0].ref);
    const original=Runtime.prototype.prepare;let interposed=false;
    t.mock.method(Runtime.prototype,'prepare',function(id,...args){
      if(!interposed){interposed=true;r2.resume(id);const changed=structuredClone(s.scene);changed.revision++;changed.choices[0].ref='replacement-B';changed.choices[0].selected.selector='#other';r2.observe(id,changed);propose(r2,id,'replacement-B')}
      return original.call(this,id,...args);
    });
    let failure;try{await goal.session(f.options.out,'dispatch',{testEnvironment:true},f.overrides)}catch(e){failure=e}
    const after=r2.status(s.id);t.diagnostic(JSON.stringify({clicks:f.stats().clicks,ledgerActions:after.openEffects.map(e=>e.action.selected.selector),actions:after.actions}));
    assert.match(failure?.message||'',/Stale dispatch identity/);
    assert.equal(interposed,true);assert.equal(f.stats().clicks,0);assert.equal(after.actions,0);assert.equal(after.openEffects.length,0);assert.equal(after.proposal.action.selected.selector,'#other');
  }finally{r2.close()}
});


test('target pending summary identifies another Session without clearing its effect or exposing bindings',async t=>{
  const f=fixture(t);await goal.start(f.options,f.request,f.overrides);await goal.advance(f.options.out,step(f),f.overrides);
  const original=goal.status(f.options.out),effect=structuredClone(original.openEffects[0]);
  await goal.session(f.options.out,'cancel',{testEnvironment:true},f.overrides);
  const nextDir=path.join(f.base,'next-goal'),next=await goal.start({...f.options,out:nextDir},f.request,f.overrides);
  assert.equal(next.actions,0);assert.equal(next.pending,true);assert.equal(next.decision,null);
  assert.deepEqual(next.pendingEffects,{scope:'target',count:1,truncated:false,items:[{effectId:effect.id,sessionId:original.id,owner:'other-session',status:effect.status,actionKind:'navigation',provider:'native-dol'}]});
  const before=goal.status(nextDir),view=goal.view(before);assert.deepEqual(goal.status(nextDir),before);
  assert.deepEqual(before.openEffects[0],effect);assert.equal(f.stats().clicks,1);assert.equal(view.budget.spent,0);
  for(const key of ['selector','executionBinding','targetKey','label','trace','ack'])assert.equal(Object.hasOwn(view.pendingEffects.items[0],key),false);
  const hostile=structuredClone(before);hostile.openEffects=Array.from({length:33},()=>({id:'PRIVATE_PATH',sessionId:'PRIVATE_OWNER',status:'PRIVATE_STATUS',action:{kind:'PRIVATE_KIND',capability:{provider:'PRIVATE_PROVIDER'},label:'PRIVATE_LABEL'}}));
  const projected=goal.view(hostile);assert.equal(projected.pending,true);assert.equal(projected.pendingEffects.count,33);assert.equal(projected.pendingEffects.items.length,32);assert.equal(projected.pendingEffects.truncated,true);assert.equal(JSON.stringify(projected.pendingEffects).includes('PRIVATE'),false);
});

test('original task description survives the CLI adapter, stored request and rebind with unchanged predicate and budget',async t=>{
  const f=fixture(t);f.request.description='通过原生游戏入口前往目标地点，普通偏航自行处理，保持原预算。';
  const first=await goal.start(f.options,f.request,f.overrides);
  assert.equal(first.decision.goal.description,f.request.description);
  assert.equal(first.decision.goal.passage,f.request.goal.passage);
  const next=await goal.session(f.options.out,'resume',{testEnvironment:true},f.overrides);
  assert.equal(next.decision.goal.description,f.request.description);
  assert.equal(next.decision.goal.passage,f.request.goal.passage);
  assert.equal(next.budget.deadline,first.budget.deadline);assert.equal(next.budget.maxSpend,first.budget.maxSpend);
  assert.equal(next.actions,0);assert.equal(f.stats().clicks,0);
});

test('a current native control without a declared Outcome path pauses before reservation or click',async t=>{
  const f=fixture(t);delete f.overrides.readOutcome;
  const current=await goal.start(f.options,f.request,f.overrides),d=current.decision;
  const p={...Object.fromEntries(['protocol','requestId','sessionId','bindingGeneration','epoch','revision','planRevision','memoryRevision'].map(k=>[k,d[k]])),actionRef:d.scene.choices[0].ref,reason:'Choose current native control',plan:[],beliefs:[]};
  const file=path.join(f.base,'proposal.json');fs.writeFileSync(file,JSON.stringify(p));
  await goal.session(f.options.out,'propose',{testEnvironment:true,file},f.overrides);
  const before=goal.status(f.options.out),reads=f.stats().evaluations;
  const result=await goal.session(f.options.out,'dispatch',{testEnvironment:true},f.overrides),after=goal.status(f.options.out);
  assert.equal(result.reason,'reviewed-action-outcome-unavailable');assert.equal(result.phase,'paused');assert.equal(result.pending,false);
  assert.equal(after.actions,before.actions);assert.equal(after.observations,before.observations);assert.equal(after.reserved,before.reserved);assert.equal(after.deadline,before.deadline);
  assert.equal(after.proposal,null);assert.equal(f.stats().clicks,0);assert.equal(f.stats().evaluations,reads);
});

test('cleanup API charges failed reads before I/O across new hosts and never dispatches or renews the deadline',async t=>{
  let now=Date.now();const f=fixture(t);f.overrides.runtime={clock:()=>now};await goal.start(f.options,f.request,f.overrides);
  await goal.advance(f.options.out,step(f),f.overrides);const before=goal.status(f.options.out);assert.equal(before.openEffects.length,1);now=before.deadline+1;
  let reads=0;t.mock.method(require('../scripts/lib/game-dol-provider.cjs'),'observe',async()=>{reads++;assert.equal(goal.status(f.options.out).reconciliationReads,reads);throw Error('Reader unavailable')});
  for(let i=0;i<8;i++){const state=await goal.session(f.options.out,'reconcile',{testEnvironment:true},f.overrides);assert.equal(state.status,'exhausted');assert.equal(state.pending,true);assert.equal(state.reconciliation.reads,i+1)}
  await assert.rejects(goal.session(f.options.out,'reconcile',{testEnvironment:true},f.overrides),/budget exhausted/);
  const after=goal.status(f.options.out);assert.equal(reads,8);assert.equal(after.deadline,before.deadline);assert.equal(after.observations,before.observations);assert.equal(after.actions,before.actions);assert.equal(f.stats().clicks,1);assert.equal(after.reconciliationError,'reviewed-reconciliation-read-or-result-failed');
});

test('cleanup API accepts only reviewed terminal receipts and leaves an expired satisfied Goal stopped',async t=>{
  let now=Date.now();const f=fixture(t);f.overrides.runtime={clock:()=>now};await goal.start(f.options,f.request,f.overrides);await goal.advance(f.options.out,step(f),f.overrides);
  const before=goal.status(f.options.out);assert.equal(before.goalSatisfied,true);assert.equal(before.openEffects.length,1);now=before.deadline+1;
  t.mock.method(require('../scripts/lib/game-receipts.cjs'),'recover',async()=>[]);
  t.mock.method(require('../scripts/lib/game-dol-provider.cjs'),'observe',async(options,overrides)=>{assert.equal(overrides.probeGoal,undefined);assert.equal(options.timeoutMs,30000);return {status:'observed',gameplay:{domAgrees:true},effectReceipts:await overrides.probeOutcome({})}});
  f.overrides.reconcileOutcome=async(client,effects)=>effects.map(e=>({attemptId:e.id,outcome:'occurred',remoteClosed:true,spent:0,source:'reviewed fixture synchronous terminal result'}));
  const result=await goal.session(f.options.out,'reconcile',{testEnvironment:true},f.overrides);assert.equal(result.status,'exhausted');assert.equal(result.pending,false);assert.equal(result.phase,'halted');assert.equal(f.stats().clicks,1);
  assert.equal(goal.status(f.options.out).deadline,before.deadline);assert.equal(goal.status(f.options.out).actions,before.actions);
});

test('cleanup reader shares the bounded transport and rejects a late terminal result',async t=>{
  let now=Date.now();const f=fixture(t);f.overrides.runtime={clock:()=>now};await goal.start(f.options,f.request,f.overrides);await goal.advance(f.options.out,step(f),f.overrides);
  now=goal.status(f.options.out).deadline+1;let wall=Date.now(),closed=false;
  t.mock.method(Date,'now',()=>wall);t.mock.method(require('../scripts/lib/game-receipts.cjs'),'recover',async()=>[]);
  const client={};t.mock.method(require('../scripts/lib/game-dol-provider.cjs'),'observe',async(options,overrides)=>{try{return{status:'observed',gameplay:{domAgrees:true},effectReceipts:await overrides.probeOutcome(client)}}finally{closed=true}});
  f.overrides.reconcileOutcome=async(actual,effects)=>{assert.equal(actual,client);wall+=30001;return effects.map(e=>({attemptId:e.id,outcome:'occurred',remoteClosed:true,spent:0,source:'late result'}))};
  const result=await goal.session(f.options.out,'reconcile',{testEnvironment:true},f.overrides);assert.equal(result.pending,true);assert.equal(result.reconciliation.reads,1);assert.equal(closed,true);assert.equal(f.stats().clicks,1);
});

test('a non-returning cleanup hook times out, releases its transport and retains the pending effect',async t=>{
  let now=Date.now();const f=fixture(t);f.overrides.runtime={clock:()=>now};await goal.start(f.options,f.request,f.overrides);await goal.advance(f.options.out,step(f),f.overrides);
  assert.equal(goal.status(f.options.out).openEffects.length,1,'a pending effect is required before waiting for reconciliation');
  now=goal.status(f.options.out).deadline+1;t.mock.timers.enable({apis:['setTimeout','Date'],now:Date.now()});
  let entered,closed=false;const started=new Promise(resolve=>{entered=resolve});
  t.mock.method(require('../scripts/lib/game-receipts.cjs'),'recover',async()=>[]);
  t.mock.method(require('../scripts/lib/game-dol-provider.cjs'),'observe',async(options,overrides)=>{try{return{status:'observed',gameplay:{domAgrees:true},effectReceipts:await overrides.probeOutcome({})}}finally{closed=true}});
  f.overrides.reconcileOutcome=()=>{entered();return new Promise(()=>{})};
  const pending=goal.session(f.options.out,'reconcile',{testEnvironment:true},f.overrides);await started;t.mock.timers.tick(30001);
  const result=await pending;assert.equal(result.pending,true);assert.equal(result.phase,'halted');assert.equal(result.reconciliation.reads,1);assert.equal(closed,true);assert.equal(f.stats().clicks,1);
});

// This fixture has only immediate synchronous effects; the receipt provider is local reviewed test code.
function terminal(f){f.overrides.readOutcome=async effects=>effects.filter(e=>e.ack?.dispatch==='acknowledged').map(e=>({attemptId:e.id,outcome:'occurred',remoteClosed:true,spent:0,source:'reviewed fixture synchronous handler and original receiver state'}));return f}

test('shared Runtime spans normal events and completes from original state with terminal proof',async t=>{
  const f=terminal(fixture(t,{routes:['Rent Event','Bedroom','Wardrobe']}));assert.equal((await goal.start(f.options,f.request,f.overrides)).status,'active');
  for(const intent of ['navigation','dialogue','navigation']){const r=await goal.advance(f.options.out,{...step(f),intent},f.overrides);assert.equal(r.status,f.state.passage==='Wardrobe'?'completed':'active');assert.equal(r.pending,false)}
  const s=goal.status(f.options.out);assert.equal(s.actions,3);assert.equal(s.machine.value,'completed');assert.equal(s.scene.goalProof.satisfied,true);assert.equal(f.stats().forward,false);
  await goal.advance(f.options.out,step(f),f.overrides);assert.equal(f.stats().clicks,3);
});

test('ack and Goal true never clear unknown outcome; model reconciliation is rejected',async t=>{
  for(const disconnect of [false,true]){
    const f=fixture(t,{disconnect});await goal.start(f.options,f.request,f.overrides);
    const r=await goal.advance(f.options.out,step(f),f.overrides);assert.equal(r.proof.satisfied,true);assert.equal(r.pending,true);assert.equal(r.phase,'reconciling');assert.equal(f.stats().clicks,1);
    const again=await goal.advance(f.options.out,step(f),f.overrides);assert.equal(again.proof.satisfied,true);assert.equal(again.pending,true);assert.equal(f.stats().clicks,1);
    await assert.rejects(goal.advance(f.options.out,{...step(f),reconcile:'occurred',evidence:f.file},f.overrides),/Model interpretation/);
  }
});

test('preflight failure closes unclaimed reservation, preserves budgets and allows replanning',async t=>{
  const f=fixture(t);await goal.start(f.options,f.request,f.overrides);
  fs.writeFileSync(f.file,JSON.stringify({type:'sw-wardrobe',operation:'equip',slot:'head',variable:'hairpin',colour:'black'}));
  const r=await goal.advance(f.options.out,{testEnvironment:true,file:f.file,intent:'equip'},f.overrides);
  assert.equal(r.status,'active');assert.equal(r.pending,false);assert.equal(r.actions,1);assert.equal(f.stats().clicks,0);assert.equal(goal.status(f.options.out).reserved,0);
});

test('original equip predicate reads requested slot; failed development checkpoint survives resume and true Goal',async t=>{
  const f=terminal(fixture(t,{equip:true}));f.request.goal={kind:'equip',slot:'head',variable:'test_cap',colour:'black'};
  assert.equal((await goal.start(f.options,f.request,f.overrides)).proof.satisfied,false);
  const done=await goal.advance(f.options.out,{...step(f),intent:'equip'},f.overrides);assert.equal(done.status,'completed');assert.equal(done.proof.source,'original SugarCube worn slot fields');
  const g=fixture(t);g.request.mode='development';await goal.start(g.options,g.request,g.overrides);
  const {Runtime}=require('../scripts/lib/game-runtime.cjs'),s=goal.status(g.options.out),r=new Runtime(g.options.store,{provider:goal.provider});
  try{r.checkpoint(s.id,{name:'starting-contract',passed:false,source:'required original DOM assertion failed'});r.resume(s.id);const after=r.status(s.id);assert.equal(after.stopReason,'checkpoint-failed');assert.equal(after.checkpoints[0].passed,false)}finally{r.close()}
  g.state.passage='Wardrobe';assert.equal((await goal.advance(g.options.out,{testEnvironment:true},g.overrides)).status,'failed');assert.equal(g.stats().clicks,0);
});

test('hard save boundary and strict selection inputs remain active under shared dispatch',async t=>{
  const f=fixture(t,{save:true});await goal.start(f.options,f.request,f.overrides);
  const r=await goal.advance(f.options.out,step(f),f.overrides);assert.equal(r.status,'paused');assert.equal(r.pending,false);assert.equal(r.reason,'save-write-or-destruction');assert.equal(f.stats().clicks,0);
  await assert.rejects(goal.advance(f.options.out,{...step(f),intent:'overwrite-save'},f.overrides));await assert.rejects(goal.advance(f.options.out,{testEnvironment:false},f.overrides));
  assert.throws(()=>goal.validate({...f.request,goal:{kind:'delete-save'}}));
});

test('target user drift pauses without a click; observation/action limits use persisted parent budgets',async t=>{
  const f=fixture(t,{userDrift:true});await goal.start(f.options,f.request,f.overrides);
  assert.equal((await goal.advance(f.options.out,step(f),f.overrides)).status,'paused');assert.equal(f.stats().clicks,0);
  const g=terminal(fixture(t,{routes:['Normal Event']}));g.request.budget.maxActions=1;await goal.start(g.options,g.request,g.overrides);const after=await goal.advance(g.options.out,step(g),g.overrides);assert.equal(after.status,'exhausted');assert.equal(after.actions,1);assert.equal(g.stats().clicks,1);
  assert.equal((await goal.advance(g.options.out,step(g),g.overrides)).actions,1);assert.equal(g.stats().clicks,1);
});

test('legacy Foundation journals are read-only and cannot clear shared ledger or run old engine',async t=>{
  const f=fixture(t);fs.mkdirSync(f.options.out);const started=Date.now();
  fs.writeFileSync(path.join(f.options.out,'goal.json'),JSON.stringify({experimental:true,id:'11111111-1111-1111-1111-111111111111',request:f.request,target:{serial:'test-device',package:'com.example.game',userId:'0'},status:'needs-result-interpretation',startedAt:new Date(started).toISOString(),deadline:started+60000,actions:1,observations:2,events:[],pending:{id:'old'}}));
  assert.equal(goal.view(goal.status(f.options.out)).status,'foundation-history');await assert.rejects(goal.advance(f.options.out,step(f),f.overrides),/read-only/);assert.equal(f.stats().clicks,0);
});


test('failed original observations consume persisted budget before reads; resume does not create free retries',async t=>{
  const f=fixture(t);f.request.budget.maxObservations=1;let reads=0;
  t.mock.method(require('../scripts/lib/game-dol-provider.cjs'),'observe',async()=>{reads++;return{status:'failed'}});
  assert.equal((await goal.start(f.options,f.request,f.overrides)).status,'exhausted');
  const s=goal.status(f.options.out);assert.equal(s.observations,1);assert.equal(s.stopReason,'observation-budget-exhausted');
  await goal.advance(f.options.out,{testEnvironment:true,resume:true},f.overrides);await goal.advance(f.options.out,{testEnvironment:true},f.overrides);
  assert.equal(reads,1);assert.equal(goal.status(f.options.out).observations,1);assert.equal(goal.status(f.options.out).deadline,s.deadline);
});

test('a stale unclaimed preflight copy cannot settle a later claimed request',async t=>{
  const base=fs.mkdtempSync(path.join(os.tmpdir(),'dol-preflight-cas-'));t.after(()=>fs.rmSync(base,{recursive:true,force:true}));
  const {Runtime}=require('../experiments/gold-runtime/runtime.cjs'),{Receiver}=require('../experiments/gold-runtime/fixture.cjs');
  const r=new Runtime(path.join(base,'sessions.sqlite')),receiver=new Receiver(path.join(base,'receiver.sqlite'),{location:'Shop'});
  try{
    const s=r.start({serial:'fixture-device',package:'com.example.fixture',userId:'0'},{mode:'gameplay',goal:{description:'Return Home',location:'Home'},budget:{timeoutMs:60000,maxActions:8,maxObservations:32,maxReplans:16,maxSpend:100}});
    const d=r.observe(s.id,receiver.observe()).decision;r.propose(s.id,{...Object.fromEntries(['protocol','requestId','sessionId','bindingGeneration','epoch','revision','planRevision','memoryRevision'].map(k=>[k,d[k]])),actionRef:'buy-cap',reason:'reviewed current candidate',plan:[],beliefs:[]});const e=r.prepare(s.id);
    await r.dispatch(e.id,async()=>({dispatch:'not-dispatched'}),{deferred:true});const oldClosing=goal.rejectionReceipts([r.effect(e.id)]);
    await r.dispatch(e.id,async(attempt,claim)=>{claim();return receiver.dispatch(attempt,{delay:true})},{deferred:true});
    const after=r.observe(s.id,receiver.observe(),oldClosing);assert.equal(after.openEffects.length,1);assert.equal(after.reserved,40);assert.equal(receiver.row(e.id).status,'inflight');assert.equal(receiver.calls(),1);
  }finally{receiver.close();r.close()}
});

test('migrated purchase predicate uses exact original variant/count and actual spend, not UI inventory',t=>{
  const f=fixture(t,{purchaseInventory:[{variable:'hairpin',colour:'black',accessory_colour:'black'}]});f.state.variables.money=950;
  const request={kind:'purchase-one',slot:'head',variable:'hairpin',colour:'black',accessoryColour:'black',baselineMoney:1000,baselineCount:0,unitCost:500,maxSpend:500};
  // Run the unchanged original reader in its real target global scope.
  const expression=`(${goal.goalReader.toString()})(${JSON.stringify(request)})`;
  const source={window:{SugarCube:{State:f.state}},document:{querySelectorAll:()=>[{getAttribute:()=>f.state.passage}]}};
  let proof=vm.runInNewContext(expression,source);assert.equal(proof.satisfied,true);assert.equal(proof.spent,50);assert.equal(proof.priceMatches,false);
  f.state.variables.money=499;proof=vm.runInNewContext(expression,source);assert.equal(proof.satisfied,false);
  f.state.variables.money=1000;proof=vm.runInNewContext(expression,source);assert.equal(proof.satisfied,false);
});


test('Generic DOM CLI remains usable with SQLite and XState unavailable',t=>{
  const base=fs.mkdtempSync(path.join(os.tmpdir(),'dol-generic-independent-'));t.after(()=>fs.rmSync(base,{recursive:true,force:true}));
  const denied=path.join(base,'deny-gameplay.cjs');fs.writeFileSync(denied,`const m=require('node:module'),original=m._load;m._load=function(id,...args){if(id==='xstate'||id==='node:sqlite')throw Object.assign(Error('Gameplay dependency unavailable'),{code:'MODULE_NOT_FOUND'});return original.call(this,id,...args)};`);
  const before=path.join(base,'before.json'),after=path.join(base,'after.json'),out=path.join(base,'diff.json');
  fs.writeFileSync(before,JSON.stringify({schemaVersion:1,source:'DOM',nodes:[{address:'0',id:'old'}]}));fs.writeFileSync(after,JSON.stringify({schemaVersion:1,source:'DOM',nodes:[{address:'0',id:'new'}]}));
  const run=require('node:child_process').spawnSync(process.execPath,['-r',denied,path.resolve(__dirname,'../scripts/dol-dev.cjs'),'diff',before,after,'--out',out],{encoding:'utf8'});
  assert.equal(run.status,0,run.stderr);assert.deepEqual(JSON.parse(fs.readFileSync(path.join(out,'diff.json'),'utf8')).data.changes[0].fields,['id']);
});


test('host Session protocol resolves control references, handles a normal detour and rejects old decisions without manual selectors',async t=>{
  const f=terminal(fixture(t,{routes:['Rent Event','Wardrobe']}));let current=await goal.start(f.options,f.request,f.overrides);
  assert.equal(current.decision.scene.choices.length,1);assert.equal(current.decision.scene.choices[0].selected,undefined);assert.equal(current.decision.scene.facts.choices[0].selector,undefined);
  const proposed=[];
  for(let step=0;step<2;step++){
    const d=current.decision,choice=d.scene.choices[0],p={...Object.fromEntries(['protocol','requestId','sessionId','bindingGeneration','epoch','revision','planRevision','memoryRevision'].map(k=>[k,d[k]])),actionRef:choice.ref,reason:'Use the current safe visible choice and continue the unchanged target',plan:['Resolve current scene','Continue the original target'],beliefs:[{claim:'Current destination is observed, not a remembered selector',sourceEpoch:d.epoch}]};
    const file=path.join(f.base,'proposal-'+step+'.json');fs.writeFileSync(file,JSON.stringify(p));proposed.push(file);
    assert.equal((await goal.session(f.options.out,'propose',{testEnvironment:true,file},f.overrides)).phase,'ready');assert.equal(f.stats().clicks,step);
    current=await goal.session(f.options.out,'dispatch',{testEnvironment:true},f.overrides);assert.equal(f.stats().clicks,step+1);
    if(step===0){assert.equal(current.phase,'waitingDecision');assert.equal(current.decision.scene.facts.passage,'Rent Event');assert.equal(current.decision.plan[0],'Resolve current scene');await assert.rejects(goal.session(f.options.out,'propose',{testEnvironment:true,file},f.overrides),/Stale decision/)}
  }
  assert.equal(current.status,'completed');assert.equal(current.pending,false);assert.equal(goal.status(f.options.out).planRevision,2);
  await assert.rejects(goal.session(f.options.out,'dispatch',{testEnvironment:true},f.overrides));assert.equal(f.stats().clicks,2);
});

test('missing Gameplay prerequisites report installation steps before any Android I/O or local Session writes',t=>{
  const base=fs.mkdtempSync(path.join(os.tmpdir(),'dol-runtime-prerequisites-'));t.after(()=>fs.rmSync(base,{recursive:true,force:true}));
  for(const dependency of ['xstate','node:sqlite']){
    const denied=path.join(base,dependency==='xstate'?'deny-xstate.cjs':'deny-sqlite.cjs'),out=path.join(base,dependency==='xstate'?'goal-xstate':'goal-sqlite'),store=path.join(base,'sessions.sqlite');
    fs.writeFileSync(denied,`const m=require('node:module'),original=m._load;m._load=function(id,...args){if(id===${JSON.stringify(dependency)})throw Object.assign(Error('Missing dependency'),{code:'MODULE_NOT_FOUND'});return original.call(this,id,...args)};
      require(${JSON.stringify(path.resolve(__dirname,'../scripts/lib/collectors.cjs'))}).android=()=>{throw Error('Android I/O before prerequisites')};`);
    const file=path.join(base,'goal.json');fs.writeFileSync(file,JSON.stringify({name:'dependency-check',mode:'gameplay',goal:{kind:'reach-passage',passage:'Bedroom'},budget:{timeoutMs:60000,maxActions:2,maxObservations:4}}));
    const run=require('node:child_process').spawnSync(process.execPath,['--experimental-sqlite','-r',denied,path.resolve(__dirname,'../scripts/dol-dev.cjs'),'play','start','--file',file,'--target','android:DEVICE/com.example.game','--out',out,'--store',store,'--test-environment','yes'],{encoding:'utf8'});
    assert.equal(run.status,1);assert.match(run.stderr,/Gameplay Runtime requires XState and Node SQLite/);assert.match(run.stderr,/npm ci --ignore-scripts --no-audit --no-fund in the Tools root/);assert.match(run.stderr,/Node.js 26\+/);assert(!run.stderr.includes('Node 22'));
    assert.equal(run.stderr.includes('Android I/O'),false);assert.equal(fs.existsSync(out),false);assert.equal(fs.existsSync(store),false);
  }
});

test('conditional equipment keeps the original colour/return condition instead of binding success to the chosen item',async t=>{
  const f=terminal(fixture(t,{equip:true,purchaseInventory:[{variable:'another_cap',colour:'white'},{variable:'test_cap',colour:'black'}],routes:['Wardrobe','Bedroom']}));
  f.request.goal={kind:'equip-matching',slot:'head',colour:'black',passage:'Bedroom'};
  assert.throws(()=>goal.validate({...f.request,goal:{...f.request.goal,variable:'selected_cap'}}),/conditional/);
  const initial=await goal.start(f.options,f.request,f.overrides);assert.equal(initial.proof.satisfied,false);assert.equal(initial.proof.items.length,1);assert.equal(initial.proof.items[0].variable,'test_cap');
  const dressed=await goal.advance(f.options.out,{...step(f),intent:'equip'},f.overrides);assert.equal(dressed.proof.wornMatches,true);assert.equal(dressed.status,'active');
  const returned=await goal.advance(f.options.out,step(f),f.overrides);assert.equal(returned.status,'completed');assert.deepEqual(goal.status(f.options.out).config.goal,{description:f.request.name,...f.request.goal});
  f.state.variables.worn.head.colour='white';const proof=vm.runInNewContext(`(${goal.goalReader.toString()})(${JSON.stringify(f.request.goal)})`,{window:{SugarCube:{State:f.state}},document:{querySelectorAll:()=>[{getAttribute:()=>f.state.passage}]}});assert.equal(proof.satisfied,false);
});

test('development wardrobe check uses the same host/effect path and cannot complete before required original assertions',async t=>{
  const f=terminal(fixture(t,{equip:true,purchaseInventory:[{variable:'test_cap',colour:'black'}]}));
  f.request.mode='development';f.request.goal={kind:'equip-matching',slot:'head',colour:'black',passage:'Wardrobe'};f.request.requiredCheckpoints=['starting-bedroom','original-equipped'];
  await goal.start(f.options,f.request,f.overrides);
  const checkpoint=async(name,predicate,passage)=>{const file=path.join(f.base,name+'.json');fs.writeFileSync(file,JSON.stringify({name,predicate,...(passage?{passage}:{})}));return goal.session(f.options.out,'checkpoint',{testEnvironment:true,file},f.overrides)};
  assert.equal((await checkpoint('starting-bedroom','scene-passage','Bedroom')).checkpoints[0].passed,true);
  const dressed=await goal.advance(f.options.out,{...step(f),intent:'equip'},f.overrides);assert.equal(dressed.proof.satisfied,true);assert.equal(dressed.status,'active');assert.equal(dressed.pending,false);
  const done=await checkpoint('original-equipped','goal-satisfied');assert.equal(done.status,'completed');assert.equal(done.checkpoints.length,2);assert.equal(f.stats().clicks,1);
  const g=fixture(t);g.request.mode='development';g.request.requiredCheckpoints=['required-start'];await goal.start(g.options,g.request,g.overrides);
  const file=path.join(g.base,'failed.json');fs.writeFileSync(file,JSON.stringify({name:'required-start',predicate:'scene-passage',passage:'Wardrobe'}));
  assert.equal((await goal.session(g.options.out,'checkpoint',{testEnvironment:true,file},g.overrides)).status,'failed');
  g.state.passage='Wardrobe';assert.equal((await goal.session(g.options.out,'resume',{testEnvironment:true},g.overrides)).status,'failed');assert.equal(g.stats().clicks,0);
});

test('settled no-progress routes remain actionable after four repetitions and resume, with a persistent hint',async t=>{
  const f=terminal(fixture(t,{routes:Array(5).fill('Bedroom')}));let current=await goal.start(f.options,f.request,f.overrides);
  for(let i=0;i<4;i++){
    assert.equal(current.decision.scene.choices.length,1);
    const d=current.decision,file=path.join(f.base,'loop-'+i+'.json');fs.writeFileSync(file,JSON.stringify({...Object.fromEntries(['protocol','requestId','sessionId','bindingGeneration','epoch','revision','planRevision','memoryRevision'].map(k=>[k,d[k]])),actionRef:d.scene.choices[0].ref,reason:'Repeat settled experiment',plan:['Compare the same scene'],beliefs:[]}));
    await goal.session(f.options.out,'propose',{testEnvironment:true,file},f.overrides);current=await goal.session(f.options.out,'dispatch',{testEnvironment:true},f.overrides);
    assert.equal(current.pending,false);
  }
  assert.equal(current.decision.routes.length,4);assert.equal(current.decision.scene.choices.length,1);assert.equal(current.decision.routeHints.length,1);assert.equal(f.stats().clicks,4);
  const before=goal.status(f.options.out);current=await goal.session(f.options.out,'resume',{testEnvironment:true},f.overrides);
  assert.equal(current.decision.scene.choices.length,1);assert.equal(current.decision.routeHints.length,1);assert.equal(current.actions,before.actions);assert.equal(current.budget.deadline,before.deadline);
  current=await goal.advance(f.options.out,step(f),f.overrides);assert.equal(f.stats().clicks,5);assert.equal(current.pending,false);
  f.state.passage='New Normal Event';current=await goal.session(f.options.out,'request',{testEnvironment:true},f.overrides);assert.equal(current.decision.routeHints.length,0);
});

test('native commerce cannot become a zero-cost menu candidate; original quote binds the purchase reference',()=>{
  const facts={choices:[{safe:true,requiresQuote:true,centerActionable:true,selector:'#buy-send-home',label:'Buy',index:0}]};
  assert.equal(goal.candidates(facts,1).length,0);
  const g={kind:'purchase-one',slot:'head',variable:'hairpin',colour:'black',accessoryColour:'black',baselineMoney:1000,baselineCount:0,unitCost:500,maxSpend:500};
  const shop={status:'available',variable:'hairpin',colour:'black',accessoryColour:'black',money:1000,count:0,wornCount:0,cost:500,quantity:1,destination:'wardrobe',space:2};
  const quote=goal.candidates(facts,1,null,shop,g)[0];assert.equal(quote.kind,'buy');assert.equal(quote.cost,500);assert.equal(quote.selected.type,'dol-shop');
  for(const changed of [{cost:501},{money:999},{count:1},{destination:'worn'},{colour:'white'},{space:0}])assert.equal(goal.candidates(facts,1,null,{...shop,...changed},g).length,0);
  assert.equal(goal.candidates(facts,1,null,{...shop,quantity:2},g).length,0,'quantity adjustment without a terminal contract is not offered');
});

test('final guard blocks a control becoming commerce outside the observed candidate window',async t=>{
  const f=fixture(t,{hideChoice:true,commerceDrift:true});await goal.start(f.options,f.request,f.overrides);
  const result=await goal.advance(f.options.out,{...step(f),intent:'menu'},f.overrides);
  assert.equal(f.stats().clicks,0);assert.equal(result.pending,false);assert.equal(goal.status(f.options.out).spent,0);
});

test('checkpoint CAS rejects another host observation instead of substituting its successful state',async t=>{
  const f=fixture(t);f.request.mode='development';f.request.requiredCheckpoints=['start'];await goal.start(f.options,f.request,f.overrides);
  const {Runtime}=require('../scripts/lib/game-runtime.cjs'),original=Runtime.prototype.observe;let injected=false;
  t.mock.method(Runtime.prototype,'observe',function(...args){const observed=original.apply(this,args);if(!injected){injected=true;queueMicrotask(()=>{const rival=new Runtime(f.options.store,{provider:goal.provider});try{const s=rival.status(observed.id),next=JSON.parse(JSON.stringify(s.scene));next.revision++;next.facts.passage='Wardrobe';next.goalProof.satisfied=true;rival.observe(s.id,next)}finally{rival.close()}})}return observed});
  const file=path.join(f.base,'race.json');fs.writeFileSync(file,JSON.stringify({name:'start',predicate:'scene-passage',passage:'Wardrobe'}));
  await assert.rejects(goal.session(f.options.out,'checkpoint',{testEnvironment:true,file},f.overrides),/Stale checkpoint observation/);assert.equal(goal.status(f.options.out).checkpoints.length,0);assert.equal(goal.status(f.options.out).machine.value,'waitingDecision');
});

test('four legitimate same-passage dialogue stages remain actionable as narrative progresses',async t=>{
  const f=terminal(fixture(t,{progressingNarrative:true,routes:['Bedroom','Bedroom','Bedroom','Bedroom','Wardrobe']}));let current=await goal.start(f.options,f.request,f.overrides);
  for(let i=0;i<5;i++){
    const d=current.decision;assert.equal(d.scene.choices.length,1);const file=path.join(f.base,'dialogue-'+i+'.json');fs.writeFileSync(file,JSON.stringify({...Object.fromEntries(['protocol','requestId','sessionId','bindingGeneration','epoch','revision','planRevision','memoryRevision'].map(k=>[k,d[k]])),actionRef:d.scene.choices[0].ref,reason:'Handle next observed conversation stage',plan:['Complete conversation then resume target'],beliefs:[]}));
    await goal.session(f.options.out,'propose',{testEnvironment:true,file},f.overrides);current=await goal.session(f.options.out,'dispatch',{testEnvironment:true},f.overrides);
  }
  assert.equal(current.status,'completed');assert.equal(f.stats().clicks,5);
});

test('native binding failures prevent operation; a durable terminal survives lost ack and a new host settles it once',async t=>{
  const {Runtime}=require('../scripts/lib/game-runtime.cjs'),native=require('../integrations/soft-and-wet/native-head.cjs'),receipts=require('../scripts/lib/game-receipts.cjs');
  for(const fault of ['binding','claim','lost-ack','started','context-lost']) await t.test(fault,async t=>{
    const f=fixture(t,{nativeAckLost:fault==='lost-ack',nativeContextLost:fault==='context-lost'});await goal.start(f.options,f.request,f.overrides);
    fs.writeFileSync(f.file,JSON.stringify({type:'sw-wardrobe',operation:'equip',slot:'head',variable:'hairpin',colour:'black'}));
    if(fault==='binding')t.mock.method(Runtime.prototype,'bindExecution',()=>{throw Error('Injected durable write failure')});
    if(fault==='claim')t.mock.method(Runtime.prototype,'claimDispatch',()=>{throw Error('Injected fenced claim')});
    t.mock.method(native,'prepare',async(client,request,attemptId)=>{
      const binding={provider:'soft-and-wet-native-head',contract:'fixture-sync',contextNonce:await receipts.context(client),requestDigest:'a'.repeat(64)};
      const record={...binding,attemptId,status:fault==='started'?'started':'terminal',outcome:'occurred',remoteClosed:true,spent:0};
      return {action:{type:'web-click',selector:'#choice'},objectIds:[],arguments:[],source:'',executionBinding:binding,interpretation:{operation:'equip'},
        operation:{name:'fixture-native',source:`globalThis.nativeOperationCalls=(globalThis.nativeOperationCalls||0)+1;window.SugarCube.State.passage='Wardrobe';const receipt=${JSON.stringify(record)};window[${JSON.stringify(receipts.namespace)}].records[${JSON.stringify(attemptId)}]=Object.freeze(receipt);return {ok:true,receipt};`}};
    });
    const result=await goal.advance(f.options.out,{...step(f),intent:'equip'},f.overrides);
    assert.equal(f.stats().clicks,0,'internal operation must not also click');
    if(['binding','claim'].includes(fault)) {
      assert.equal(f.globals.nativeOperationCalls||0,0);assert.equal(result.pending,false);assert.equal(result.proof.satisfied,false);
    } else {
      const calls=f.globals.nativeOperationCalls||0;
      assert.equal(calls,1);assert.equal(result.proof.satisfied,true);
      const next=await goal.session(f.options.out,'request',{testEnvironment:true},f.overrides);
      const uncertain=['started','context-lost'].includes(fault);
      assert.equal(next.pending,uncertain);assert.equal(next.phase,uncertain?'reconciling':'completed');
      assert.equal(f.globals.nativeOperationCalls||0,calls,'new host must never replay');
      if(fault==='lost-ack') {
        const r=new Runtime(f.options.store,{provider:goal.provider});try {
          const effect=r.db.prepare('SELECT doc FROM effects WHERE target_key=?').get(goal.status(f.options.out).targetKey);
          const e=JSON.parse(effect.doc);assert.equal(e.status,'settled');assert.equal(e.ack.dispatch,'unknown');assert.equal(e.result.outcome,'occurred');
        }finally{r.close()}
      }
    }
  });
});

test('same page completes 66 independent Sessions with committed receipt retirement and protects unknown evidence',async t=>{
  const f=fixture(t),{Runtime}=require('../scripts/lib/game-runtime.cjs'),native=require('../integrations/soft-and-wet/native-head.cjs'),receipts=require('../scripts/lib/game-receipts.cjs');
  fs.writeFileSync(f.file,JSON.stringify({type:'sw-wardrobe',operation:'equip',slot:'head',variable:'hairpin',colour:'black'}));let startedOnly=false;
  t.mock.method(native,'prepare',async(client,request,attemptId)=>{
    const binding={provider:'soft-and-wet-native-head',contract:'fixture-sync',contextNonce:await receipts.context(client),requestDigest:'a'.repeat(64)};
    const record={...binding,attemptId,status:startedOnly?'started':'terminal',outcome:'occurred',remoteClosed:true,spent:0};
    return {action:{type:'web-click',selector:'#choice'},arguments:[],objectGroups:[],source:`if(Object.keys(window[${JSON.stringify(receipts.namespace)}].records).length>=64)return {ok:false,guardRejected:true};`,executionBinding:binding,
      operation:{name:'fixture-native',source:`window.SugarCube.State.passage='Wardrobe';window[${JSON.stringify(receipts.namespace)}].records[${JSON.stringify(attemptId)}]=Object.freeze(${JSON.stringify(record)});return {ok:true};`}};
  });
  for(let i=0;i<66;i++){
    f.state.passage='Bedroom';const out=path.join(f.base,'session-'+i);await goal.start({...f.options,out},f.request,f.overrides);
    const result=await goal.advance(out,{...step(f),intent:'equip'},f.overrides);if(i===63||result.status!=='completed')t.diagnostic(JSON.stringify({session:i+1,receipts:Object.keys(f.globals.window[receipts.namespace].records).length,status:result.status,pending:result.pending}));assert.equal(result.status,'completed');assert.equal(result.pending,false);assert.ok(Object.keys(f.globals.window[receipts.namespace].records).length<=64);
  }
  assert.equal(Object.keys(f.globals.window[receipts.namespace].records).length,1);
  // DB commit has happened; page deletion has not. A failed cleanup is retained
  // and retried, rather than converting a known or unknown effect into success.
  const cleanup=receipts.cleanup;let failed=false;t.mock.method(receipts,'cleanup',async(...args)=>{if(!failed){failed=true;throw Error('transport lost')}return cleanup(...args)});
  const confirm=Runtime.prototype.confirmReceiptRetirements;let confirmationLost=false;
  t.mock.method(Runtime.prototype,'confirmReceiptRetirements',function(...args){if(!confirmationLost){confirmationLost=true;throw Error('confirmation interrupted after page deletion')}return confirm.apply(this,args)});
  startedOnly=true;f.state.passage='Bedroom';const pendingDir=path.join(f.base,'pending');await goal.start({...f.options,out:pendingDir},f.request,f.overrides);
  const unknown=await goal.advance(pendingDir,{...step(f),intent:'equip'},f.overrides);assert.equal(unknown.pending,true);
  const effect=goal.status(pendingDir).openEffects[0];assert.equal(f.globals.window[receipts.namespace].records[effect.id].status,'started');
  await goal.session(pendingDir,'cancel',{testEnvironment:true},f.overrides);const other=await goal.start({...f.options,out:path.join(f.base,'other')},f.request,f.overrides);assert.equal(other.pending,true);assert.equal(f.globals.window[receipts.namespace].records[effect.id].status,'started');
  assert.equal(failed,true);assert.equal(confirmationLost,true);assert.equal(Object.keys(f.globals.window[receipts.namespace].records).length,1);
  const r=new Runtime(f.options.store,{provider:goal.provider});try{assert.equal(r.effect(effect.id).status,'acknowledged');assert.throws(()=>r.confirmReceiptRetirements(effect.sessionId,[effect.id]),/requires recovery/);assert.equal(r.receiptRetirements(effect.sessionId).length,0)}finally{r.close()}
});
test('reviewed operation rejection settles not-dispatched; a marked partial operation remains pending',async t=>{
 const native=require('../integrations/soft-and-wet/native-head.cjs'),receipts=require('../scripts/lib/game-receipts.cjs'),{reviewedOperation}=require('../scripts/lib/action.cjs');
 for(const marked of [false,true]){
  const f=fixture(t);f.globals.operationEffects=0;
  fs.writeFileSync(f.file,JSON.stringify({type:'sw-wardrobe',operation:'equip',slot:'head',variable:'hairpin',colour:'black'}));
  t.mock.method(native,'prepare',async(client,request,attemptId)=>({action:{type:'web-click',selector:'#choice'},arguments:[],objectGroups:[],source:'',executionBinding:{provider:'soft-and-wet-native-head',contract:'fixture-sync',contextNonce:await receipts.context(client),requestDigest:'a'.repeat(64)},operation:reviewedOperation('reviewed-test',`${marked?'markOperationDispatch();operationEffects++;':''}return {ok:false,guardRejected:true};`)}));
  await goal.start(f.options,f.request,f.overrides);const result=await goal.advance(f.options.out,{...step(f),intent:'equip'},f.overrides);
  assert.equal(f.globals.operationEffects,marked?1:0);assert.equal(result.pending,marked);assert.equal(result.budget.reserved,0);assert.equal(f.stats().clicks,0);
  const state=goal.status(f.options.out);assert.equal(state.actions,1);
  if(!marked){const {Runtime}=require('../scripts/lib/game-runtime.cjs'),r=new Runtime(f.options.store,{provider:goal.provider});try{const rows=r.db.prepare('SELECT doc FROM effects WHERE session_id=?').all(state.id);assert.equal(JSON.parse(rows[0].doc).result.outcome,'not-occurred')}finally{r.close()}}
  else{assert.equal(state.openEffects.length,1);assert.equal(state.openEffects[0].ack.dispatch,'unknown');assert.equal((await goal.session(f.options.out,'resume',{testEnvironment:true},f.overrides)).pending,true);assert.equal(f.globals.operationEffects,1)}
 }
});

// Synthetic session and lease emitted by dff863b before removal. The old writer
// used this test's receiver, a deterministic clock/UUID sequence and no device.
function interruptedReturn(t) {
  const hooks=[];
  const f=fixture({mock:t.mock,after:fn=>hooks.push(fn)}),row=require('./fixtures/legacy-return.json');
  let clock=row.lease.until_ms-1;
  f.overrides.runtime={clock:()=>clock,leaseMs:2000};
  t.mock.method(Date,'now',()=>clock);
  const first=goal.open(f.options.store,f.overrides),second=goal.open(f.options.store,f.overrides);
  t.after(()=>{first.close();second.close();for(const fn of hooks)fn()});
  const {id}=row.session,l=row.lease;
  first.db.prepare('INSERT INTO sessions(id,doc) VALUES(?,?)').run(id,JSON.stringify(row.session));
  first.db.prepare('INSERT INTO targets VALUES(?,?,?,?)').run(l.k,l.owner,l.generation,l.until_ms);
  const dir=f.options.out;
  fs.mkdirSync(dir);fs.writeFileSync(path.join(dir,'goal.json'),JSON.stringify({
    format:'paisley-session-link',version:2,sessionId:id,store:f.options.store}));
  return {f,row,id,dir,first,second,expire(){clock=l.until_ms+1},deadline(){clock=row.session.deadline}};
}

test('retired return: an expired lease still requires the original resource and a reliable scene',async t=>{
  const {f,row,id,dir,first,second,expire}=interruptedReturn(t);
  const resume=o=>goal.session(dir,'resume',{testEnvironment:true},o);
  const untouched=()=>{assert.deepEqual(second.load(id),row.session);assert.equal(f.stats().clicks,0)};
  assert.equal(goal.view(first.status(id)).reason,'star-jump-unknown-inspect');
  const cli=require('node:child_process').spawnSync(process.execPath,[process.env.GE_ARCHIVE_CLI||require.resolve('../scripts/dol-dev.cjs'),
    'play','status','--goal',dir,'--format','text'],{encoding:'utf8',windowsHide:true});
  assert.equal(cli.status,1,cli.stderr);
  assert.match(cli.stdout,/回场结果未知.*不要重放.*play resume/);
  assert.doesNotMatch(cli.stdout,/test-device|com\.example\.game|sqlite/);
  await assert.rejects(resume(f.overrides),{code:'CAPSULE_UNKNOWN'});
  untouched();expire();
  await assert.rejects(resume({...f.overrides,adb:async()=>{throw Error('Identity unavailable')}}));
  untouched();
  await assert.rejects(resume({...f.overrides,connect:async()=>{throw Error('Missing document')}}),{code:'CAPSULE_UNKNOWN'});
  untouched();
  await assert.rejects(goal.advance(dir,{...step(f),resume:true},f.overrides),{code:'CAPSULE_UNKNOWN'});
  await assert.rejects(goal.session(dir,'request',{testEnvironment:true},f.overrides),{code:'CAPSULE_UNKNOWN'});
  assert.throws(()=>first.resume(id),{code:'CAPSULE_UNKNOWN'});
  untouched();
  const restored=await resume(f.overrides);
  assert.equal(restored.phase,'waitingDecision');assert.equal(restored.pending,false);
  const current=second.status(id);
  assert.equal(current.actions,1);assert.equal(current.spent,0);assert.equal(current.reserved,0);
  assert.equal(current.observations,2);assert.equal(current.starAttempt,undefined);
  assert.equal(current.bindingGeneration,2);
  assert.notEqual(current.decision.requestId,row.prior);
  const {protocol,sessionId,bindingGeneration,epoch,revision,planRevision,memoryRevision}=current.decision;
  assert.throws(()=>first.propose(id,{protocol,sessionId,bindingGeneration,epoch,revision,planRevision,memoryRevision,
    requestId:row.prior,actionRef:'old',reason:'discarded',plan:[],beliefs:[]}),/Stale decision envelope/);
  assert.equal(f.stats().clicks,0);
});

test('retired return: reobserve does not close another Session receipt or accept a concurrent stale resume',async t=>{
  const {f,row,id,dir,first,second,expire}=interruptedReturn(t);
  expire();
  const foreign={id:'00000000-0000-4000-8000-000000000042',sessionId:'00000000-0000-4000-8000-000000000041',
    targetKey:row.lease.k,status:'dispatching',action:{kind:'buy'},reservedSpend:40};
  second.saveEffect(foreign);
  const resumed=await goal.session(dir,'resume',{testEnvironment:true},f.overrides);
  assert.equal(resumed.pending,true);
  assert.equal(resumed.phase,'reconciling');
  assert.deepEqual(second.effect(foreign.id),foreign);
  const recovered=first.load(id);
  assert.equal(recovered.actions,1);assert.equal(recovered.decision,null);
  assert.throws(()=>second.observe(id,row.session.scene,[],{returnRevision:row.session.revision}),{code:'CAPSULE_UNKNOWN'});
  assert.deepEqual(first.load(id),recovered);
  assert.equal(f.stats().clicks,0);
});

test('retired return: an exhausted observation budget keeps the original unresolved record',async t=>{
  const {f,id,dir,second,deadline,row}=interruptedReturn(t);
  deadline();
  await assert.rejects(goal.session(dir,'resume',{testEnvironment:true},f.overrides),{code:'RETURN_BUDGET_EXHAUSTED'});
  assert.deepEqual(second.load(id),row.session);
  assert.equal(f.stats().evaluations,0);
});
