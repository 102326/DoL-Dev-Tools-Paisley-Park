// Explicit opt-in only. Launch two isolated browser processes on one fresh profile.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { setTimeout: delay } = require('node:timers/promises');
const pc = require('../../../../scripts/lib/pc-session.cjs');
const { ChromeHost } = require('../../../../scripts/lib/chrome-host.cjs');
const boot = require('./boot.json');
const { GE_CAFE_GAME: file, GE_CAFE_CHROME: chrome } = process.env;
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const expectedGame = '0e804505ee6829170936922efce86669387ea17522cd1a3c89c9058edde4e6f8';
const sha = name => digest(fs.readFileSync(path.join(__dirname, name),'utf8').replaceAll('\r\n','\n'));
async function main() {
  assert.equal(digest(fs.readFileSync(file)), expectedGame);
  const zip = fs.readFileSync(process.argv[2]);
  // Refuse unrelated ZIPs before running any code from them.
  const manifest = require('node:child_process').execFileSync('python', [
    path.resolve(__dirname,'../../../../scripts/lib/dev-receipt-zip.py'), 'street.js'
  ], {input:zip,encoding:'utf8'});
  const files = ['boot.json','cafe.css','cafe.twee','street.js'];
  assert.deepEqual(JSON.parse(manifest).members.map(row=>[row.name,row.sha256]),
    files.map(name=>[name,sha(name)]));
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
    door:document.querySelectorAll('#ge-rain-door a').length,
    text:document.querySelector('.ge-rain')?.innerText,errors:[...document.querySelectorAll('#passages .error')].map(e=>e.textContent.slice(0,120))
  })`);
  async function click(selector, text) {
    const ok=await read(`(()=>{const hits=[...document.querySelectorAll(${JSON.stringify(selector)})].filter(a=>a.getClientRects().length && (!${JSON.stringify(text)} || a.textContent.trim()===${JSON.stringify(text)}));
      if(hits.length!==1)return hits.length;hits[0].click();return true})()`);
    assert.equal(ok,true,'Expected one visible control: '+selector+' '+(text??'')+' got '+ok);
    await delay(500);
  }
  try {
    await start('install');
    const installed = await read(`(async()=>{
      const c=modUtils.getModLoadController(), bytes='${zip.toString('base64')}';
      if((await c.listModIndexDB()).length || (await c.loadHiddenModList()).length || (await idb.getSaveDetails()).length) return false;
      const info=await c.checkModZipFileIndexDB(bytes);
      if(info?.name!=='GERainCafe'||info.version!==${JSON.stringify(boot.version)})return String(info);
      await c.addModIndexDB(info.name,bytes);
      return await c.listModIndexDB();
    })()`);
    record('input',{game:expectedGame,zip:digest(zip),installed});
    assert.deepEqual(installed,[boot.name]);
    const first=host;
    await stop();
    await start('play',first);
    const loaded=await read(`(async()=>{
      const info=modUtils.getModAndFromInfo('GERainCafe'),c=info?.mod?.cache;
      const hash=async items=>{if(items?.length!==1)return null;return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(items[0].content))),v=>v.toString(16).padStart(2,'0')).join('')};
      return {from:info?.from,version:info?.mod?.version,js:await hash(c?.scriptFileItems?.items),css:await hash(c?.styleFileItems?.items),
        shop:SugarCube.Story.has('GE Rain Cafe'),widget:SugarCube.Macro.has('geRainClose')};
    })()`);
    record('loaded',loaded);
    assert.deepEqual(loaded,{from:'IndexDB',version:boot.version,js:sha('street.js'),css:sha('cafe.css'),shop:true,widget:true});
    await click('a,button','进入游戏');
    await click('#passages a,#passages button','开始游戏！');
    await wait("SugarCube.State.passage==='Start2'");
    await click('a[data-passage="Orphanage Intro"]');
    await click('a[data-passage="Bedroom"]');
    await wait("SugarCube.State.passage==='Bedroom'");
    // Stage each visit with the game clock and explicit travel. No player save or existing profile is used.
    async function visit(minutes) {
      assert.equal(await read(`(()=>{if(${minutes}<0)return false;Time.pass(${minutes}*60);V.eventskip=1;SugarCube.Engine.play('High Street');return true})()`),true);
      await delay(500);
      const street=await snapshot();
      assert.equal(street.passage,'High Street');
      assert.equal(street.door,1);
      if(!street.cafe) console.log('street',await read("document.querySelector('#passages .passage').innerText.trim().slice(0,48)"));
      await click('#ge-rain-door a');
      const scene=await snapshot();
      assert.equal(scene.passage,'GE Rain Cafe');
      assert.deepEqual(scene.errors,[]);
      return scene;
    }
    const now=await snapshot();
    const startScene=await visit(18*60+30-now.hour*60-now.minute);
    record('opening',startScene);
    assert.deepEqual(startScene.routes,['rush','stay']);
    await click('[data-route="stay"] a');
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
    const stay=await snapshot();
    record('stay',stay);
    checkSale(startScene,stay,'stay',1);
    assert.equal(await read("(async()=>!(await idb.getItem(1)))()"),true);
    assert.equal(await read("idb.saveState(1,'Rain Cafe QA')"),true);
    await click('.ge-rain footer a');
    const back=await snapshot();
    assert.equal(back.passage,'High Street');
    assert.equal(back.money,stay.money);
    const same=await visit(0);
    assert.deepEqual(same.cafe,stay.cafe);
    assert.equal(same.money,stay.money);
    assert.deepEqual(same.routes,[]);
    const beforeDawn=await visit((24+6)*60-1-same.hour*60-same.minute);
    assert.doesNotMatch(beforeDawn.text,/木框|蓝笔/);
    const morning=await visit(1);
    record('morning',morning);
    assert.equal(morning.hour,6);
    assert.deepEqual(morning.routes,[]);
    assert.match(morning.text,/木框/);
    assert.doesNotMatch(morning.text,/蓝笔/);
    const next=await visit(14*60+50);
    assert.deepEqual(next.routes,['rush','stay']);
    await click('[data-route="rush"] a');
    const rush=await snapshot();
    record('rush',rush);
    checkSale(next,rush,'rush',3);
    const timetable=await visit(9*60);
    record('timetable',timetable);
    assert.match(timetable.text,/蓝笔/);
    assert.doesNotMatch(timetable.text,/木框/);
    await read("idb.loadState(1)");
    await wait("SugarCube.State.passage==='GE Rain Cafe'");
    await delay(500);
    const restored=await snapshot();
    record('restored',restored);
    assert.deepEqual(restored,stay);
    const late=await visit(24*60+131);
    assert.equal(late.hour,20);
    assert.equal(late.minute,51);
    assert.deepEqual(late.routes,[]);
    assert.match(late.text,/18:00/);
    record('summary',{sameNightGuard:true,dawn:true,twoRoutes:true,slotRestored:true});
  } catch(e) {
    if(browser && host) record('failure',await snapshot().catch(()=>null));
    throw e;
  } finally { await stop(); }
}
main().catch(e=>{console.error(e);process.exitCode=1;});
