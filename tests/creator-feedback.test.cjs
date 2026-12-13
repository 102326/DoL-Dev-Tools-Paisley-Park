'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { setTimeout: delay } = require('node:timers/promises');
const { start } = require('../scripts/lib/pc-session.cjs');
const { ChromeHost } = require('../scripts/lib/chrome-host.cjs');
const { connect } = require('../scripts/lib/cdp.cjs');

const chrome = process.env.GE_CREATOR_CHROME;
test('creator notes preserve drafts and export only the selected context', {
  skip: !chrome && 'Set GE_CREATOR_CHROME to an explicit browser executable'
}, async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'creator notes '));
  const downloads = path.join(dir, 'notes');
  fs.mkdirSync(downloads);
  const owned = await start({
    chrome, file: path.resolve(__dirname,'../examples/creator/cafe.html'),
    port: '19343', mode: 'headless', out: path.join(dir,'owned')
  });
  const { target } = owned.record;
  let page, fixture;
  try {
    page = await new ChromeHost(target).open();
    // Only this disposable browser. Keep the actual TXT out of the user's Downloads.
    fixture = await connect(target.endpoint, 10000, undefined, target.targetId);
    await fixture.send('Page.setDownloadBehavior', {behavior:'allow', downloadPath:downloads});
    await fixture.send('Emulation.setDeviceMetricsOverride', {
      width:360,height:780,deviceScaleFactor:1,mobile:true
    });
    const read = expr => page.evaluate(expr);
    const click = selector => read(`(() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      if (!el?.getClientRects().length || el.disabled) throw Error('unavailable');
      el.click(); return true;
    })()`);
    const type = (id,value) => read(`(() => {
      const el = document.getElementById(${JSON.stringify(id)});
      el.value = ${JSON.stringify(value)};
      el.dispatchEvent(new Event('input',{bubbles:true}));
      return true;
    })()`);
    const text = () => read('document.querySelector("#record").textContent');
    const mode = async name => {
      await click('[data-mode="'+name+'"]');
      assert.equal(await read('document.documentElement.scrollWidth <= innerWidth'),true);
    };

    await mode('demo');
    await click('#rush');
    assert.equal(await read('document.querySelector("#profit").textContent'),'9 枚');
    await click('#stay');
    assert.equal(await read('document.querySelector("#profit").textContent'),'3 枚');
    assert.equal(await read('document.querySelector("#save").disabled'),true);
    await type('keep','保留纸袋');
    const demo = await text();
    assert.match(demo,/不表示偏好.*接下外带单、坐下听她说/);
    await mode('idea');
    assert.equal(await text(),'');
    await type('keep','送出第一封信');
    assert.doesNotMatch(await text(),/咖啡店|纸袋|接下外带单/);
    await mode('game');
    await type('work','测试作品 0.1.1');
    await type('scene','看到开门时间了');
    await type('idea','保留 <strong>换行</strong>\n第二行');
    const game = await text();
    assert.match(game,/测试作品 0\.1\.1[\s\S]*看到开门时间了[\s\S]*<strong>换行<\/strong>\n第二行/);
    assert.doesNotMatch(game,/咖啡店|纸袋|第一封信/);
    assert.equal(await read('document.querySelector("#record strong")===null'),true);
    await click('#select');
    assert.equal(await read('getSelection().toString()'),game);
    await click('#save');
    for (let i=0; i<60 && !fs.readdirSync(downloads).some(f=>f.endsWith('.txt')); i++) await delay(100);
    const saved = fs.readdirSync(downloads);
    assert.equal(saved.length,1);
    assert.match(saved[0],/^DoL-game-\d+\.txt$/);
    assert.equal(fs.readFileSync(path.join(downloads,saved[0]),'utf8'),'\uFEFF'+game);
    await mode('demo');
    assert.equal(await text(),demo);
    await mode('idea');
    assert.match(await text(),/送出第一封信/);
    await mode('game');
    assert.equal(await text(),game);
    await fixture.send('Emulation.clearDeviceMetricsOverride');
    assert.equal(await read('document.documentElement.scrollWidth <= innerWidth'),true);
  } finally {
    fixture?.close();
    page?.close();
    await owned.stop();
  }
  fs.rmSync(dir,{recursive:true});
});
