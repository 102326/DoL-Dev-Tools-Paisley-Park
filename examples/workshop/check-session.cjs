'use strict';
// Copy into your checks. Replace this function for your own installed project.
async function check({read, click, expect}) {
  expect((await read('#count')).text === '0', 'initial-count');
  const result = await click('Log reading', '#count');
  expect(result.text === '1', 'increment-count');
  expect((await click('Next point', 'h1')).text === 'North Point', 'next-point');
  expect((await read('#count')).text === '1', 'retain-count');
}

// node check-session.cjs CLI CHROME HTML NEW_DIR [--viewport 390x844] [--asset FILE | --resources JSON] [--delivery DIR]
// Uses only the public CLI. Files, bindings and task data stay in the new private directory.
const fs = require('node:fs');
const path = require('node:path');
const {parseArgs} = require('node:util');
const {spawn} = require('node:child_process');
const {once} = require('node:events');
const {createInterface} = require('node:readline');

function expect(condition, name) {
  if (!condition) throw Object.assign(Error(), {check: name});
}
async function withCli(cli, args, use) {
  const child = spawn(process.execPath, [cli, ...args], {stdio:['pipe', 'pipe', 'inherit'], windowsHide:true});
  const done = once(child, 'close');
  const lines = createInterface({input:child.stdout})[Symbol.asyncIterator]();
  let lost = false;
  child.stdin.on('error', () => { lost = true; });
  async function receive(request) {
    if (request) {
      expect(!lost && child.stdin.writable, 'channel-closed');
      child.stdin.write(JSON.stringify(request) + '\n');
    }
    const line = await lines.next();
    expect(!line.done, 'response-missing');
    const row = JSON.parse(line.value);
    const diagnostic = typeof row.diagnostic === 'string' ? row.diagnostic : row.diagnostic?.code;
    expect(row.ok !== false, diagnostic || row.reason || 'check-receipt');
    return row;
  }
  try { return await use(await receive(), receive); }
  finally {
    child.stdin.end();
    const [code] = await done;
    if (code !== 0) {
      process.exitCode = 1;
      console.error(args[0] + ' exit unconfirmed or unsuccessful. Inspect the private output before any further input.');
    }
  }
}

async function main() {
  const {positionals, values} = parseArgs({allowPositionals:true, options:{
    viewport:{type:'string'}, asset:{type:'string'}, resources:{type:'string'}, delivery:{type:'string'}
  }});
  expect(positionals.length === 4 && [...positionals,...Object.values(values)].every(v=>v.trim()), 'CLI CHROME HTML NEW_DIR');
  const [cli, chrome, file, out] = positionals.map(p=>path.resolve(p));
  fs.mkdirSync(out, {mode:0o700});
  const host = ['host','start','--file',file,'--chrome',chrome,'--out',path.join(out,'host'),
    '--mode','headless','--port','auto','--stop-on-eof','yes'];
  if (values.resources) host.push('--resources',path.resolve(values.resources));
  if (values.asset) host.push('--asset',path.resolve(values.asset));
  if (values.viewport) host.push('--viewport',values.viewport);
  const proof = await withCli(cli, host, async ({hostFile,missingAtReady}) => {
    expect(!missingAtReady, missingAtReady?.hint);
    expect(hostFile && path.isAbsolute(hostFile), 'host-binding');
    const args = ['play','session','--target','chrome:'+hostFile,'--test-environment','yes','--task',path.join(out,'task')];
    if (values.delivery) args.push('--delivery',path.resolve(values.delivery));
    return withCli(cli, args, async ({ready, document}, send) => {
      expect(ready && document, 'session-not-ready');
      function checked(r) {
        expect(r?.ok && r.complete && r.document === document, 'incomplete-or-stale-read');
        if (values.viewport) expect(r.viewport.join('x') === values.viewport, 'viewport');
        return r;
      }
      const read = async scope => checked(await send({op:'read',scope}));
      async function click(label, read, scope) {
        const page = await send({op:'look',labels:true,scope});
        const matches = page.controls.filter(c=>c.label === label);
        expect(!page.bounded && page.more === null && matches.length === 1, 'narrow-scope-or-check-label');
        const r = await send({op:'click',ref:matches[0].ref,reveal:true,read});
        expect(r.page === 'click' && r.receipt === 'release', 'click-unconfirmed');
        return checked(r.after);
      }
      await check({read, click, expect, send});
      await send({op:'events',waitMs:250});
      const {summary} = await send({op:'close'});
      expect(summary && Object.values(summary.notices).every(n=>n===0), 'event-or-monitor-gap');
      return {document, summary};
    });
  });
  expect(!process.exitCode, 'process-exit');
  fs.writeFileSync(path.join(out,'check.json'),JSON.stringify(proof)+'\n',{flag:'wx'});
  console.log(JSON.stringify({checks:'passed', ...proof}));
}
main().catch(error=>{
  process.exitCode = 1;
  console.error('Check stopped:', error.check || error.code || 'invalid response');
});
