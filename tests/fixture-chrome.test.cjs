'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { browser, options, json, run } = require('./owned-chrome.cjs');

// Real isolated Chrome, simulated native save API. The old scene stays
// visible after deserialize returns. Storage survives passage replacement.
const html = `<!doctype html><meta charset="utf-8">
<div id="passages"><div class="passage" data-passage="Cafe">Starting</div></div>
<script>
window.StartConfig = { version: 'fixture-1' };
const State = { passage:'Cafe', turns:1, variables:{
  timeStamp:21, location:'cafe', money:10, ratio:1, flag:true, choice:'private-initial'
}};
let exports = 0, loads = 0;
window.SugarCube = {
  State, version:'test-1', Story:{ id:'cafe', domId:'cafe', ifId:'cafe-1' },
  Config:{ saves:{ id:'cafe', isAllowed:()=>true } }, Engine:{ isIdle:()=>true },
  Save:{
    serialize(metadata) {
      exports++;
      return btoa(JSON.stringify({metadata,values:State.variables}));
    },
    deserialize(data) {
      loads++;
      const {metadata,values} = JSON.parse(atob(data));
      setTimeout(() => {
        State.variables = { ...values, saveDetails:{ loadTime:new Date() } };
        State.passage = 'Cafe';
        const root = document.createElement('div');
        root.className = 'passage';
        root.dataset.passage = State.passage;
        root.innerHTML = '<span class="macro-link">private-link</span> <button id="serve">Serve</button>';
        document.querySelector('#passages').replaceChildren(root);
        root.querySelector('button').onclick = () => {
          localStorage.visits = String(Number(localStorage.visits || 0) + 1);
          const v = State.variables;
          v.money += 3;
          v.choice = 'private-new';
          root.textContent = 'Finished';
          if(window.branchB) {
            v.ratio = NaN;
            v.flag = undefined;
            root.innerHTML += '<em class="error">private-error</em>';
            console.error('private-error');
          }
        };
      }, 55);
      return metadata;
    },
  },
};
</script>`;

const save = ['play', 'fixture', 'save', '--name', 'cafe', '--paths', '$ratio,$flag,$choice'];
const load = ['play', 'fixture', 'load', '--name', 'cafe'];
const finish = (name) => ['play', 'observe', '--run', name, '--screenshot', 'yes'];
const compare = ['play', 'compare', '--before', 'A', '--after', 'B'];

test('same start, two bound documents, independent deltas, action + Journey and offline slider', options, async t => {
  const a = await browser(t, html);
  const b = await browser(t, html);
  const cli = (args, status) => run(args, status, a.dir);
  const saved = JSON.parse(cli([...save, ...a.target]).stdout);
  assert.equal(saved.verified, 6);
  assert.equal(saved.externalRollback, false);
  assert.match(cli([...save, ...a.isolated], 1).stderr, /OUTPUT_EXISTS/);
  assert.equal(await a.evaluate('exports'), 1);
  await b.evaluate('window.branchB = true');

  for (const [name, site] of [['A', a], ['B', b]]) {
    const { fixture, frames, quietMs } = JSON.parse(cli([...load, ...site.isolated, '--out', name]).stdout);
    assert.equal(fixture, saved.fixture);
    assert.ok(frames >= 3 && quietMs >= 400);
    assert.equal(await site.evaluate('loads'), 1);

    const quick = cli(['play', 'observe', ...site.target]).stdout;
    assert.equal(JSON.parse(quick).controls.visible, 2);
    assert.doesNotMatch(quick, /private-|Serve/);
    const brief = cli(['play', 'observe', ...site.target, '--format', 'text',
      ...(name === 'B' ? ['--out', 'B/summary'] : [])]).stdout;
    assert.match(brief, /可见控件 2/);
    assert.match(brief, /未执行操作/);
    assert.doesNotMatch(brief, /private-|#serve|Serve|Cafe/);
    const detail = cli(['play', 'observe', ...site.target, '--gameplay', 'yes',
      '--format', 'text', '--out', name + '/controls']).stdout;
    assert.match(detail, /private-link\s+#passages\s+self/);
    assert.equal(json(a.file(name, 'controls', 'semantic.json')).gameplay.choices[0].observationOnly, true);
    assert.equal(await site.evaluate('exports + loads'), name === 'A' ? 2 : 1);

    const steps = ['web-focus', 'web-click'].map(type => ({ type, selector:'#serve' }));
    const common = [...site.isolated, '--state-diff', 'yes', '--paths', '$money,$ratio,$flag'];
    if (name === 'A') {
      for (const [i, step] of steps.entries()) {
        const file = 'action-' + i + '.json';
        a.write(file, step);
        const action = cli(['play', 'action', ...common, '--file', file, '--out', name + (i === 0 ? '/step-03-private-label' : '/step-1'),
          ...(i === 1 ? ['--observe-ms', '100', '--format', 'text'] : [])]).stdout;
        if (i === 1) {
          assert.match(action, /已收到输入回执，业务结果待核对/);
          assert.match(action, /焦点 button → body（原节点已移除）/);
          assert.match(action, /所选状态变化 1/);
          assert.match(action, /首次采样后收到控制台错误 0/);
          assert.doesNotMatch(action, /private-|#serve|Serve|Cafe|money/);
        } else assert.equal(JSON.parse(action).status, 'dispatch-acknowledged');
      }
      assert.match(cli([...finish(name), ...b.target], 1).stderr, /PLAY_RUN_CHANGED/);
      assert.equal(fs.existsSync(a.file(name, 'end.png')), false);
    } else {
      const summary = cli(['play', 'journey', ...common, '--file', a.write('journey.json', { schemaVersion:1, steps }),
        '--out', 'B/step-1', '--format', 'text']).stdout;
      assert.match(summary, /已完成 2 步，业务结果待核对/);
      assert.match(summary, /step-1.*web-click.*新增宏错误 1，控制台错误 1/);
      assert.doesNotMatch(summary, /private-|#serve|Serve|Cafe|money/);
    }
    cli([...finish(name), ...site.target]);
    assert.match(cli([...finish(name), ...site.target], 1).stderr, /OUTPUT_EXISTS/);
    assert.equal(await site.evaluate('localStorage.visits'), '1');
  }

  const output = cli([...compare, '--out', 'report']).stdout;
  assert.match(output, /\$money\s+10 → 13 \(\+3\)/);
  assert.match(output, /焦点退回 body 1/);
  assert.match(output, /#1 step-03-\*\/diff\.json/);
  assert.doesNotMatch(output, /private-/);
  const report = json(a.file('report', 'comparison.json'));
  assert.equal(report.fixture, saved.fixture);
  assert.notEqual(report.a.delta.documentHash, report.b.delta.documentHash);
  assert.equal(report.a.steps.observed, 2);
  assert.equal(report.b.steps.observed, 2);
  assert.match(output, /动作窗口外共 .*期间有无异常未知/);
  for (const side of [report.a, report.b]) {
    const [first, second] = side.steps.windows;
    const expected = [[side.delta.before.at, first.startedAt], [first.finishedAt, second.startedAt],
      [second.finishedAt, side.delta.after.at]].filter(([a,b]) => a < b);
    assert.deepEqual(side.steps.gaps, expected.map(([from,to]) => ({from,to,ms:Date.parse(to)-Date.parse(from)})));
  }
  assert.match(output, /step-1\/diff\.json  焦点 button → body/);
  const last = report.a.steps.windows[1];
  assert.equal(last.directory, 'step-1');
  assert.equal(last.followUp.requestedMs, 100);
  assert.deepEqual(last.followUp.initialControl,last.control);
  assert.equal(last.followUp.laterExceptions, 0);
  assert.equal(report.a.steps.windows[0].followUp, null);
  assert.deepEqual(last.control,{match:'missing',previousDetached:true,focusWithin:null});
  assert.deepEqual(report.b.steps.windows[0].control,{match:'same',previousDetached:false,focusWithin:true});
  assert.deepEqual(report.b.steps.windows[1].control,last.control);
  assert.equal(last.detached, true);
  assert.equal(last.focusLoss, true);
  assert.ok(last.changed >= 2);
  assert.equal(report.b.steps.windows[1].macroErrors, 1);
  assert.equal(report.b.steps.windows[1].consoleErrors, 1);
  assert.doesNotMatch(JSON.stringify(report.b.steps.windows), /#serve|private-/);
  assert.equal(report.a.steps.counts.macroErrors, 0);
  assert.equal(report.b.steps.counts.macroErrors, 1);
  assert.equal(report.b.steps.counts.consoleErrors, 1);
  assert.equal(report.b.steps.counts.newErrorSites, 1);
  assert.equal(report.b.delta.becameUndefined, 1);
  assert.equal(report.b.delta.nonFinite, 1);
  assert.deepEqual(report.endpoints.different.sort(), ['$flag', '$ratio']);
  assert.equal(report.visual, 'compare.html');
  const page = fs.readFileSync(a.file('report', 'compare.html'), 'utf8');
  assert.doesNotMatch(page, /private-|https?:\/\//);
  const viewer = await browser(t, page);
  assert.equal(await viewer.evaluate('document.images.length===2 && [...document.images].every(i=>i.naturalWidth>0)'), true);
  assert.equal(await viewer.evaluate("document.querySelector('button').click(),document.querySelector('output').textContent"), '100%');

  assert.match(cli(['play', 'compare', '--before', 'A', '--after', 'A'], 1).stderr, /PLAY_RUN_MISMATCH/);
  const early = a.file('A', 'step-1', 'initial.json');
  const original = fs.readFileSync(early);
  fs.appendFileSync(early, ' ');
  assert.match(cli(compare, 1).stderr, /PLAY_STEP_INVALID/);
  fs.writeFileSync(early, original);
  const missing = a.file('A', 'step-2');
  fs.mkdirSync(missing);
  fs.writeFileSync(a.file('A', 'step-2', 'manifest.json'), JSON.stringify({status:'complete', artifacts:[]}));
  const partial = JSON.parse(cli([...compare, '--format', 'json'], 2).stdout);
  assert.equal(partial.a.steps.incomplete, 1);
  assert.deepEqual(partial.a.steps.windows, report.a.steps.windows);
  // Even intact action evidence cannot be borrowed from another document.
  fs.cpSync(a.file('A', 'step-03-private-label'), a.file('B', 'step-other'), { recursive:true });
  assert.match(cli(compare, 1).stderr, /PLAY_STEP_INVALID/);
});

test('a truncated macro sample stays unknown in the action, comparison totals and individual windows', options, async t => {
  const f = await browser(t, html.replace("root.textContent = 'Finished';",
    "root.innerHTML = '<em class=error>private-error</em>'.repeat(129);"));
  const cli = (args, status) => run(args, status, f.dir);
  cli([...save, ...f.target]);
  for (const name of ['A', 'B']) {
    cli([...load, ...f.isolated, '--out', name]);
    if (name === 'A') {
      const file = f.write('click.json', {type:'web-click', selector:'#serve'});
      const summary = cli(['play', 'action', ...f.isolated, '--file', file, '--out', 'A/step-1', '--format', 'text']);
      assert.match(summary.stdout, /新增宏错误 未知/);
      assert.equal(json(f.file('A', 'step-1', 'diff.json')).macroErrors.truncated, true);
    }
    cli(['play', 'observe', ...f.target, '--run', name]);
  }
  const { a } = JSON.parse(cli([...compare, '--format', 'json'], 2).stdout);
  assert.equal(a.steps.incomplete, 1);
  assert.equal(a.steps.windows[0].macroErrors, null);
  assert.equal(a.steps.counts.macroErrors, null);
  assert.equal(a.steps.counts.consoleErrors, 0);
  const text = cli(compare, 2).stdout;
  assert.match(text, /1 个动作窗口.*新增宏错误 未知/);
  assert.doesNotMatch(text, /private-|新增宏错误 0/);
});

test('a repeating clock does not mask late controls or prevent a stable native load', options, async t => {
  const f = await browser(t, html.replace('root.querySelector(\'button\').onclick', `
        document.querySelector('#passages').setAttribute('role', 'main');
        const clock = document.createElement('span');
        clock.textContent = '00:00';
        root.append(clock);
        const spinner = document.createElement('span');
        spinner.setAttribute('aria-hidden', 'true');
        spinner.textContent = '|';
        root.append(spinner);
        let n = 0;
        setInterval(() => {
          const text = '00:' + String(++n % 60).padStart(2, '0');
          if (n % 2) clock.textContent = text;
          else clock.firstChild.data = text;
          spinner.textContent = n % 2 ? '/' : '|';
        }, 60);
        setTimeout(() => {
          root.append(document.createElement('button'));
          window.controlAt = performance.now();
        }, 320);
        root.querySelector('button').onclick`));
  run([...save, ...f.isolated], 0, f.dir);
  const loaded = JSON.parse(run([...load, ...f.isolated, '--out', 'clock'], 0, f.dir).stdout);
  assert.ok(loaded.ignoredTicks > 0);
  assert.ok(loaded.quietMs >= 400);
  assert.equal(json(f.file('clock', 'start.json')).ignoredTicks, loaded.ignoredTicks);
  assert.equal(await f.evaluate('loads === 1 && performance.now() - window.controlAt >= 400'), true);
});

test('owned save follows native policy and verifies only available or explicitly selected state', options, async t => {
  const f = await browser(t, html);
  const cli = (args, status) => run(args, status, f.dir);
  const simple = ['play', 'fixture', 'save', '--name', 'intro', ...f.target];
  const stale = structuredClone(f.record);
  stale.target.document.loaderId += '-stale';
  const old = cli([...save, '--target', 'chrome:' + f.write('stale.json', stale)], 1);
  assert.match(old.stderr, /PC_DOCUMENT_CHANGED/);
  assert.equal(await f.evaluate('exports'), 0);
  await f.evaluate('(SugarCube.Config.saves.isAllowed = () => false, true)');
  assert.match(cli(simple, 1).stderr, /FIXTURE_REFUSED/);
  assert.equal(fs.existsSync(f.file('artifacts', 'fixtures', 'intro')), false);
  await f.evaluate('(SugarCube.Config.saves.isAllowed = () => true, State.variables = { chapter: 1 }, true)');
  assert.match(cli(simple, 1).stderr, /FIXTURE_STATE/);
  assert.match(cli([...simple, '--paths', '$typo'], 1).stderr, /FIXTURE_STATE/);
  await f.evaluate(`(() => {
    window.getterCalls = 0;
    Object.defineProperty(State.variables, 'worn', {
      enumerable: true, configurable: true, get() { window.getterCalls++; return {}; }
    });
    return true;
  })()`);
  assert.match(cli([...simple, '--paths', '$worn.upper.name'], 1).stderr, /FIXTURE_STATE.*getter/);
  assert.equal(await f.evaluate('window.getterCalls'), 0);
  await f.evaluate('delete State.variables.worn');
  assert.equal(await f.evaluate('exports'), 0);
  const saved = JSON.parse(cli([...simple, '--paths', '$chapter']).stdout);
  assert.equal(saved.verified, 1);
  await f.evaluate('State.variables = { chapter: 2, money: 11, location: "home", timeStamp: 0 }');
  const restore = ['play', 'fixture', 'load', '--name', 'intro'];
  assert.match(cli([...restore, ...f.target], 1).stderr, /FIXTURE_TARGET/);
  assert.equal(await f.evaluate('loads'), 0);
  const loaded = JSON.parse(cli([...restore, ...f.isolated, '--out', 'intro']).stdout);
  assert.equal(loaded.fixture, saved.fixture);
  assert.deepEqual(await f.evaluate('[State.variables.chapter, exports, loads]'), [1, 1, 1]);
  assert.equal(JSON.parse(cli(['play', 'observe', '--run', 'intro', ...f.target]).stdout).complete, true);
});

test('reload within a document invalidates the old run, native restore leaves external writes intact', options, async t => {
  const f = await browser(t, html);
  const cli = (args, status) => run(args, status, f.dir);
  cli([...save, ...f.isolated]);
  cli([...load, ...f.isolated, '--out', 'old']);
  cli(['play', 'action', ...f.isolated, '--file', f.write('serve.json', {type:'web-click',selector:'#serve'}),
    '--out', 'old/step-1']);
  assert.equal(await f.evaluate('SugarCube.State.variables.money'), 13);
  cli([...load, ...f.isolated, '--out', 'again']);
  assert.deepEqual(await f.evaluate('[SugarCube.State.variables.money,localStorage.visits,loads]'), [10, '1', 2]);
  assert.match(cli([...finish('old'), ...f.target], 1).stderr, /PLAY_RUN_CHANGED/);
  assert.equal(fs.existsSync(f.file('old', 'end.json')), false);
  cli(['play', 'observe', ...f.target, '--run', 'again']);
  assert.match(cli(['play', 'compare', '--before', 'old', '--after', 'again'], 1).stderr, /PLAY_RUN_INVALID/);

  cli([...load, ...f.isolated, '--out', 'manual']);
  cli(['play', 'observe', ...f.target, '--run', 'manual']);
  const manual = JSON.parse(cli(['play', 'compare', '--before', 'again', '--after', 'manual', '--format', 'json']).stdout);
  assert.equal(manual.a.steps.counts, null);
  assert.equal(manual.b.steps.observed, 0);
  assert.equal(manual.b.steps.gaps.length, 1);
  assert.equal(manual.b.steps.gaps[0].from, manual.b.delta.before.at);
  assert.equal(manual.b.steps.gaps[0].to, manual.b.delta.after.at);
  assert.equal(manual.visual, 'no-screenshot-pair');
  assert.deepEqual(manual.endpoints.different, []);

  cli([...save, ...f.isolated].map(arg => arg === 'cafe' ? 'other' : arg));
  cli([...load, ...f.isolated, '--out', 'different'].map(arg => arg === 'cafe' ? 'other' : arg));
  cli(['play', 'observe', ...f.target, '--run', 'different']);
  assert.match(cli(['play', 'compare', '--before', 'again', '--after', 'different'], 1).stderr, /PLAY_RUN_MISMATCH/);

  await f.evaluate("StartConfig.version = 'unrelated'");
  assert.match(cli([...load, ...f.isolated], 1).stderr, /FIXTURE_INCOMPATIBLE/);
  fs.appendFileSync(f.file('artifacts', 'fixtures', 'cafe', 'save.dat'), 'AB');
  assert.match(cli([...load, ...f.isolated], 1).stderr, /FIXTURE_INVALID/);
  assert.equal(await f.evaluate('loads'), 4);
});

test('a verified open fixture run accepts numbered task fragments, Compare consumes them, stale runs refuse input', options, async t => {
  const f=await browser(t,html);
  const cli=(args,status)=>run(args,status,f.dir);
  const file=f.write('direct.json',{type:'web-click',selector:'#serve'});
  const start=JSON.parse(cli([...save,...f.target]).stdout);
  const step=name=>['play','action',...f.isolated,'--task',name,'--file',file];
  for(const name of ['A','B']){
    cli([...load,...f.isolated,'--out',name]);
    cli([...step(name),'--round','north']);
    const wait=f.write('wait-'+name+'.json',{type:'wait',selector:'.passage',condition:'visible',timeoutMs:500});
    cli(['play','action',...f.isolated,'--task',name,'--file',wait]);
    const info=JSON.parse(cli(['play','history','--task',name]).stdout);
    assert.equal(info.round,'north');
    assert.equal(info.totalSegments,2);
    assert.equal(info.fixture,start.fixture);
    assert.equal(info.fixtureStart,json(f.file(name,'start.json')).sha256);
    assert.equal(info.lastInput.page,'click');
    assert.equal(info.endpoint,'open');
    const current=JSON.parse(cli(['play','history','--task',name,'--current','yes','--paths','$money,$choice']).stdout);
    assert.deepEqual(Object.fromEntries(current.current.values),{'$money':13,'$choice':'omitted'});
    cli([...finish(name),...f.target]);
    assert.equal(JSON.parse(cli(['play','history','--task',name]).stdout).endpoint,'recorded');
    fs.mkdirSync(f.file(name,'step-000003'));
    assert.equal(JSON.parse(cli(['play','history','--task',name],2).stdout).outsideHistory,1);
    fs.rmdirSync(f.file(name,'step-000003'));
    assert.match(cli(step(name),1).stderr,/PLAY_RUN_CHANGED/);
  }
  cli(compare);
  cli([...load,...f.isolated,'--out','stale']);
  cli([...load,...f.isolated,'--out','fresh']);
  assert.match(cli(step('stale'),1).stderr,/PLAY_RUN_CHANGED/);
  assert.equal(await f.evaluate('Number(localStorage.visits)'),2);
});
