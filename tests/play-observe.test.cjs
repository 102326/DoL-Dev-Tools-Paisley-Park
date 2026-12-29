const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const site = require('../scripts/lib/play-observe.cjs');

function fixture(t, variant = '') {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'dol-semantic-'));
  t.after(() => {
    assert.ok(path.resolve(directory).startsWith(path.resolve(os.tmpdir()) + path.sep));
    fs.rmSync(directory, { recursive: true, force: true });
  });
  const state = { passage: variant === 'unsupported' ? 'Hallways' : variant === 'already' ? 'Wardrobe' : 'Bedroom', turns: 12,
    variables: { timeStamp: 123456, location: variant === 'unsupported' ? 'school' : 'home' } };
  for (const name of ['money', 'wardrobe', 'worn']) Object.defineProperty(state.variables, name, variant.startsWith('scroll-') && name === 'money' ? { value: 500, writable: true } : { get() { throw Error('Private business state must not be read'); } });
  let forwarded = false, clicks = 0, released = 0, closed = false, hit = true, disabled = variant === 'scroll-disabled', scrolled = false, scrolls = 0;
  class Element {
    isConnected = true;
    tagName = 'A';
    getAttribute(name) { return name === 'href' ? null : name === 'aria-label' ? 'original decision'.repeat(variant === 'many' ? 20 : 1) : this === node ? 'Wardrobe' : variant === 'mismatch' ? 'Other' : state.passage; }
    querySelectorAll() { return variant === 'many' ? Array(70).fill(node) : variant === 'hidden' ? Array(520).fill(node) : [node]; }
    getClientRects() { return [this.getBoundingClientRect()]; }
    getBoundingClientRect() { return { left: 10, top: this === node && variant.startsWith('scroll-') && !scrolled ? 900 : 10, width: this === node && (variant === 'hidden' || variant === 'scroll-hidden') ? 0 : 80, height: 30 }; }
    matches() { return this === node && disabled; }
    closest(selector) { return this === node && selector.includes('#passages') ? root : null; }
    contains(n) { return n === this || this === root && n === node; }
    click() { clicks++; state.passage = 'Wardrobe'; state.turns++; root = new Element(); }
  }
  let root = new Element(); const node = new Element();
  const html = new Element();html.classList={contains:()=>false};html.children=[root];root.parentElement=html;root.children=[node];node.parentElement=root;
  const globals = { window: { SugarCube: { State: state } }, HTMLElement: Element, innerWidth: 400, innerHeight: 700,
    getComputedStyle: element => ({ display: 'block', visibility: 'visible', opacity: element === root && (variant === 'fade-in' || variant === 'scroll-ancestor-hidden' || variant === 'scroll-ancestor-fades' && scrolled) ? '0' : '1', pointerEvents: 'auto' }),
    document: {
      documentElement: html,
      querySelector: () => root,
      querySelectorAll: selector => selector === '#passages > .passage' ? [root] : selector === '.dgu-surface, [aria-modal="true"]' && variant === 'scroll-ambiguous-overlay' ? [new Element(),new Element()] : selector.startsWith('html > ') ? [node] : selector.includes('data-passage="Wardrobe"') ?
        (state.passage === 'Bedroom' ? variant === 'ambiguous' ? [node, node] : [node] : []) : [],
      elementFromPoint: () => hit && variant !== 'scroll-occluded' ? node : new Element(),
    } };
  const client = {
    isOpen: () => !closed, close() { closed = true; },
    evaluate: async expression => vm.runInNewContext(expression, globals),
    async send(method, params) {
      if (method === 'Runtime.evaluate') { client.bound = params.expression.includes('querySelectorAll') ? node : root; return { result: { objectId: 'bound-root' } }; }
      if (method === 'DOM.scrollIntoViewIfNeeded') { scrolls++;if(variant==='scroll-error')throw Error('Scroll failed');scrolled=true;if(variant==='scroll-scene')state.variables.location='town';return {}; }
      if (method === 'Runtime.releaseObject') { released++; return {}; }
      if (method !== 'Runtime.callFunctionOn') return {};
      if (params.functionDeclaration.includes('observedRoot')) {
        if (variant === 'overlay') hit = false;
        if (variant === 'disabled') disabled = true;
        if (variant === 'drift') state.variables.timeStamp++;
        if (variant === 'scroll-guard-scene') state.variables.location='town';
        if (variant === 'replace') root = new Element();
      }
      // CDP source attestation is a substitute here, not real native-browser proof.
      if(params.objectId==='fixture-native-click'&&params.functionDeclaration.includes('toString'))return {result:{value:'function click() { [native code] }'}};
      const args=(params.arguments||[]).map(a=>a.objectId==='fixture-native-click'?node.click:a.objectId==='passage-id'?client.passage:client.bound);
      const value = vm.runInNewContext(`(${params.functionDeclaration})`, globals).apply(client.bound,args);
      if(params.returnByValue===false && value===root) {
        if (variant==='absent-root') return {result:{value:null}};
        if (variant==='root-error') return {exceptionDetails:{},result:{objectId:'error-id'}};
        client.passage = root;
        return {result:{objectId:'passage-id'}};
      }
      if(params.returnByValue===false&&typeof value==='function')return {result:{type:'function',objectId:'fixture-native-click'}};
      if (variant === 'disconnect' && clicks) throw Error('Lost acknowledgement');
      return { result: { value } };
    },
  };
  const adb = async (...args) => {
    const cmd = args.join(' ');
    if (cmd === 'get-state') return Buffer.from('device');
    if (cmd === 'shell am get-current-user') return Buffer.from('0');
    if (cmd.startsWith('shell dumpsys package')) return Buffer.from('Package [com.example.game]\n versionName=1.0 versionCode=1\n User 0: installed=true');
    if (cmd === 'shell pidof com.example.game') return Buffer.from('123');
    if (cmd === 'shell cat /proc/net/unix') return Buffer.from('@webview_devtools_remote_123');
    if (cmd.includes('dumpsys activity')) return Buffer.from('mResumedActivity: ActivityRecord{ u0 com.example.game/.Main }');
    if (cmd.includes('dumpsys window displays')) return Buffer.from('mCurrentFocus=Window{ u0 com.example.game/.Main }');
    if (cmd === 'forward tcp:0 localabstract:webview_devtools_remote_123') { forwarded = true; return Buffer.from('55555'); }
    if (cmd === 'forward --list') return Buffer.from(forwarded ? 'test-device tcp:55555 localabstract:webview_devtools_remote_123\n' : '');
    if (cmd === 'forward --remove tcp:55555') forwarded = false;
    return Buffer.alloc(0);
  };
  return { options: { serial: 'test-device', package: 'com.example.game', out: path.join(directory, 'result'), testEnvironment: true },
    overrides: { adb, connect: async (_e,_t,onEvent) => { closed=false;return require('./fixtures/document-client.cjs')(client,onEvent) } },
    state, globals, stats: () => ({ clicks, released, forwarded, closed, ...(variant.startsWith('scroll-') ? {scrolls} : {}) }) };
}

test('private Gameplay narrative is bounded and excludes forms/save lists and input values',async t=>{
  const f=fixture(t);f.options.gameplay=true;
  const hidden={parentElement:{closest:()=>({})},get textContent(){throw Error('Forbidden context read')}};
  const parent={closest:()=>null};
  const texts=[hidden,{parentElement:parent,textContent:'A normal unexpected event.'},{parentElement:parent,textContent:'x'.repeat(3000)}];
  f.globals.document.createTreeWalker=()=>({nextNode:()=>texts.shift()||null});
  const r=await site.observe(f.options,f.overrides);assert.equal(r.status,'observed');assert.equal(r.gameplay.narrative.length,2048);assert.equal(r.gameplay.narrativeTruncated,true);assert.match(r.gameplay.narrative,/normal unexpected event/);assert.equal(f.stats().clicks,0);
});

test('SugarCube whitespace does not consume narrative context while traversal remains finite',async t=>{
  const f=fixture(t);f.options.gameplay=true;
  const parent={closest:()=>null};let reads=0;
  let texts=[...Array.from({length:600},()=>({parentElement:parent,textContent:' \n\t '})),{parentElement:parent,textContent:'Continue through the orphanage.'}];
  f.globals.document.createTreeWalker=()=>({nextNode:()=>{reads++;return texts.shift()||null}});
  const first=await site.observe(f.options,f.overrides);
  assert.equal(first.gameplay.narrative,'Continue through the orphanage.');assert.equal(first.gameplay.narrativeTruncated,false);
  texts=Array.from({length:5000},()=>({parentElement:parent,textContent:' '}));reads=0;
  const bounded=await site.observe({...f.options,out:path.join(path.dirname(f.options.out),'bounded')},f.overrides);
  assert.equal(bounded.gameplay.narrative,'');assert.equal(bounded.gameplay.narrativeTruncated,true);assert.equal(reads,4097);assert.equal(f.stats().clicks,0);
});

test('read-only observation projects only allowed original scene metadata, independent of optional UI', async t => {
  const f = fixture(t);
  const connect = f.overrides.connect;
  const enabled = [];
  f.overrides.connect = async (...args) => {
    const client = await connect(...args), send = client.send;
    client.send = (method, ...rest) => {
      if (method.endsWith('.enable')) enabled.push(method);
      return send.call(client, method, ...rest);
    };
    return client;
  };
  const r = await site.observe(f.options, f.overrides);
  assert.deepEqual(enabled, ['Page.enable','Runtime.enable'], 'identity domains are required; observation must not enable Network capture');
  assert.equal(r.status, 'observed'); assert.deepEqual(r.observation.availableActions, []);
  assert.equal(r.actions, false); assert.equal(f.stats().clicks, 0); assert.equal(f.stats().forwarded, false);
  const saved = fs.readFileSync(path.join(f.options.out, 'semantic.json'), 'utf8');
  assert.equal(saved.includes('123456'), false); assert.doesNotMatch(saved,/open-wardrobe|original decision/);
  assert.throws(() => site.project({ passage: 'Bedroom', matches: true, blocked: false, location: 'home' }));
  delete f.globals.window.SugarCube;
  const unknown = site.project(vm.runInNewContext(site.expression(), f.globals));
  assert.equal(unknown.passage, 'unknown'); assert.equal(unknown.originalStateReadable, false);
  assert.deepEqual(unknown.availableActions, []);
});

test('uncertain forward allocation never claims successful cleanup',async t=>{
  const failed = fixture(t); let removals = 0;
  const adb = failed.overrides.adb;
  const capture = await site.observe(failed.options, { ...failed.overrides, adb: async (...args) => {
    if (args[0] === 'forward' && args[1] === 'tcp:0') throw Error('Allocation acknowledgement lost');
    if (args[0] === 'forward' && args[1] === '--remove') removals++;
    return adb(...args);
  } });
  assert.equal(capture.status, 'failed'); assert.equal(removals, 0);
  assert.ok(capture.cleanup.some(c => c.status === 'failed' && c.reason.startsWith('ownership-unknown')));
});

test('observation rejects endpoint overrides and execution options',async t=>{
  const f=fixture(t),{main}=require('../scripts/dol-dev.cjs');
  for (const option of ['--endpoint','--plan','--test-environment'])
    await assert.rejects(main(['play','observe',option,'yes','--out',f.options.out]),/Unknown/);
  assert.equal(fs.existsSync(f.options.out),false);
});

test('explicit gameplay observation reads bounded private choices from a novel scene without treating it as failure', async t => {
  const f = fixture(t, 'unsupported');
  const r = await site.observe({ ...f.options, gameplay: true }, f.overrides);
  assert.equal(r.status, 'observed'); assert.equal(r.observation.passage, 'Hallways');
  assert.equal(r.gameplay.passage, 'Hallways'); assert.equal(r.gameplay.domAgrees, true);
  assert.equal(r.requiresPrivateReview, true); assert.equal(r.gameplay.choices[0].label, 'original decision');
  assert.equal(f.stats().clicks, 0);
  const many = fixture(t, 'many');
  const limited = await site.observe({ ...many.options, gameplay: true }, many.overrides);
  assert.equal(limited.gameplay.choices.length, 64); assert.equal(limited.gameplay.candidateControls, 70); assert.equal(limited.gameplay.scannedControls, 64);
  assert.equal(limited.gameplay.choicesTruncated, true); assert.equal(limited.gameplay.choices[0].labelTruncated, true);
  assert.equal(limited.gameplay.choices[0].label.length, 160);
  const hidden = fixture(t, 'hidden');
  const scanned = await site.observe({ ...hidden.options, gameplay: true }, hidden.overrides);
  assert.equal(scanned.gameplay.choices.length, 0); assert.equal(scanned.gameplay.scannedControls, 512);
  assert.equal(scanned.gameplay.choicesTruncated, true); // An empty truncated projection is not absence.
  const invalid = fixture(t); const { main } = require('../scripts/dol-dev.cjs');
  await assert.rejects(main(['play','observe', '--gameplay', 'no']), /Invalid gameplay/);
  assert.equal(fs.existsSync(invalid.options.out), false);
});
