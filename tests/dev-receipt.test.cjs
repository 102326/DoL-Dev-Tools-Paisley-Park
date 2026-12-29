'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync, spawnSync } = require('node:child_process');
const cli = path.resolve(__dirname, '../scripts/dol-dev.cjs');

test('the built CLI compares current source separately from historical receipt proof', async t => {
  const python = process.env.WONDER_PYTHON || (process.platform === 'win32' ? 'python' : 'python3');
  if (spawnSync(python, ['--version'], { stdio: 'ignore' }).status !== 0) { t.skip('Python is required by the opt-in ZIP reader'); return; }
  const workspace = fs.mkdtempSync(path.join(os.tmpdir(), 'wonder-source-'));
  t.after(() => fs.rmSync(workspace, { recursive: true, force: true }));
  const root = path.join(workspace, 'source');
  fs.mkdirSync(root);
  const git = (...args) => execFileSync('git', args, { cwd: root, stdio: 'ignore' });
  const file = path.join(root, 'entry.js');
  const readme = path.join(root, 'README.md');
  fs.writeFileSync(file, 'initial');
  fs.writeFileSync(readme, 'readme');
  git('init', '-q');
  git('add', '.');
  git('-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid', '-c', 'commit.gpgsign=false', 'commit', '-qm', 'fixture');
  const driver = path.join(workspace, 'driver.cjs');
  fs.writeFileSync(driver, `const {execFileSync}=require('node:child_process');
execFileSync(process.argv[2], ['-c','import sys, zipfile\\nwith zipfile.ZipFile(sys.argv[1], "x") as z:\\n z.writestr("release.js", "void 0;")',process.argv[3]]);
console.log(JSON.stringify({inputs:['entry.js']}));`);
  const recipe = path.join(workspace, 'recipe.json');
  const artifact = path.join(workspace, 'candidate.zip');
  const receipt = path.join(workspace, 'receipt');
  fs.writeFileSync(recipe, JSON.stringify({ schemaVersion: 1, root, driver, args: [python, artifact], artifact, inputs: ['entry.js'],
    python, scriptMember: 'release.js', transformation: 'utf8' }));
  const run = (op, ...args) => {
    const result = spawnSync(process.execPath, [cli, 'project', op, '--receipt', receipt, ...args], { encoding: 'utf8' });
    return { code: result.status, data: result.stdout.trim() ? JSON.parse(result.stdout) : null, error: result.stderr };
  };
  fs.writeFileSync(file, 'first dirty');
  const build = run('build', '--recipe', recipe);
  assert.equal(build.code, 0, build.error);
  assert.equal(run('resume').data.reason, 'original-inputs-not-sealed');
  const different = path.join(workspace, 'different.json');
  fs.writeFileSync(different, fs.readFileSync(recipe, 'utf8') + '\n');
  const projectInputs = ['--host', recipe, '--probe', recipe, '--expect', recipe];
  const rejected = run('prepare-handoff', '--recipe', different, ...projectInputs);
  assert.equal(rejected.code, 1);
  assert.equal(JSON.parse(rejected.error).code, 'HANDOFF_RECIPE_MISMATCH');
  assert(!rejected.error.includes(workspace));
  assert(!fs.existsSync(path.join(receipt, 'handoff.json')));
  const profile = fs.realpathSync(workspace);
  const origin = 'http://127.0.0.1:8000';
  const binding = path.join(workspace, 'host.json');
  const isolationId='f'.repeat(32); fs.writeFileSync(path.join(profile,'.ge-test-profile'),isolationId);
  fs.writeFileSync(binding, JSON.stringify({ format: 'paisley-owned-chrome', version: 1, isolationId, executable: process.execPath,
    resourceDigest: 'b'.repeat(64), profilePath: profile, target: { host: 'chrome', profilePath: profile,
      profileId: require('node:crypto').createHash('sha256').update(profile).digest('hex'),
      browserId: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', processId: 2147483647, targetId: 'selected', origin,
      endpoint: 'http://127.0.0.1:9222', document: { frameId: 'f', loaderId: 'l', url: origin, uniqueContextId: 'c' } } }));
  const prepare = ['--recipe', recipe, '--host', binding, '--probe', file, '--expect', different, '--script-path', '/release.js'];
  assert.equal(run('prepare-handoff', ...prepare).data.prepared, true);
  assert.equal(JSON.parse(run('prepare-handoff', ...prepare).error).code, 'RECEIPT_EXISTS');
  const seal = JSON.parse(fs.readFileSync(path.join(receipt, 'handoff.json')));
  const fromDirectory = spawnSync(process.execPath, seal.start.argv, { cwd: receipt, encoding: 'utf8' });
  const original = JSON.parse(fromDirectory.stdout);
  assert.equal(original.current.source, 'matched');
  assert.equal(original.reason, 'cdp-unavailable');
  const head = execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim();
  assert.equal(original.current.sourceIdentity.buildHead, head);
  assert.equal(original.current.sourceIdentity.currentHead, head);
  assert.equal(original.current.sourceIdentity.currentDirty, true);
  assert.equal(original.current.archives.status, 'matched');
  assert.equal(original.current.archives.files[0].currentSha256, build.data.artifactSha256);
  assert.equal(original.current.scripts[0].status,'unknown');
  assert.equal(original.current.scripts[0].observedTextSha256,null);
  assert.match(original.current.binding.documentSha256,/^[a-f0-9]{64}$/);
  const cliText=()=>spawnSync(process.execPath,[...seal.start.argv,'--format','text'],{cwd:receipt,encoding:'utf8'});
  const preview=cliText();
  assert.equal(preview.status,0,preview.stderr);
  assert.ok(preview.stdout.includes(head) && !preview.stdout.includes(workspace));
  const candidate=fs.readFileSync(artifact);
  await t.test('missing and changed archives remain separate from source and CDP failures', () => {
    const filesBefore=fs.readdirSync(receipt);
    fs.appendFileSync(artifact, 'added zip bytes');
    const replaced=run('resume').data;
    assert.equal(replaced.current.archives.status,'mismatch');
    assert.equal(replaced.current.source,'matched');
    assert.equal(replaced.current.load,'unknown');
    assert.equal(replaced.history.artifactSha256,build.data.artifactSha256);
    assert.equal(replaced.history.automaticReplay,false);
    fs.unlinkSync(artifact);
    const absent=run('resume').data;
    assert.equal(absent.current.archives.status,'unknown');
    assert.equal(absent.current.archives.files[0].currentSha256,null);
    assert.deepEqual(fs.readdirSync(receipt),filesBefore);
    fs.writeFileSync(artifact,candidate,{flag:'wx'});
    assert.equal(run('resume').data.current.archives.status,'matched');
    assert.equal(JSON.parse(run('resume','--format','other').error).field,'format');
  });
  // Exercise the real CLI with a controlled observation in the CDP wait window.
  const shim=path.join(workspace,'observe.cjs');
  fs.writeFileSync(shim,`require(${JSON.stringify(require.resolve('../scripts/lib/dev-receipt-load.cjs'))}).inspect=async(_host,_url,hash)=>{
    if(process.env.CHANGE_TEST_ARCHIVE){
      require('node:fs').appendFileSync(process.env.CHANGE_TEST_ARCHIVE,'changed during observation');
      return {status:'mismatch'};
    }
    return {status:'matched',comparableTextSha256:hash};
  };`);
  const controlled=(args,extra={})=>spawnSync(process.execPath,['-r',shim,cli,'project',...args],
    {env:{...process.env,...extra},encoding:'utf8',windowsHide:true});
  await t.test('archive replacement during observation stops dispatch and cannot pass verification', () => {
    const race=controlled(['deploy-begin','--receipt',receipt,'--recipe',recipe,'--host',binding,'--script-path','/release.js'],
      {CHANGE_TEST_ARCHIVE:artifact});
    assert.equal(race.status,1);
    assert.equal(JSON.parse(race.stderr).code,'DEPLOY_ARTIFACT_CHANGED');
    assert.ok(!fs.existsSync(path.join(receipt,'deployment-intent.json')));
    const verify=['verify-current','--receipt',receipt,'--recipe',recipe,'--host',binding,'--script-path','/release.js'];
    const replacedOnDisk=controlled(verify);
    assert.equal(replacedOnDisk.status,2);
    const result=JSON.parse(replacedOnDisk.stdout);
    assert.equal(result.currentLoad,'matched');
    assert.equal(result.archives.status,'mismatch');
    assert.equal(result.next,'inspect-local-archives');
    fs.writeFileSync(artifact,candidate);
    assert.equal(controlled(verify).status,0);
    const otherRecipe=controlled(verify.map(arg=>arg===recipe?different:arg));
    assert.equal(otherRecipe.status,2);
    assert.deepEqual(JSON.parse(otherRecipe.stdout).archives,{status:'unknown',reason:'original-recipe-required',files:[]});
  });
  assert.equal(JSON.parse(run('continue', '--step', 'check-load').error).code, 'HANDOFF_STEP_BLOCKED');
  const history = fs.readFileSync(path.join(receipt, 'build.json'));
  fs.writeFileSync(readme, 'edited but not in the build graph');
  fs.writeFileSync(path.join(root, 'local-evidence.json'), '{"local":true}');
  assert.equal(run('verify-source', '--recipe', recipe).data.source, 'matched');
  fs.writeFileSync(file, 'second dirty');
  const drift = run('verify-source', '--recipe', recipe);
  assert.equal(drift.code, 2);
  assert.equal(drift.data.source, 'needs-rebuild');
  assert.equal(drift.data.sourceIdentity.currentHead,head);
  assert.notEqual(drift.data.sourceIdentity.buildInputsSha256,drift.data.sourceIdentity.currentInputsSha256);
  assert.equal(drift.data.artifactSha256, build.data.artifactSha256);
  assert.deepEqual(fs.readFileSync(path.join(receipt, 'build.json')), history);
  assert.equal(run('resume').data.next, 'build-current-source-in-new-receipt');
  // The two roles must not share a verdict when only one ZIP changes.
  await t.test('one replaced archive in a pair blocks attribution even with both script probes matched', () => {
    const pair=path.join(workspace,'pair.json'), pairReceipt=path.join(workspace,'pair');
    const files=['host','ui'].map(role=>({role,artifact:path.join(workspace,role+'.zip'),
      scriptMember:'release.js',scriptPath:'/'+role+'.js',transformation:'utf8'}));
    const pairDriver=path.join(workspace,'pair-driver.cjs');
    fs.writeFileSync(pairDriver,`const {execFileSync}=require('node:child_process');
      for(const file of process.argv.slice(2))execFileSync(process.execPath,[${JSON.stringify(driver)},${JSON.stringify(python)},file]);
      console.log(JSON.stringify({inputs:['entry.js']}));`);
    fs.writeFileSync(pair,JSON.stringify({schemaVersion:2,root,driver:pairDriver,args:files.map(f=>f.artifact),
      inputs:['entry.js'],python,artifacts:files}));
    const pairArgs=['--receipt',pairReceipt,'--recipe',pair];
    const pairBuild=controlled(['build',...pairArgs]);
    assert.equal(pairBuild.status,0,pairBuild.stderr);
    const pairVerify=['verify-current',...pairArgs,'--host',binding];
    assert.equal(controlled(pairVerify).status,0);
    fs.appendFileSync(files[1].artifact,'replacement');
    const pairResult=controlled(pairVerify);
    assert.equal(pairResult.status,2);
    const {archives,scripts}=JSON.parse(pairResult.stdout);
    assert.deepEqual(archives.files.map(v=>[v.role,v.status]),[['host','matched'],['ui','mismatch']]);
    assert.deepEqual(scripts.map(v=>v.status),['matched','matched']);
    const prepared=controlled(['prepare-handoff',...pairArgs,'--host',binding,'--probe',file,'--expect',different]);
    assert.equal(prepared.status,0,prepared.stderr);
    const pairCommand=(op,...args)=>controlled([op,'--receipt',pairReceipt,...args]);
    const loaded=pairCommand('continue','--step','check-load');
    assert.equal(loaded.status,0,loaded.stderr);
    const blocked=JSON.parse(pairCommand('resume').stdout);
    assert.equal(blocked.next,'inspect-local-archives');
    assert.equal(blocked.current.load,'matched');
    assert.equal(blocked.current.archives.status,'mismatch');
    assert.equal(JSON.parse(pairCommand('continue','--step','check-behavior').stderr).code,'HANDOFF_STEP_BLOCKED');
    assert.ok(!fs.existsSync(path.join(pairReceipt,'behavior.json')));
  });
  const sealedProbe = path.join(receipt, seal.slot, 'probe.js');
  const otherBehavior = path.join(receipt, 'behavior.json');
  fs.writeFileSync(otherBehavior, JSON.stringify({ status: 'passed', probeSha256: seal.hashes.probe, expectationSha256: '0'.repeat(64) }));
  assert.equal(JSON.parse(run('resume').error).code, 'HANDOFF_BEHAVIOR_CONTRACT_CHANGED');
  fs.unlinkSync(otherBehavior);
  fs.appendFileSync(sealedProbe, 'changed');
  assert.equal(JSON.parse(run('continue', '--step', 'check-behavior').error).field, 'probe');
  assert(!fs.existsSync(path.join(receipt, 'load.json')));
  fs.unlinkSync(file);
  assert.equal(run('verify-source', '--recipe', recipe).data.source, 'unknown');
  assert(!fs.existsSync(path.join(receipt, 'deployment-intent.json')));
});


test('directory-only handoff explains failed builds and blocks every continuation', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'receipt-failure-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const root = path.join(dir, 'project');
  fs.mkdirSync(root);
  const driver = path.join(root, 'broken.cjs');
  fs.writeFileSync(driver, "console.error('private-error-output'); process.exit(3)");
  const git = (...args) => execFileSync('git', args, { cwd: root, stdio: 'ignore' });
  git('init', '-q');
  git('add', '.');
  git('-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid', '-c', 'commit.gpgsign=false', 'commit', '-qm', 'fixture');
  const recipe = path.join(dir, 'recipe.json');
  fs.writeFileSync(recipe, JSON.stringify({ schemaVersion: 1, root, driver, args: [], artifact: path.join(dir, 'out.zip'),
    inputs: ['broken.cjs'], transformation: 'utf8', scriptMember: 'main.js', scriptPath: '/main.js', python: 'python3' }));
  const receipt = path.join(dir, 'receipt');
  const cliCall = (command, ...args) => spawnSync(process.execPath, [cli, 'project', command, '--receipt', receipt, ...args], { encoding: 'utf8' });
  assert.equal(cliCall('build', '--recipe', recipe).status, 1);
  const before = fs.readdirSync(receipt);
  const recovery = cliCall('resume');
  assert.equal(recovery.status, 0);
  const { history, field, reason, hint } = JSON.parse(recovery.stdout);
  assert.equal(history.build, 'failed');
  assert.equal(field, 'driver');
  assert.equal(reason, 'BUILDER_FAILED');
  assert.match(hint, /fix the build/);
  assert(!recovery.stdout.includes(dir) && !recovery.stdout.includes('private-error-output'));
  for (const step of ['rebind', 'check-load', 'check-behavior'])
    assert.equal(JSON.parse(cliCall('continue', '--step', step).stderr).code, 'BUILD_NOT_VERIFIED');
  assert.deepEqual(fs.readdirSync(receipt), before);
});
