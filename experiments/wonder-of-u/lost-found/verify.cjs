// Explicit Windows study of two fixed packages, never a player's profile or save.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { setTimeout: delay } = require('node:timers/promises');
const { session, expectedGame } = require('../creator-session.cjs');
const { snapshot, targetIdentity } = require('../../../scripts/lib/dev-receipt-store.cjs');
const root = fs.realpathSync(path.resolve(__dirname, '../../..'));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const desk = 'GELostDesk', cafe = 'GERainCafe';
const specs = [
  [desk,'0.1.0','418e209bd06bc1041bfba8b7bb357e71d3ead337c8ec58b496618a99786e4b51',
    '.', ['boot.json','desk.css','desk.js','desk.twee'], 'GE Lost Desk'],
  [cafe,'0.1.1','6cc5c3ac72bb95cb38020323865a2339a26fe0cd54d6f2b45e114274edb30df7',
    '../cafe/mod', ['boot.json','cafe.css','cafe.twee','street.js'], 'GE Rain Cafe']
];
const inputs = () => snapshot(root, ['verify.cjs','../creator-session.cjs',
  '../../../scripts/lib/chrome-launch.cjs','../../../scripts/lib/pc-session.cjs','../../../scripts/lib/chrome-host.cjs',
  ...specs.flatMap(([, , , dir, files]) => [...files,'build.py'].map(f=>path.join(dir,f)))
].map(f=>path.relative(root,path.resolve(__dirname,f)).split(path.sep).join('/')));

function check([name,version,hash,dir,files,passage], filename) {
  const zip = fs.readFileSync(filename);
  assert.equal(sha(zip),hash,name);
  const script = files.find(f=>f.endsWith('.js'));
  const {members} = JSON.parse(require('node:child_process').execFileSync('python',
    [path.join(root,'scripts/lib/dev-receipt-zip.py'),script],{input:zip,encoding:'utf8'}));
  assert.deepEqual(members.map(m=>m.name), files);
  for(const m of members)
    assert.equal(m.sha256,sha(fs.readFileSync(path.join(__dirname,dir,m.name),'utf8').replaceAll('\r\n','\n')));
  return {name,version,hash,passage,zip,js:members.find(m=>m.name===script).sha256,css:members[1].sha256};
}

async function main() {
  assert.equal(process.argv.length,5,'Supply the desk ZIP, the cafe ZIP and solo or both');
  const mode = process.argv[4];
  assert.ok(['solo','both'].includes(mode));
  const both = mode==='both';
  const { GE_CAFE_GAME:file, GE_CAFE_CHROME:chrome } = process.env;
  assert.equal(sha(fs.readFileSync(file)),expectedGame);
  const source = inputs();
  const packages = specs.map((spec,i)=>check(spec,process.argv[2+i]));
  const base = path.join(root,'artifacts');
  fs.mkdirSync(base,{recursive:true});
  const out = fs.mkdtempSync(path.join(base,'lost-desk-'));
  console.log(out);
  const game = session({file,chrome,out,port:both?'19488':'19487'});
  const {start,read,click,wait} = game;
  const record = (key,data) => {
    fs.writeFileSync(path.join(out,key+'.json'),JSON.stringify({
      target:game.host && targetIdentity(game.host.record.target), data
    },null,2),{flag:'wx'});
    console.log(key);
    return data;
  };
  const stable = () => assert.equal(inputs().sha256,source.sha256);
  const list = () => read('(async()=>{const c=modUtils.getModLoadController();return {active:(await c.listModIndexDB()).sort(),hidden:await c.loadHiddenModList()}})()');
  async function install(pkg, prior) {
    stable();
    assert.deepEqual(await list(),{active:prior,hidden:[]});
    const {name,version,passage,hash,zip} = pkg;
    assert.equal(await read('!SugarCube.Story.has('+JSON.stringify(passage)+') && !modUtils.getModAndFromInfo('+JSON.stringify(name)+')'),true);
    record('intent-'+name,{name,version,hash,prior});
    const ok = await read('(async()=>{const c=modUtils.getModLoadController(), b="'+zip.toString('base64')+'";'+
      'const info=await c.checkModZipFileIndexDB(b);if(info?.name!=="'+name+'"||info.version!=="'+version+'")return false;'+
      'await c.addModIndexDB(info.name,b);return true})()');
    assert.equal(ok,true);
    assert.deepEqual(record('installed-'+name,await list()),{active:[...prior,name].sort(),hidden:[]});
  }
  async function loaded(stage, active) {
    for(const {name,version,passage,js,css} of packages) {
      const result = await read('(async()=>{const info=modUtils.getModAndFromInfo("'+name+'"), c=info?.mod?.cache;'+
        'const hash=async xs=>xs?.length===1?Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(xs[0].content))),v=>v.toString(16).padStart(2,"0")).join(""):null;'+
        'return {from:info?.from??null,version:info?.mod?.version??null,js:await hash(c?.scriptFileItems?.items),css:await hash(c?.styleFileItems?.items),registered:SugarCube.Story.has("'+passage+'")}})()');
      assert.deepEqual(record(stage+'-'+name,result), active.includes(name)
        ? {from:'IndexDB',version,js,css,registered:true}
        : {from:null,version:null,js:null,css:null,registered:false});
    }
    await click('a,button','进入游戏');
  }
  const state = () => read('({passage:SugarCube.State.passage,time:Time.date.timeStamp,money:V.money,desk:V.geLostDesk??null,'+
    'errors:document.querySelectorAll("#passages .error").length,buttons:document.querySelectorAll("#ge-lost-desk button").length,'+
    'endings:[...document.querySelectorAll("#ge-lost-desk [data-outcome] h3")].map(h=>h.textContent)})');
  const enter = () => click('#ge-lost-door a');
  async function leave(key) {
    // Use the same controlled travel setup for the return link as for first entry.
    assert.equal(await read('SugarCube.State.passage==="GE Lost Desk" && (V.eventskip=1)'),1);
    await click('#passages a[data-passage="High Street"]','回到商业街');
    await street(key,[1,1,Number(both)]);
  }
  const slots = new Map();
  async function save(slot) {
    stable();
    const title = 'Desk QA '+slot;
    const before = await state();
    assert.equal(before.errors,0);
    assert.equal(await read('(async()=>!(await idb.getItem('+slot+')))()'),true);
    assert.equal(await read('idb.saveState('+slot+',"'+title+'")'),true);
    record('save-'+slot,before);
    slots.set(slot,{before,title});
  }
  async function restore(slot,key) {
    const {before,title}=slots.get(slot);
    assert.equal(await read('(async()=>{const xs=(await idb.getSaveDetails()).filter(s=>s.slot==='+slot+');return xs.length===1 && xs[0].data.title==="'+title+'"})()'),true);
    await read('idb.loadState('+slot+')');
    await wait('SugarCube.State.passage==='+JSON.stringify(before.passage));
    await delay(500);
    assert.deepEqual(record('restore-'+key,await state()),before);
  }
  async function street(key,expected) {
    const links = await read('["a[data-passage=\\"Cliff Street\\"]","#ge-lost-door a","#ge-rain-door a","#passages .error"].map(s=>document.querySelectorAll(s).length)');
    assert.equal((await state()).passage,'High Street');
    assert.deepEqual(record(key,links),[...expected,0]);
  }
  async function endings() {
    await enter();
    const opening = record('opening',await state());
    assert.equal(opening.passage,'GE Lost Desk');
    assert.equal(opening.desk,null);
    assert.equal(opening.buttons,6);
    assert.equal(opening.errors,0);
    for (const k of ['ask','right']) await click('#ge-lost-desk [data-action="'+k+'"]');
    const clues = {...opening,desk:{seen:['ask','right'],result:null},buttons:4};
    assert.deepEqual(await state(),clues);
    await leave('back');
    await enter();
    assert.deepEqual(record('revisit',await state()),clues);
    await save(1);
    for(const [key,title] of [['right','补过的翅膀'],['left','拿错的伞'],['hold','明早再来']]) {
      if(key!=='right') await restore(1,key);
      // Keep the old control locally during the click. It must be detached and inert.
      assert.equal(await read('(()=>{const find=k=>document.querySelector("#ge-lost-desk [data-action=give-"+k+"]");'+
        'const button=find("'+key+'"),old=find("'+(key==='left'?'right':'left')+'");if(!button?.getClientRects().length||!old)return false;'+
        'button.click();if(old.isConnected)return false;old.click();return true})()'),true);
      const expected = {...clues,desk:{...clues.desk,result:key},buttons:0,endings:[title]};
      assert.deepEqual(record('ending-'+key,await state()),expected);
      await leave('exit-'+key);
      await enter();
      assert.deepEqual(record('return-'+key,await state()),expected);
      if(key==='right') await save(2);
    }
    await start('reload');
    await loaded('reloaded',[desk]);
    await restore(2,'closed');
    await leave('return-street');
  }
  async function coexistence() {
    await enter();
    await click('#ge-lost-desk [data-action="give-hold"]');
    assert.equal((await state()).desk.result,'hold');
    await leave('exit-hold');
    await save(3);
    await restore(3,'combined');
    await street('both-links',[1,1,1]);
    for(const restricted of [false,true]) {
      if (restricted) await restore(3,'control');
      assert.equal(await read('!V.possessed && V.stress<V.stressmax'),true);
      await read('(()=>{'+(restricted?'V.stress=V.stressmax;':'')+'V.eventskip=1;SugarCube.Engine.play("High Street");return true})()');
      await delay(500);
      assert.equal(await read('!V.possessed && V.stress>=V.stressmax'),restricted);
      await street(restricted?'restricted-links':'ordinary-links',restricted?[0,0,0]:[1,1,1]);
    }
    await restore(3,'before-disable');
    await street('restored-links',[1,1,1]);
    stable();
    assert.deepEqual(await list(),{active:[desk,cafe],hidden:[]});
    // The hidden list alone does not remove a package from this loader's active list.
    // Change only these two names in our fresh profile, retaining the stored ZIP.
    const disabled = {active:[cafe],hidden:[desk]};
    record('disable-intent',disabled);
    await read('(async()=>{const c=modUtils.getModLoadController();'+
      'await c.overwriteModIndexDBModList(["GERainCafe"]);'+
      'await c.overwriteModIndexDBHiddenModList(["GELostDesk"]);return true})()');
    assert.deepEqual(record('lists-written',await list()),disabled);
    await start('disabled');
    assert.deepEqual(record('lists-booted',await list()),disabled);
    await loaded('disabled',[cafe]);
    await restore(3,'disabled');
    await street('disabled-links',[1,0,1]);
  }
  try {
    record('source',{mode,source,game:expectedGame});
    await start('clean');
    assert.equal(await read('(async()=>!(await idb.getSaveDetails()).length && !("geLostDesk" in V))()'),true);
    const guards = await read('(()=>{const p=SugarCube.Story.get("High Street").text;return {travel:p.includes("<<cliff>>"),stress:p.includes("$stress gte $stressmax and !$possessed"),restricted:p.includes("<<passoutstreet>>"),collision:/geLostDesk|GE Lost Desk|ge-lost-door/.test(p)}})()');
    assert.deepEqual(record('native',guards),{travel:true,stress:true,restricted:true,collision:false});
    await install(packages[0],[]);
    if(both) await install(packages[1],[desk]);
    await start(mode);
    await loaded(mode,both?[desk,cafe]:[desk]);
    await game.begin();
    await read('(()=>{V.eventskip=1;SugarCube.Engine.play("High Street");return true})()');
    await delay(500);
    await street('first-links',[1,1,Number(both)]);
    if (both) await coexistence();
    else await endings();
    stable();
    await game.browser.assertBound();
    record('summary',{mode,source:source.sha256,game:expectedGame,zips:packages.slice(0,both?2:1).map(p=>p.hash),
      endings:both?['hold']:['right','left','hold'],restored:both?[3]:[1,2]});
  } catch(e) {
    record('failure',{code:e.code??'unknown',observed:game.host ? await state().catch(()=>null) : null,
      links:game.host ? await read('document.querySelectorAll(\'a[data-passage="Cliff Street"]\').length').catch(()=>null) : null});
    throw e;
  } finally { await game.stop(); }
}
main().catch(e=>{console.error(e);process.exitCode=1;});
