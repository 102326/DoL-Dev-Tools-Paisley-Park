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
  const node = () => ({
    isConnected: true, matches: () => false, closest: () => null, getAttribute: () => State.passage,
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
        if (mode === 'late') {
          if (tick === 600) { variables.money = 500; idle = false; }
          if (tick === 800) { replace(); idle = true; }
          if (tick === 1100) observer();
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
  for (const name of ['../private', 'x:y', 'NUL', 'CON', 'com1', 'a/b', 'bad.', 'a\\b']) {
    const r = run(['play','fixture','save','--target','chrome:PRIVATE','--name',name,'--test-environment','yes'],1);
    assert.match(r.stderr, /FIXTURE_NAME/);
    assert.doesNotMatch(r.stderr, /PRIVATE/);
  }
  for (const args of [['--target','chrome:PRIVATE'],
      ['--target','android:PRIVATE/org.game','--test-environment','yes','--target-id','different']]) {
    const r = run(['play','fixture','load','--name','test', ...args],1);
    assert.match(r.stderr, /FIXTURE_TARGET/);
    assert.doesNotMatch(r.stderr, /PRIVATE/);
  }
});
