'use strict';
// Only the two project-owned examples and a small synthetic passage event surface.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { start } = require('../../scripts/lib/pc-session.cjs');
const { ChromeHost } = require('../../scripts/lib/chrome-host.cjs');
const { visitStreet, classify } = require('./cafe/mod/street-check.cjs');

const chrome = process.env.GE_CREATOR_CHROME;
const options = { skip: !chrome && 'Set GE_CREATOR_CHROME to an isolated test browser executable' };
const sample = name => path.join(__dirname, 'lost-found', name);

async function launch(t, setup, port) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ge-neutral-'));
  let browser, page;
  t.after(async () => {
    page?.close();
    await browser?.stop();
    fs.rmSync(dir, { recursive: true, force: true });
  });
  browser = await start({ chrome, port, mode: 'headless', out: path.join(dir,'owned'), ...setup(dir) });
  page = await new ChromeHost(browser.record.target).open();
  return page;
}

const click = (page, selector) => page.evaluate(`(() => {
  const element = document.querySelector(${JSON.stringify(selector)});
  if (!element?.getClientRects().length || element.disabled) throw Error('Control unavailable');
  element.click();
  return true;
})()`);

test('desk preview permits different clue orders, three outcomes and a fresh start', options, async t => {
  const page = await launch(t, dir => {
    const resources = path.join(dir, 'resources.json');
    fs.writeFileSync(resources, JSON.stringify({ schemaVersion: 1,
      resources: ['desk.js','desk.css'].map(name => ({urlPath:'/'+name, file:sample(name)})) }));
    return { file: sample('index.html'), resources };
  }, '19346');
  const act = name => click(page, '[data-action="' + name + '"]');
  for (const [key, phrase] of [['left','拿错的伞'],['right','补过的翅膀'],['hold','明早再来']]) {
    assert.equal(await page.evaluate('document.querySelectorAll("#ge-lost-desk button").length'), 6);
    if (key !== 'hold') {
      for (const clue of key === 'left' ? ['left','ask'] : ['ask','right','left']) await act(clue);
      assert.match(await page.evaluate('document.querySelector("#ge-lost-desk").innerText'), /缝了一片翅膀/);
    }
    await act('give-' + key);
    assert.equal(await page.evaluate('document.querySelector("[data-outcome] h3").textContent'), phrase);
    assert.equal(await page.evaluate('document.querySelectorAll("#ge-lost-desk button").length'), 0);
    await click(page, '#ge-replay');
    assert.equal(await page.evaluate('document.querySelectorAll("[aria-live] p").length'), 0);
  }
});

// The host supplies only the event, a native travel anchor, story existence and a test store.
// Real project scripts register their own listeners. No game loader, time engine or save system.
function neutralStreet() {
  const listeners = new Map();
  window.$ = () => ({
    on: (key, fn) => listeners.set(key, fn),
    off: key => listeners.delete(key)
  });
  window.Time = { pass() {}, date: { timeStamp: 86400 }, hour: 18, minute: 30 };
  window.V = {};
  window.SugarCube = {
    Story: { has: () => true },
    State: { variables: {}, passage: '' },
    Wikifier: function (root) {
      const link = document.createElement('a');
      link.textContent = 'fixture';
      root.append(link);
    },
    Engine: {
      play(title) {
        SugarCube.State.passage = title;
        const content = document.createElement('div');
        content.className = 'passage';
        const travel = '<a data-passage="Cliff Street">exit</a>';
        if (title === 'GE Lost Desk') content.innerHTML = '<div id="ge-lost-desk"></div>';
        else if (!['absent','late'].includes(window.scenario)) content.innerHTML = travel;
        for (const listener of listeners.values()) listener({ passage: { title }, content });
        if (window.scenario === 'late') content.innerHTML = travel;
        if (window.scenario === 'removed') content.querySelector('#ge-rain-door')?.remove();
        document.querySelector('#passages').replaceChildren(content);
      }
    }
  };
  window.listenerCount = () => listeners.size;
}

test('street diagnostics distinguish missing anchors from late travel and removed doors, and visits preserve the desk case', options, async t => {
  const page = await launch(t, dir => {
    const file = path.join(dir,'event.html');
    const street = fs.readFileSync(path.join(__dirname,'cafe/mod/street.js'),'utf8');
    const desk = fs.readFileSync(sample('desk.js'),'utf8');
    fs.writeFileSync(file, '<!doctype html><meta charset="utf-8"><div id="passages"></div><script>(' +
      neutralStreet.toString() + ')();</script><script>' + street + '</script><script>' + desk + '</script>');
    return { file };
  }, '19347');
  const read = expr => page.evaluate(expr);
  for (const [hour, minute, day, expected] of [
    [18,30,null,'现在可接单'],
    [18,40,1,'今晚已打烊，明早 06:00 可看回信，明晚 18:00 再接单'],
    [20,51,null,'已错过末单，明晚 18:00 再来'],
    [5,59,0,'今晚 18:00 开始接单 · 早上 06:00 可看回信'],
    [6,0,0,'今晚 18:00 开始接单 · 可进店看回信']
  ]) {
    await read('Object.assign(Time,' + JSON.stringify({hour,minute}) + ') && true');
    await read(day === null ? 'delete SugarCube.State.variables.geRainCafe' : 'SugarCube.State.variables.geRainCafe={day:' + day + '}');
    await read('SugarCube.Engine.play("High Street")');
    const sign = await read('document.querySelector("#ge-rain-door small:last-child").textContent');
    assert.equal(sign, expected);
  }
  await read('delete SugarCube.State.variables.geRainCafe');
  for (const [scenario, reason] of [['absent','travel-anchor-absent'],['late','travel-anchor-appeared-late'],
    ['removed','door-changed-after-render'],['normal','visible']]) {
    await read('window.scenario=' + JSON.stringify(scenario));
    await read('Object.assign(V,{stressmax:100,stress:' + (scenario === 'absent' ? 100 : 20) + '})');
    const trace = await read('(' + visitStreet.toString() + ')(0)');
    assert.equal(classify(trace), reason);
    assert.deepEqual(trace.before, { stressLimit: scenario === 'absent', daylightRestriction: null });
    assert.deepEqual(trace.events[0].gates, trace.before);
    assert.equal(await read('listenerCount()'), 2);
    assert.equal(await read('document.querySelectorAll("#ge-lost-door").length'), ['absent','late'].includes(scenario) ? 0 : 1);
  }
  const enter = () => read('SugarCube.Engine.play("GE Lost Desk")');
  await enter();
  await click(page, '[data-action="ask"]');
  const state = await read('SugarCube.State.variables');
  assert.deepEqual(state, { geLostDesk: { seen: ['ask'], result: null } });
  await read('SugarCube.Engine.play("High Street")');
  await enter();
  assert.equal(await read('document.querySelector("[data-action=ask]") === null'), true);
  await read('!!(window.oldButton = document.querySelector("[data-action=give-left]"))');
  await click(page, '[data-action="give-right"]');
  await read('window.oldButton.click()');
  await enter();
  assert.equal(await read('document.querySelector("section").dataset.outcome'), 'right');
  await read('SugarCube.State.variables=' + JSON.stringify(state));
  await enter();
  await click(page, '[data-action="give-hold"]');
  assert.equal(await read('SugarCube.State.variables.geLostDesk.result'), 'hold');
  await read('SugarCube.State.variables=' + JSON.stringify(state));
  await enter();
  await read('SugarCube.State.variables.geLostDesk={seen:["unknown"],result:null}');
  await click(page, '[data-action="give-left"]');
  await enter();
  assert.match(await read('document.querySelector("#ge-lost-desk").innerText'), /原记录已保留/);
  assert.deepEqual(await read('SugarCube.State.variables.geLostDesk.seen'), ['unknown']);
});
