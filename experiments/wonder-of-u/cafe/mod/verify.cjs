// Explicit opt-in only. Fresh Chrome profile, optionally upgraded from the reviewed 0.1.0 package.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { setTimeout: delay } = require('node:timers/promises');
const pc = require('../../../../scripts/lib/pc-session.cjs');
const { ChromeHost } = require('../../../../scripts/lib/chrome-host.cjs');
const { snapshot: sourceSnapshot, targetIdentity } = require('../../../../scripts/lib/dev-receipt-store.cjs');
const root = fs.realpathSync(path.resolve(__dirname,'../../../..'));
const files = ['boot.json','cafe.css','cafe.twee','street.js'];
const streetWeek = process.argv[3] === '--street-week';
const week = streetWeek || process.argv[3] === '--week';
const { visitStreet, classify } = require('./street-check.cjs');
const studyFiles = week ? ['week.cjs','week-recipe.cjs','../../playtest.cjs',
  '../../../../scripts/dol-dev.cjs','../../../../scripts/lib/game-project-provider.cjs',
  '../../../../scripts/lib/game-goal.cjs','../../../../scripts/lib/game-runtime.cjs'] : [];
const inputs = () => sourceSnapshot(root, [...files,'build.py','verify.cjs','street-check.cjs',...studyFiles].map(name =>
  path.relative(root,path.join(__dirname,name)).split(path.sep).join('/')));
const legacyHash = 'd0b98a38c1fbd76e41a4a1fb87fb37108a2aa1a2d1a63d5f838ee0d235caabf7';
const boot = require('./boot.json');
const { GE_CAFE_GAME: file, GE_CAFE_CHROME: chrome } = process.env;
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const expectedGame = '0e804505ee6829170936922efce86669387ea17522cd1a3c89c9058edde4e6f8';
const sha = name => digest(fs.readFileSync(path.join(__dirname, name),'utf8').replaceAll('\r\n','\n'));
function artifact(filename, legacy=false) {
  const zip = fs.readFileSync(filename);
  if (legacy) assert.equal(digest(zip),legacyHash,'Use the original 0.1.0 ZIP');
  const manifest = require('node:child_process').execFileSync('python', [
    path.resolve(root,'scripts/lib/dev-receipt-zip.py'), 'street.js'
  ], {input:zip,encoding:'utf8'});
  const { members } = JSON.parse(manifest);
  assert.deepEqual(members.map(row=>row.name),files);
  if (!legacy) assert.deepEqual(members.map(row=>row.sha256),files.map(sha));
  const member = name => members.find(row=>row.name===name).sha256;
  return {zip,version:legacy?'0.1.0':boot.version,js:member('street.js'),css:member('cafe.css')};
}

async function main() {
  const source = inputs();
  const candidate = artifact(process.argv[2]);
  assert.ok(process.argv.length <= 4,'Choose either --week or an upgrade ZIP');
  const legacy = !week && process.argv[3] ? artifact(process.argv[3],true) : null;
  assert.equal(digest(fs.readFileSync(file)), expectedGame);
  const base = path.resolve(__dirname,'../../../../artifacts');
  fs.mkdirSync(base,{recursive:true});
  const out = fs.mkdtempSync(path.join(base,'rain-cafe-'));
  console.log(out);
  const record = (name,data) => {
    fs.writeFileSync(path.join(out,name+'.json'), JSON.stringify(data,null,2), {flag:'wx'});
    console.log(name,data.cafe ?? (data.passage ? data.passage : data));
  };
  let host, browser;
  const read = expr => browser.evaluate(expr);
  const wait = async expr => {
    const deadline = Date.now()+60000;
    do {
      if (await read(expr) === true) return;
      await delay(200);
    } while(Date.now()<deadline);
    throw Error('Not ready: '+expr);
  };
  async function start(name, previous) {
    host = await pc.start({file,chrome,port:'19486',mode:'headless',out:path.join(out,name),'resume-from':previous?.hostFile});
    browser = await new ChromeHost(host.record.target,{timeoutMs:10000}).open();
    if(previous) {
      assert.equal(host.record.target.profileId,previous.record.target.profileId);
      assert.notEqual(host.record.target.document.uniqueContextId,previous.record.target.document.uniqueContextId);
    }
    assert.equal(JSON.parse(fs.readFileSync(path.join(out,name,'resources.json'))).inventory[0].sha256,expectedGame);
    await wait("window.SugarCube?.State?.passage==='Start' && document.querySelector('#settingsStart')!==null");
    await delay(500);
  }
  async function stop() {
    browser?.close();
    if (host) {const running=host; host=null; await running.stop();}
  }
  const snapshot = () => read(`({
    passage:SugarCube.State.passage, location:V.location, time:Time.date.timeStamp,
    hour:Time.hour, minute:Time.minute, money:V.money, cafe:V.geRainCafe??null,
    routes:[...document.querySelectorAll('.ge-rain-choice a')].map(a=>a.parentNode.dataset.route),
    sign:document.querySelector('#ge-rain-door small:last-child')?.innerText,
    door:document.querySelectorAll('#ge-rain-door a').length,
    story:document.querySelector('.ge-rain-closed')?.innerText,
    letter:document.querySelector('.ge-rain-letter')?.innerText,
    text:document.querySelector('.ge-rain')?.innerText,errors:[...document.querySelectorAll('#passages .error')].map(e=>e.textContent.slice(0,120))
  })`);
  async function click(selector, text) {
    const ok=await read(`(()=>{const hits=[...document.querySelectorAll(${JSON.stringify(selector)})].filter(a=>a.getClientRects().length && (!${JSON.stringify(text)} || a.textContent.trim()===${JSON.stringify(text)}));
      if(hits.length!==1)return hits.length;hits[0].click();return true})()`);
    assert.equal(ok,true,'Expected one visible control: '+selector+' '+(text??'')+' got '+ok);
    await delay(500);
  }
  async function install(pkg, upgrade=false) {
    const {zip,version,js,css} = pkg;
    const label = upgrade?'upgrade':'initial';
    assert.equal(inputs().sha256,source.sha256);
    record(label+'-intent',{game:expectedGame,zip:digest(zip),version,target:targetIdentity(host.record.target)});
    const installed = await read(`(async()=>{
      const c=modUtils.getModLoadController(), bytes='${zip.toString('base64')}';
      const names=await c.listModIndexDB(), saves=await idb.getSaveDetails();
      if((await c.loadHiddenModList()).length) return false;
      if(${upgrade}){
        if(names.length!==1 || names[0]!=='GERainCafe' ||
           modUtils.getModAndFromInfo('GERainCafe')?.mod?.version!=='0.1.0' ||
           !saves.some(s=>s.slot===1))return false;
      }else if(names.length || saves.length)return false;
      const info=await c.checkModZipFileIndexDB(bytes);
      if(info?.name!=='GERainCafe'||info.version!==${JSON.stringify(version)})return String(info);
      await c.addModIndexDB(info.name,bytes);
      return await c.listModIndexDB();
    })()`);
    record(label+'-list',{installed});
    assert.deepEqual(installed,[boot.name]);
    const first=host;
    await stop();
    await start(upgrade?'upgraded':'play',first);
    const loaded=await read(`(async()=>{
      const info=modUtils.getModAndFromInfo('GERainCafe'),c=info?.mod?.cache;
      const hash=async items=>{if(items?.length!==1)return null;return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(items[0].content))),v=>v.toString(16).padStart(2,'0')).join('')};
      return {from:info?.from,version:info?.mod?.version,js:await hash(c?.scriptFileItems?.items),css:await hash(c?.styleFileItems?.items),
        shop:SugarCube.Story.has('GE Rain Cafe'),widget:SugarCube.Macro.has('geRainClose')};
    })()`);
    record(label+'-loaded',{...loaded,target:targetIdentity(host.record.target)});
    assert.deepEqual(loaded,{from:'IndexDB',version,js,css,shop:true,widget:true});
    await click('a,button','进入游戏');
  }
  async function restore(opening=false) {
    // DoL caches slot details per document. Refresh just like opening the load menu.
    const slot = await read(`(async()=>{
      const details=(await idb.getSaveDetails()).filter(s=>s.slot===1);
      return details.length===1 && details[0].data.title==='Rain Cafe QA';
    })()`);
    assert.equal(slot,true,'Expected the isolated playtest slot');
    await read('idb.loadState(1)');
    await wait(opening ? "SugarCube.State.passage==='GE Rain Cafe' && !V.geRainCafe" :
      "SugarCube.State.passage==='GE Rain Cafe' && V.geRainCafe?.route==='stay'");
    await delay(500);
    return snapshot();
  }
  try {
    record('source',source);
    await start('install');
    await install(legacy??candidate);
    await click('#passages a,#passages button','开始游戏！');
    await wait("SugarCube.State.passage==='Start2'");
    await click('a[data-passage="Orphanage Intro"]');
    await click('a[data-passage="Bedroom"]');
    await wait("SugarCube.State.passage==='Bedroom'");
    // Stage each visit with the game clock and explicit travel. No player save or existing profile is used.
    let visitNumber = 0;
    async function visit(minutes, expectedSign) {
      assert.ok(Number.isSafeInteger(minutes) && minutes >= 0);
      if (streetWeek) {
        const trace = await read('(' + visitStreet.toString() + ')(' + minutes + ')');
        const result = classify(trace);
        record('street-' + (++visitNumber), { result, trace, minutes, target: targetIdentity(host.record.target) });
        assert.equal(result, 'visible', 'Inspect street-' + visitNumber + '.json before continuing');
      } else {
        await read(`(()=>{Time.pass(${minutes}*60);V.eventskip=1;SugarCube.Engine.play('High Street');return true})()`);
        await delay(500);
      }
      const street=await snapshot();
      assert.equal(street.passage,'High Street');
      assert.equal(street.door,1);
      assert.match(street.sign,expectedSign);
      signs.push({hour:street.hour,minute:street.minute,sign:street.sign});
      await click('#ge-rain-door a');
      const scene=await snapshot();
      assert.equal(scene.passage,'GE Rain Cafe');
      assert.deepEqual(scene.errors,[]);
      return scene;
    }
    // The week compares results inside the shop. Street events may legitimately hide
    // the door. The separate street study stops on its first missing entrance.
    async function stageShop(minutes) {
      assert.ok(minutes===750 || minutes===680);
      const previous=await snapshot();
      assert.equal(previous.passage,'GE Rain Cafe');
      let scene;
      if (streetWeek && minutes === 750) {
        scene = await visit(minutes, /现在可接单/);
      } else {
        await read(`(()=>{Time.pass(${minutes}*60);SugarCube.Engine.play('GE Rain Cafe');return true})()`);
        await delay(500);
        scene = await snapshot();
      }
      assert.equal(scene.passage,'GE Rain Cafe');
      assert.deepEqual(scene.errors,[]);
      assert.equal(scene.time,previous.time+minutes*60);
      assert.deepEqual(scene.cafe,previous.cafe);
      return scene;
    }
    const signs=[];
    const now=await snapshot();
    const startScene=await visit(18*60+30-now.hour*60-now.minute,legacy?/^接单 18:00–20:50$/:/现在可接单/);
    record('opening',startScene);
    assert.deepEqual(startScene.routes,['rush','stay']);
    function checkSale(before, after, route, cups) {
      assert.deepEqual(after.errors,[]);
      assert.equal(after.time-before.time,600);
      assert.equal(after.money-before.money,cups*300);
      assert.deepEqual(after.cafe,{
        shifts:(before.cafe?.shifts??0)+1, cups:(before.cafe?.cups??0)+cups,
        net:(before.cafe?.net??0)+cups*3,day:Math.floor(before.time/86400),route
      });
      assert.deepEqual(after.routes,[]);
      assert.match(after.text,route==='stay'?/泛黄的老照片/:/攥着热咖啡/);
      assert.match(after.text,new RegExp('净赚 £'+cups*3));
      assert.doesNotMatch(after.text,/木框|蓝笔/);
    }
    if(week) {
      const recipeSha256=digest(fs.readFileSync(require.resolve('./week-recipe.cjs')));
      const verifyInputs=()=>assert.equal(inputs().sha256,source.sha256);
      const totals=await require('./week.cjs').study({host,root,out,read,opening:startScene,stageShop,restore,
        checkSale,snapshot,record,recipeSha256,verifyInputs});
      await browser.assertBound();
      record('summary',{access:streetWeek?'street-evenings':'in-shop',totals,recipeSha256,version:boot.version,zip:digest(candidate.zip),
        source:source.sha256,game:expectedGame,target:targetIdentity(host.record.target)});
      return;
    }
    await click('[data-route="stay"] a');
    const stay=await snapshot();
    record('stay',stay);
    checkSale(startScene,stay,'stay',1);
    assert.equal(await read("(async()=>!(await idb.getItem(1)))()"),true);
    assert.equal(await read("idb.saveState(1,'Rain Cafe QA')"),true);
    if(legacy) {
      await install(candidate,true);
      const migrated=await restore();
      record('upgraded-save',migrated);
      assert.deepEqual(migrated,stay);
    }
    await click('.ge-rain footer a');
    const back=await snapshot();
    assert.equal(back.passage,'High Street');
    assert.equal(back.money,stay.money);
    const same=await visit(0,/今晚已打烊/);
    assert.deepEqual(same.cafe,stay.cafe);
    assert.equal(same.money,stay.money);
    assert.deepEqual(same.routes,[]);
    const beforeDawn=await visit((24+6)*60-1-same.hour*60-same.minute,/早上 06:00 可看回信/);
    assert.doesNotMatch(beforeDawn.text,/木框|蓝笔/);
    const morning=await visit(1,/可进店看回信/);
    record('morning',morning);
    assert.equal(morning.hour,6);
    assert.deepEqual(morning.routes,[]);
    assert.match(morning.text,/木框/);
    assert.doesNotMatch(morning.text,/蓝笔/);
    const next=await visit(14*60+50,/现在可接单/);
    assert.deepEqual(next.routes,['rush','stay']);
    await click('[data-route="rush"] a');
    const rush=await snapshot();
    record('rush',rush);
    checkSale(next,rush,'rush',3);
    const timetable=await visit(9*60,/可进店看回信/);
    record('timetable',timetable);
    assert.match(timetable.text,/蓝笔/);
    assert.doesNotMatch(timetable.text,/木框/);
    const restored=await restore();
    record('restored',restored);
    assert.deepEqual(restored,stay);
    const late=await visit(24*60+131,/已错过末单/);
    assert.equal(late.hour,20);
    assert.equal(late.minute,51);
    assert.deepEqual(late.routes,[]);
    assert.match(late.text,/18:00/);
    assert.equal(inputs().sha256,source.sha256);
    record('signs',signs);
    record('summary',{upgrade:!!legacy,version:boot.version,zip:digest(candidate.zip),sameNightGuard:true,dawn:true,twoRoutes:true,slotRestored:true});
  } catch(e) {
    if(browser && host) record('failure',await snapshot().catch(()=>({observation:'unavailable'})));
    throw e;
  } finally { await stop(); }
}
main().catch(e=>{console.error(e);process.exitCode=1;});
