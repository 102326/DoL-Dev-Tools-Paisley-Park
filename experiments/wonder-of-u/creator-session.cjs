// For these two opt-in creator studies only. Always start fresh and resume only this run's host.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { setTimeout: delay } = require('node:timers/promises');
const pc = require('../../scripts/lib/pc-session.cjs');
const { ChromeHost } = require('../../scripts/lib/chrome-host.cjs');
const expectedGame = '0e804505ee6829170936922efce86669387ea17522cd1a3c89c9058edde4e6f8';

function session({file, chrome, port, out}) {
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
  async function start(name) {
    const previous = host;
    if (previous) await stop();
    host = await pc.start({file,chrome,port,mode:'headless',out:path.join(out,name),'resume-from':previous?.hostFile});
    browser = await new ChromeHost(host.record.target,{timeoutMs:10000}).open();
    if(previous) {
      assert.equal(host.record.target.profileId,previous.record.target.profileId);
      assert.notEqual(host.record.target.document.uniqueContextId,previous.record.target.document.uniqueContextId);
    }
    assert.equal(JSON.parse(fs.readFileSync(path.join(out,name,'resources.json'))).inventory[0].sha256,expectedGame);
    await ready(name);
  }
  async function ready(name) {
    await wait("window.SugarCube?.State?.passage==='Start' && document.querySelector('#settingsStart')!==null");
    // On this pinned build the start screen alone doesn't prove the loader
    // acknowledged storyready. Never change its counters or disable safe mode.
    const flags = '({auto:localStorage.getItem("ModLoadSwitch_safeModeAutoOn")!==null,'+
      'forced:localStorage.getItem("ModLoadSwitch_safeModeForceOn")!==null,'+
      'count:localStorage.getItem("ModLoadSwitch_startBeginCount")})';
    const first = await read(flags);
    fs.writeFileSync(path.join(out,name,'loader-start.json'),JSON.stringify(first),{flag:'wx'});
    assert.ok(!first.auto && !first.forced,'ModLoaderGui safe mode active, preserve this test profile');
    await wait('localStorage.getItem("ModLoadSwitch_startBeginCount")==="0"');
    await delay(500);
    const final = await read(flags);
    fs.writeFileSync(path.join(out,name,'loader-ready.json'),JSON.stringify(final),{flag:'wx'});
    assert.deepEqual(final,{auto:false,forced:false,count:'0'});
  }
  async function stop() {
    browser?.close();
    if (host) {const running=host; host=null; await running.stop();}
  }
  async function click(selector, text) {
    const ok=await read(`(()=>{const hits=[...document.querySelectorAll(${JSON.stringify(selector)})].filter(a=>a.getClientRects().length && (!${JSON.stringify(text)} || a.textContent.trim()===${JSON.stringify(text)}));
      if(hits.length!==1)return hits.length;hits[0].click();return true})()`);
    assert.equal(ok,true,'Expected one visible control: '+selector+' '+(text??'')+' got '+ok);
    await delay(500);
  }
  async function begin() {
    await click('#passages a,#passages button','开始游戏！');
    await wait("SugarCube.State.passage==='Start2'");
    await click('a[data-passage="Orphanage Intro"]');
    await click('a[data-passage="Bedroom"]');
    await wait("SugarCube.State.passage==='Bedroom'");
  }
  return { read, wait, click, start, stop, begin, get host(){ return host; }, get browser(){ return browser; } };
}
module.exports = { session, expectedGame };
