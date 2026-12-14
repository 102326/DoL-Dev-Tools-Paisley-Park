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
  const launch = name => start({
    chrome, file: path.resolve(__dirname,'../examples/creator/cafe.html'),
    port: '19343', mode: 'headless', out: path.join(dir,name)
  });
  let owned = await launch('owned');
  let page, fixture;
  try {
    const { target } = owned.record;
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
    await click('#signPreview summary');
    for (const [id, expected] of [['late','错过末单'],['closed','今晚已打烊'],['morning','可进店看回信'],['open','现在可接单']]) {
      await click('[data-sign="'+id+'"]');
      assert.match(await read('document.getElementById("newSign").textContent'),new RegExp(expected));
      assert.equal(await text(),'');
    }
    await click('#signPreview summary');
    await click('#week summary');
    assert.match(await read('document.getElementById("week").innerText'),/£63[\s\S]*£21[\s\S]*£42/);
    assert.equal(await text(),'');
    await click('#rush');
    assert.equal(await read('document.querySelector("#profit").textContent'),'9 枚');
    await click('#stay');
    assert.equal(await read('document.querySelector("#profit").textContent'),'3 枚');
    assert.equal(await read('document.querySelector("#save").disabled'),true);
    await type('keep','保留纸袋');
    const demo = await text();
    assert.doesNotMatch(demo,/£42|空椅子/);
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
    assert.equal(await read('document.getElementById("nextRound").disabled'),false);
    assert.equal(await text(),game);
    // Use the browser's file input and actual downloads. Never extract decisions from old text.
    const openNote = async file => {
      const { root } = await fixture.send('DOM.getDocument');
      const { nodeId } = await fixture.send('DOM.querySelector',{nodeId:root.nodeId,selector:'#importNote'});
      await fixture.send('DOM.setFileInputFiles',{nodeId,files:[file]});
      for (let i=0;i<60;i++) {
        if (await read('!document.getElementById("before").readOnly && !!document.getElementById("loadStatus").textContent')) break;
        await delay(50);
      }
    };
    await mode('review');
    assert.equal(await read('document.getElementById("work").value'),'');
    const invalid = path.join(dir,'invalid.txt');
    fs.writeFileSync(invalid,Buffer.from([0xff,0x00]));
    await openNote(invalid);
    assert.match(await read('document.getElementById("loadStatus").textContent'),/没有读到/);
    assert.equal(await text(),'');
    const boundary = path.join(dir,'boundary.txt');
    fs.writeFileSync(boundary,'x'.repeat(4*1024*1024-3),'utf8');
    await openNote(boundary);
    assert.equal(await read('document.documentElement.scrollWidth <= innerWidth'), true);
    assert.equal(await read('document.querySelector("#record").textContent.length'),4*1024*1024-3);
    assert.equal(await read('document.getElementById("save").disabled'),false);
    await type('idea','继续');
    assert.equal(await read('document.getElementById("save").disabled'),true);
    assert.equal(await read('document.getElementById("nextRound").disabled'),true);
    assert.equal(await read('document.getElementById("select").disabled'),false);
    assert.match(await read('document.getElementById("share").textContent'),/4 MB/);
    await type('idea','');
    await type('before','');
    await openNote(path.join(downloads,saved[0]));
    assert.equal(await read('document.getElementById("before").value'),game);
    assert.equal(await read('document.getElementById("importNote").disabled'),true);
    assert.equal(await text(),game);
    assert.equal(await read('document.getElementById("nextRound").disabled'),true);
    await type('work','测试作品 0.1.2');
    await type('scene','门口能看到打烊时间');
    assert.doesNotMatch(await text(),/我的打算/);
    await click('.choices button:nth-child(4)');
    assert.match(await text(),/撤回这次改动/);
    await click('.choices button:nth-child(4)');
    assert.doesNotMatch(await text(),/撤回这次改动/);
    await click('.choices button:nth-child(3)');
    await click('.choices button:nth-child(2)');
    await type('idea','来信再明显一点');
    const review = await text();
    assert.ok(review.startsWith(game+'\n\n'));
    assert.match(review,/测试作品 0\.1\.2[\s\S]*门口能看到打烊时间[\s\S]*我的打算\n再改一处[\s\S]*来信再明显一点/);
    assert.doesNotMatch(review,/先放一放|保留这版|第一封信/);
    assert.equal(await read('document.querySelector("#record strong")===null'),true);
    await mode('game');
    assert.equal(await read('document.getElementById("nextRound").disabled'),true);
    assert.equal(await text(),game);
    await mode('review');
    assert.equal(await text(),review);
    await click('#save');
    let next;
    for(let i=0;i<60&&!next;i++) {
      await delay(50);
      next=fs.readdirSync(downloads).find(f=>/^DoL-review-\d+\.txt$/.test(f));
    }
    assert.ok(next);
    assert.equal(fs.readFileSync(path.join(downloads,next),'utf8'),'\uFEFF'+review);
    assert.equal(fs.readFileSync(path.join(downloads,saved[0]),'utf8'),'\uFEFF'+game);
    await type('before','');
    assert.equal(await text(),'');
    assert.equal(await read('document.getElementById("save").disabled'),true);
    await type('before','原话：暂时别改收益');
    assert.match(await text(),/^原话：暂时别改收益/);
    await type('before','');
    assert.equal(await read('document.getElementById("importNote").disabled'),true);
    await fixture.send('Emulation.clearDeviceMetricsOverride');
    fixture.close();
    page.close();
    await owned.stop();
    owned = null;
    owned = await launch('reopen');
    const reopened = owned.record.target;
    page = await new ChromeHost(reopened).open();
    fixture = await connect(reopened.endpoint, 10000, undefined, reopened.targetId);
    await mode('review');
    assert.equal(await read('document.getElementById("before").value'),'');
    await mode('idea');
    await type('keep','自己的作品');
    const original = await text();
    await click('#nextRound');
    assert.equal(await text(),original);
    await type('before','');
    await openNote(path.join(downloads,next));
    assert.equal(await read('document.getElementById("before").value'),review);
    assert.equal(await text(),review);
    await type('scene','终版复核');
    assert.equal((await text()).split('我的打算').length,2);
    assert.ok((await text()).startsWith(review+'\n\n'));
    await click('.choices button:first-child');
    const second = await text();
    await click('#nextRound');
    assert.equal(await text(),second);
    assert.equal(await read('document.querySelectorAll(".choices [aria-pressed=true]").length'),0);
    assert.equal(await read('document.getElementById("scene").value'),'');
    await type('idea','第三轮');
    assert.equal((await text()).split('终版复核').length,2);
    assert.ok((await text()).startsWith(second+'\n\n'));
    await mode('idea');
    assert.equal(await text(),original);
    assert.equal(await read('document.documentElement.scrollWidth <= innerWidth'),true);
  } finally {
    fixture?.close();
    page?.close();
    await owned?.stop();
  }
  fs.rmSync(dir,{recursive:true});
});
