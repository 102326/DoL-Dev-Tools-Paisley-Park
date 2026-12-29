'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {browser,options,json}=require('./owned-chrome.cjs');
const {story}=require('./neutral-story.cjs');
const {install}=require('../examples/patch-provenance/observe.cjs');
const {sha}=require('../scripts/lib/local-evidence.cjs');
const patch=(f,name,extra=[],code=0)=>f.run(['audit','--mode','patch',...f.target,'--passage','Station','--out',f.file(name),...extra],code);
test('patch associates the existing reviewed observer and the current passage; missing records stay unknown',options,async t=>{
  const f=await browser(t,'<p>Station</p>');
  await f.evaluate(`(()=>{
    const obj={text:'a1 a2 a3 <<widget "meter">>PRIVATE_STORY<</widget>>'};
    window.SugarCube={Story:{has:n=>n==='Station',get:()=>obj},Macro:{has:()=>true,get:()=>({handler(){}})}};
  })()`);
  const rules=f.write('rules.json',[{findRegex:'a\\d'},{findString:'old'}]);
  const extra=['--widget','meter','--rules',rules];
  const quick=f.run(['audit','--mode','patch',...f.target,'--passage','Station',...extra],2);
  assert.doesNotMatch(quick.stdout,/PRIVATE_|Station|meter|patch\.json/);
  assert.equal(JSON.parse(quick.stdout).status,'partial');
  assert.deepEqual(JSON.parse(quick.stdout).zeroOnSelectedText,[1]);
  patch(f,'bare',extra,2);
  const bare=json(f.file('bare','patch.json'));
  assert.deepEqual(bare.rules.map(v=>v.occurrences),[3,0]);
  assert.equal(bare.widget.declarations,1);assert.equal(bare.widget.registered,true);
  assert.ok(bare.chain.gaps.includes('observer-unavailable'));
  assert.equal(bare.observations.patchCalls,null);assert.equal(bare.observations.changedAtBoundary,null);
  await f.evaluate('('+ (async (install)=>{
    const sc={passageDataItems:{map:new Map([['Station',{content:'old'}]])}};
    const replacer={async do_patch(a,b){b.passageDataItems.map.get('Station').content=a.mod.text}};
    const utils={replaceFollowSC2DataInfo(){}};
    const hashes={patchSha256:'1'.repeat(64),publicationSha256:'2'.repeat(64)};
    const ctl=install({replacer,utils,resources:['Station'],identity:{documentId:'PRIVATE_DOC',sourceSha256:hashes.patchSha256}});
    await replacer.do_patch({mod:{name:'PRIVATE_MOD',text:'stage'}},sc);
    await replacer.do_patch({mod:{name:'PRIVATE_B',text:SugarCube.Story.get('Station').text}},sc);
    utils.replaceFollowSC2DataInfo(sc);
    await new Promise(resolve=>setTimeout(resolve,60));ctl.stop();
    window.currentRecord={schemaVersion:1,document:{timeOrigin:performance.timeOrigin,nonce:'PRIVATE_DOC'},
      status:'stopped',ownAfterPatchHookReached:true,reviewed:hashes,actual:hashes,observation:ctl.read()};
    window.WhiteSnakePatchProbe={read:()=>currentRecord};
    return true;
  }).toString()+')('+install.toString()+')');
  patch(f,'attached',extra);
  const r=json(f.file('attached','patch.json'));
  assert.equal(r.chain.events[0].modNameHash,sha('PRIVATE_MOD'));
  assert.deepEqual(r.chain.events.map(v=>v.bytesChanged),[true,true,false]);
  assert.equal(r.chain.lastPublicationMatches,true);
  assert.equal(r.observations.patchCalls,2);
  assert.equal(r.observations.changedAtBoundary,2);
  assert.equal(r.observations.differentFromStory,1);
  assert.equal(r.observations.ruleExecutions,null);
  assert.deepEqual(r.chain.events.map(e=>e.matchesCurrentText),[false,true,true]);
  assert.equal(r.widget.handlerHash,sha('handler(){}'));
  assert.equal(r.widget.definitionBinding,'unknown');
  await f.evaluate('SugarCube.Macro.get=()=>({handler(){ return "PRIVATE_NEW" }})');
  patch(f,'swapped',extra);
  const swapped=json(f.file('swapped','patch.json'));
  assert.equal(swapped.documentHash,r.documentHash);
  assert.equal(swapped.passage.textHash,r.passage.textHash);
  assert.notEqual(swapped.widget.handlerHash,r.widget.handlerHash);
  assert.equal(swapped.widget.registered,true);
  assert.doesNotMatch(JSON.stringify(swapped),/PRIVATE/);
  await f.evaluate('SugarCube.Macro.get=()=>({get handler(){window.wasRead=true;return ()=>true}})');
  patch(f,'accessor',extra);
  assert.equal(json(f.file('accessor','patch.json')).widget.handlerHash,null);
  assert.equal(await f.evaluate('!!window.wasRead'),false);
  assert.doesNotMatch(JSON.stringify(r),/PRIVATE/);
  await f.evaluate('SugarCube.Story.get("Station").text="replaced"');
  patch(f,'changed',[],2);
  assert.equal(json(f.file('changed','patch.json')).chain.lastPublicationMatches,false);
  await f.evaluate('currentRecord.document.timeOrigin--');
  patch(f,'stale',[],2);
  assert.equal(json(f.file('stale','patch.json')).chain.events.length,0);
  assert.match(patch(f,'invalid',['--rules',f.write('invalid.json',[{findRegex:'[PRIVATE'}])],1).stderr,/PATCH_RULES/);
});
test('patch can inspect a live neutral SugarCube passage even without a diagnostic Mod',
  {...options,skip:options.skip||(!process.env.GE_TEST_STORY_FORMAT&&'optional upstream engine')},async t=>{
    const f=await browser(t,story().replace('</tw-storydata>',
      '<tw-passagedata pid="5" name="Widgets" tags="widget" position="50,50" size="100,100">&lt;&lt;widget "meter"&gt;&gt;Reading&lt;&lt;/widget&gt;&gt;</tw-passagedata></tw-storydata>'));
    patch(f,'real',['--rules',f.write('check.json',[{findString:'Beacon Bay.'}])],2);
    const r=json(f.file('real','patch.json'));
    assert.equal(r.rules[0].occurrences,1);assert.equal(r.passage.status,'read');
    assert.doesNotMatch(JSON.stringify(r),/Beacon Bay/);
    f.run(['audit','--mode','patch',...f.target,'--passage','Widgets','--widget','meter','--out',f.file('macro')],2);
    const m=json(f.file('macro','patch.json'));
    assert.equal(m.widget.registered,true);assert.equal(m.widget.declarations,1);
    assert.equal(m.widget.definitionBinding,'unknown');
    assert.match(m.widget.handlerHash,/^[0-9a-f]{64}$/);
  });
test('quick inspections return scoped, small answers with or without local evidence',options,async t=>{
  const f=await browser(t,`<style>button{width:164px;background-image:url("data:,PRIVATE_URL")}
    i{position:fixed;inset:0}</style><button id="PRIVATE_BUTTON">PRIVATE_TEXT</button><i></i>`);
  const read=(mode,extra=[],exit=0)=>{
    const r=f.run(['audit','--mode',mode,...f.target,'--scope','#PRIVATE_BUTTON',...extra],exit);
    assert.doesNotMatch(r.stdout,/PRIVATE|data:,/); assert.ok(r.stdout.length<1024);
    return JSON.parse(r.stdout);
  };
  const width=read('cascade',['--property','width']);
  assert.equal(width.computed,'164px');assert.equal(width.surface.centerHit,false);
  assert.equal(width.evidence,undefined);
  const secret=read('cascade',['--property','background-image'],2);
  assert.equal(secret.computed,null);assert.ok(secret.gaps.includes('value-omitted'));
  const hit=read('hitboxes');
  assert.equal(hit.centerMiss,1);assert.equal(hit.centerHit,false);
  assert.equal(hit.controls,1);assert.equal(hit.truncated,false);
  const boxes=f.file('hitboxes.json'),saved=read('hitboxes',['--out',boxes]);
  assert.equal(saved.saved,true);assert.equal(saved.centerMiss,hit.centerMiss);
  assert.equal(json(boxes).data.nodes[0].centerHitWithinNode,false);
  assert.match(f.run(['audit','--mode','hitboxes',...f.target,'--out',boxes],1).stderr,/OUTPUT_EXISTS/);
  assert.equal(read('selector-health').count,1);
  for(const mode of ['accessibility','overlays','scroll','ownership'])assert.equal(read(mode).nodes,1);
  await f.evaluate('document.querySelector("i").remove()');
  assert.equal(read('hitboxes').centerHit,true);
  await f.evaluate('document.querySelector("button").innerHTML="<span></span>".repeat(207)');
  assert.equal(read('hitboxes').truncated,true);
});
test('one-off audit distinguishes a non-unique root from a missing output or a bad selector',options,async t=>{
  const f=await browser(t,'<section id="PRIVATE_SHOP"><button>One</button><button>Two</button></section>');
  const inspect=(mode,scope,extras=[],code=0)=>f.run(['audit','--mode',mode,...f.target,'--scope',scope,...extras],code);
  const shared='#PRIVATE_SHOP button';
  for(const [mode,scope,cause] of [
    ['hitboxes',shared,'AMBIGUOUS'],
    ['accessibility','#PRIVATE_MISSING','MISSING'],
    ['selector-health','#PRIVATE_SELECTOR,','INVALID'],
    ['ownership','#PRIVATE_SHOP'+'.x'.repeat(128),'INVALID'],
  ]){
    for(const extra of [[],['--out',f.file('PRIVATE_OUTPUT.json')]]){
      const r=inspect(mode,scope,extra,1);
      assert.match(r.stderr,new RegExp('AUDIT_SCOPE_'+cause+' stage=audit.scope.*field=scope'));
      assert.doesNotMatch(r.stderr,/PRIVATE|One|Two/);
      assert.equal(r.stdout,'');
      assert.equal(require('node:fs').existsSync(f.file('PRIVATE_OUTPUT.json')),false);
    }
  }
  assert.equal(JSON.parse(inspect('selector-health',shared).stdout).count,2);
  assert.equal(JSON.parse(inspect('selector-health','#PRIVATE_MISSING').stdout).count,0);
  const root=JSON.parse(inspect('hitboxes','#PRIVATE_SHOP').stdout);
  assert.equal(root.controls,2);
  assert.equal(root.saved,false);
});
test('cascade keeps computed style separate from matched source order and fails closed on layers and secrets',options,async t=>{
  const f=await browser(t,`<style data-mod="PRIVATE_LABEL">
  .tile{color:red!important;background-image:url("data:,PRIVATE_URL")}
  @media(max-width:0px){.tile{color:orange!important}}
  </style><style>.tile{color:blue}</style><div class="tile">Test</div>`);
  const run=(id,property,code=0,scope='.tile')=>f.run(['audit','--mode','cascade',...f.target,'--property',property,'--scope',scope,'--out',f.file(id)],code);
  const saved=JSON.parse(run('early','color').stdout);
  assert.equal(saved.evidence,'cascade.json');assert.equal(saved.computed,'rgb(255, 0, 0)');
  const r=json(f.file('early','cascade.json'));
  assert.equal(r.computed,'rgb(255, 0, 0)');assert.deepEqual(r.candidates.map(v=>v.value),['red','blue']);
  assert.equal(r.candidates[0].ownerHash,sha('PRIVATE_LABEL'));
  assert.equal(r.likelyDeclaration,0);assert.equal(r.responsibleMod,null);
  assert.deepEqual(r.surface,{hasArea:true,cssVisible:true,inViewport:true,centerHit:true});
  await f.evaluate('document.querySelector(".tile").style.display="none"');
  run('hidden','color');
  const hidden=json(f.file('hidden','cascade.json'));
  assert.equal(hidden.computed,r.computed);assert.equal(hidden.likelyDeclaration,0);
  assert.deepEqual(hidden.surface,{hasArea:false,cssVisible:false,inViewport:false,centerHit:null});
  await f.evaluate('document.querySelector(".tile").style.display=""');
  await f.evaluate('document.body.appendChild(document.createElement("aside")).style.cssText="position:fixed;inset:0"');
  run('covered','color');
  assert.equal(json(f.file('covered','cascade.json')).surface.centerHit,false);
  assert.doesNotMatch(JSON.stringify(r),/PRIVATE/);
  run('url','background-image',2);assert.doesNotMatch(JSON.stringify(json(f.file('url','cascade.json'))),/PRIVATE|data:,/);
  await f.evaluate('document.querySelector(".tile").style.setProperty("color","green","important")');
  run('inline','color');
  assert.equal(json(f.file('inline','cascade.json')).likelyDeclaration,2);
  await f.evaluate('document.head.appendChild(document.createElement("style")).textContent="@layer t {.tile{color:black!important}}"');
  run('layered','color',2);
  const layered=json(f.file('layered','cascade.json'));
  assert.equal(layered.likelyDeclaration,null);assert.ok(layered.gaps.includes('complex-cascade'));
  assert.match(run('dup','color',1,'style').stderr,/AUDIT_SCOPE/);
  assert.match(run('bad','color;PRIVATE',1).stderr,/CASCADE_PROPERTY/);
});
