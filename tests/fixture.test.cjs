'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { fixture } = require('../scripts/lib/browser/fixture.cjs');
const { run } = require('./owned-chrome.cjs');

// Drive the real page function with a deterministic clock. Never sleep or
// replace the native result with the state we expect to see.
function page(mode) {
  let tick = 0, idle = true, alarm, observer, frames = [], loads = 0, disconnected = false;
  const variables = { money: 500, location: 'home', timeStamp: 0 };
  const State = { passage: 'Home', variables };
  class Leaf {
    isConnected = true;
    firstChild = { nodeType: 3 };
    childNodes = [this.firstChild];
    matches() { return false; }
    closest() { return this.control ? this : null; }
  }
  const clock = new Leaf();
  const other = new Leaf();
  other.control = mode === 'button';
  const node = () => ({
    isConnected: true, matches: () => false, closest: () => null, getAttribute: () => State.passage,
    contains: el => el instanceof Leaf,
    getBoundingClientRect: () => ({ width: 400, height: mode === 'resize' ? 100 + Math.min(1000, tick) : 320 }),
  });
  let root = node();
  const replace = () => { root.isConnected = false; root = node(); };
  const sc = {
    version: '2.test', Story: { ifId: 'ifid', domId: 'story' },
    Config: { saves: { id: 'story', isAllowed: () => mode !== 'blocked' } },
    Engine: { isIdle: () => idle }, State,
    Save: {
      serialize: () => 'AA==',
      deserialize: () => {
        loads++;
        if (mode !== 'stale') replace();
        if (mode === 'late') variables.money = 123;
        if (mode === 'wrong') variables.money = 0;
        return { geFixture: mode === 'forged' ? 'another' : 'owned' };
      },
    },
  };
  const context = vm.createContext({
    Element: Leaf, Node: { TEXT_NODE: 3 },
    window: { SugarCube: sc, StartConfig: { version: 'fixture' } },
    document: { readyState: 'complete', querySelectorAll: () => [root] },
    getComputedStyle: () => ({ opacity: '1', visibility: 'visible' }),
    performance: { now: () => tick },
    requestAnimationFrame: callback => frames.push(callback),
    cancelAnimationFrame: () => { frames = []; },
    setTimeout: callback => { alarm = callback; return 1; },
    clearTimeout: () => { alarm = null; },
    MutationObserver: class {
      constructor(callback) { observer = callback; }
      observe() { disconnected = false; }
      disconnect() { disconnected = true; }
    },
  });
  const api = vm.runInContext('(' + fixture.toString() + ')', context);
  return {
    sc, api,
    get loads() { return loads; },
    async load() {
      const { scene: expected } = await api({ mode: 'inspect' });
      const promise = api({ mode: 'load', token: 'owned', expected, data: 'AA==' });
      await new Promise(resolve => setImmediate(resolve));
      for (tick = 100; tick < 2000 && frames.length; tick += 100) {
        if (['clock', 'button', 'progress', 'words', 'structural'].includes(mode) && tick > 100) {
          clock.textContent = '00:' + tick / 100;
          other.textContent = mode === 'progress' ? tick / 100 + '%' :
            mode === 'words' ? 'x'.repeat(tick / 100) : 'Option ' + tick;
          const records = [{ type: 'characterData', target: { parentElement: clock } }];
          if (mode === 'structural') {
            records.push({ type: 'childList', target: other, addedNodes: [{ nodeType: 1 }], removedNodes: [] });
          } else if (mode !== 'clock') {
            records.push({ type: 'characterData', target: { parentElement: other } });
          }
          observer(records);
        }
        if (mode === 'late') {
          if (tick === 600) { variables.money = 500; idle = false; }
          if (tick === 800) { replace(); idle = true; }
          if (tick === 1100) observer([{ type: 'attributes' }]);
        }
        frames.shift()();
      }
      if (alarm) alarm();
      const outcome = await promise;
      assert.ok(!alarm && !frames.length && (!observer || disconnected));
      return outcome;
    },
    get elapsed() { return tick - 100; },
  };
}

test('restore waits past a stable placeholder, replacement, busy engine and late DOM change', async () => {
  const p = page('late');
  const result = await p.load();
  assert.equal(result.status, 'loaded');
  assert.ok(p.elapsed >= 1500);
  assert.ok(result.quietMs >= 400);
  assert.equal(p.loads, 1);
});

test('recurring display text never masks control, progress, prose or structural churn in the same batch', async () => {
  const timer = page('clock');
  const loaded = await timer.load();
  assert.equal(loaded.status, 'loaded');
  assert.ok(timer.elapsed >= 700 && loaded.ignoredTicks > 0);
  for (const mode of ['button', 'progress', 'words', 'structural']) {
    const p = page(mode);
    assert.equal((await p.load()).status, 'unstable', mode);
    assert.equal(p.loads, 1);
  }
});

test('missing scene fields differ from invalid data and a zero balance', async () => {
  const p = page('normal');
  delete p.sc.State.variables.location;
  p.sc.State.variables.money = 0;
  const ready = await p.api({ mode: 'inspect' });
  assert.equal(ready.scene.location, null);
  assert.equal(ready.scene.money, 0);
  assert.equal((await p.load()).status, 'loaded');
  p.sc.State.variables.money = NaN;
  assert.equal((await p.api({ mode: 'inspect' })).status, 'busy');
});

test('idle engine and matching variables alone cannot settle a still resizing scene', async () => {
  const p = page('resize');
  assert.equal((await p.load()).status, 'loaded');
  assert.ok(p.elapsed >= 1400);
  assert.equal(p.loads, 1);
});

test('unchanged DOM, wrong state and wrong native metadata never confirm or replay a load', async () => {
  for (const [mode, status] of [['stale', 'unstable'], ['wrong', 'mismatch'], ['forged', 'unconfirmed']]) {
    const p = page(mode);
    assert.equal((await p.load()).status, status);
    assert.equal(p.loads, 1);
  }
});

test('unavailable, mismatched or disallowed native APIs never fall back to slot writes', async () => {
  const p = page('blocked');
  const { scene: expected } = await p.api({ mode: 'inspect' });
  assert.equal((await p.api({ mode: 'save', expected, token: 'test' })).status, 'refused');
  p.sc.version = 'different';
  assert.equal((await p.api({ mode: 'load', expected })).status, 'incompatible');
  assert.equal(p.loads, 0);
  delete p.sc.Save.deserialize;
  assert.equal((await p.api({ mode: 'inspect' })).status, 'unsupported');
});

test('fixture help and scope/path errors work without connecting or disclosing a target', () => {
  assert.match(run(['play','fixture','load','--help']).stdout, /--name NAME/);
  for (const opts of [
    ['--target', 'chrome:PRIVATE', '--test-environment', 'no'],
    ['--target', 'chrome:PRIVATE', '--target-id', 'another'],
    ['--target', 'android:PRIVATE/org.game', '--target-id', 'a'],
    ['--target', 'android:PRIVATE/org.game', '--target-id', 'a', '--test-environment', 'yes'],
  ]) {
    const r = run(['play', 'fixture', 'save', '--name', 'test', ...opts], 1);
    assert.match(r.stderr, opts.at(-1)==='yes' ? /TEST_APP_REQUIRED/ : /FIXTURE_TARGET/);
    assert.doesNotMatch(r.stderr, /PRIVATE/);
  }
  for (const name of ['../private', 'x:y', 'NUL', 'CON', 'com1', 'a/b', 'bad.', 'a\\b']) {
    const r = run(['play','fixture','save','--target','chrome:PRIVATE','--name',name,'--test-environment','yes'],1);
    assert.match(r.stderr, /FIXTURE_NAME/);
    assert.doesNotMatch(r.stderr, /PRIVATE/);
  }
  for (const args of [['--target','chrome:PRIVATE'],
      ['--target','android:PRIVATE/org.game','--test-environment','yes','--target-id','different']]) {
    const r = run(['play','fixture','load','--name','test', ...args],1);
    assert.match(r.stderr, args.length>2 ? /TEST_APP_REQUIRED/ : /FIXTURE_TARGET/);
    assert.doesNotMatch(r.stderr, /PRIVATE/);
  }
});
