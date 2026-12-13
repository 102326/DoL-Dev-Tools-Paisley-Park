'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { append, readStage, readBytes, digest, failure, state } = require('./dev-receipt-store.cjs');
const { hostRecord } = require('./dev-receipt-load.cjs');
const pc = require('./pc-session.cjs');

const limits = { recipe: 65536, host: 16384, probe: 32768, expect: 65536 };
const names = { recipe: 'recipe.json', host: 'host.json', probe: 'probe.js', expect: 'expect.json' };
function decision(next, reason, field, hint, step) {
  return { next, reason, field, hint, ...(step ? { argv: ['dev-receipt', 'continue', '--receipt', '.', '--step', step] } : {}) };
}
function localInput(file, field, hash) {
  let bytes;
  try { bytes = readBytes(file, limits[field]); }
  catch { throw failure('HANDOFF_INPUT_UNAVAILABLE', field, 'Restore the reviewed local input and retry.'); }
  if (hash && digest(bytes) !== hash) throw failure('HANDOFF_INPUT_CHANGED', field, 'Restore the exact sealed bytes and inspect the original receipt.');
  return bytes;
}
const mismatch = () => failure('HANDOFF_RECIPE_MISMATCH', 'recipe', 'Select the exact recipe used for this build. Changed recipes need a new build and receipt.');
function directory(dir) {
  try { if (fs.lstatSync(dir).isDirectory()) return; } catch { /* sanitized below */ }
  throw failure('HANDOFF_DIRECTORY_MISSING', 'receipt', 'Select the existing regular receipt directory with build-intent.json.');
}
function verifyOwner(dir, host) {
  const intent = readStage(dir, 'deployment-intent');
  const doc = readStage(dir, 'load') || readStage(dir, 'deployment-ack');
  if ([intent, doc].some(stage => stage && stage.targetSha256 !== host.targetSha256))
    throw failure('HANDOFF_TARGET_MISMATCH', 'host', 'Use the originally selected Chrome profile, browser, target and origin.');
  if (doc && doc.documentSha256 !== host.documentSha256)
    throw failure('HANDOFF_DOCUMENT_MISMATCH', 'host', 'Use the original proven document. A replacement needs separate evidence.');
}

function verifyBehaviorContract(dir, hashes) {
  const behavior = readStage(dir, 'behavior');
  if (behavior && (behavior.probeSha256 !== hashes.probe || behavior.expectationSha256 !== hashes.expect))
    throw failure('HANDOFF_BEHAVIOR_CONTRACT_CHANGED', 'behavior', 'Use the original probe and expectation for this recorded behavior. Preserve a different contract separately.');
}

function prepare(dir, args, built, api) {
  if (readStage(dir, 'handoff')) throw failure('RECEIPT_EXISTS', 'handoff', 'Use resume on this sealed handoff.');
  const bytes = Object.fromEntries(Object.keys(limits).map(field => [field, localInput(args[field], field)]));
  if (digest(bytes.recipe) !== built.sourceProof?.recipeSha256) throw mismatch();
  if (!bytes.probe.toString('utf8').trim()) throw failure('HANDOFF_PROBE_INVALID', 'probe', 'Select the reviewed nonempty observation expression.');
  try { JSON.parse(bytes.expect); } catch { throw failure('HANDOFF_EXPECT_INVALID', 'expect', 'Use a JSON value for the expected observation.'); }
  const mapping = readStage(dir, 'deployment-intent')?.scriptPath || readStage(dir, 'load')?.scriptPath;
  if (mapping && args['script-path'] && args['script-path'] !== mapping)
    throw failure('SCRIPT_MAPPING_CHANGED', 'script-path', 'Use the deployment mapping already recorded.');
  const scriptPath = args['script-path'] || mapping;
  api.mappings(built.artifact, scriptPath);
  // Publish the pointer only after all four bounded, owner-only copies are complete.
  verifyOwner(dir, hostRecord(args.host));
  const hashes = Object.fromEntries(Object.entries(bytes).map(([field, data]) => [field, digest(data)]));
  verifyBehaviorContract(dir, hashes);
  const slot = 'handoff-' + randomUUID();
  const base = path.join(dir, slot);
  fs.mkdirSync(base, { mode: 0o700 });
  for (const [field, data] of Object.entries(bytes)) {
    fs.writeFileSync(path.join(base, names[field]), data, { flag: 'wx', mode: 0o600 });
  }
  verifyOwner(dir, hostRecord(path.join(base, names.host)));
  append(dir, 'handoff', { start: { cwd: 'this receipt directory', executable: 'node',
    argv: [path.resolve(__dirname, '../dol-dev.cjs'), 'dev-receipt', 'resume', '--receipt', '.'] }, slot, hashes, ...(scriptPath ? { scriptPath } : {}) });
  return { prepared: true, next: 'resume' };
}

function inputs(dir, handoff, built) {
  if (!/^handoff-[0-9a-f-]{36}$/.test(handoff.slot)) throw failure('HANDOFF_INVALID', 'handoff', 'Inspect the original private handoff manifest.');
  const base = path.join(dir, handoff.slot);
  directory(base);
  const files = {};
  for (const field of Object.keys(names)) {
    files[field] = path.join(base, names[field]);
    if (!/^[a-f0-9]{64}$/.test(handoff.hashes?.[field])) throw failure('HANDOFF_INVALID', field, 'Inspect the original handoff manifest.');
    localInput(files[field], field, handoff.hashes[field]);
  }
  if (handoff.hashes.recipe !== built.sourceProof?.recipeSha256) throw mismatch();
  verifyBehaviorContract(dir, handoff.hashes);
  if (handoff.scriptPath) files['script-path'] = handoff.scriptPath;
  // Follow only exclusively published bindings. A failed or racing bind cannot replace a prior record.
  let generation = 0;
  let binding;
  while ((binding = readStage(base, 'binding-' + (generation + 1)))) {
    if (!/^host-[0-9a-f-]{36}\.json$/.test(binding.name) || !/^[a-f0-9]{64}$/.test(binding.sha256))
      throw failure('HANDOFF_INVALID', 'host', 'Inspect the original binding record.');
    files.host = path.join(base, binding.name);
    localInput(files.host, 'host', binding.sha256);
    generation++;
  }
  const original = hostRecord(path.join(base, names.host));
  const host = hostRecord(files.host);
  if (host.targetSha256 !== original.targetSha256 || host.target.document.url !== original.target.document.url)
    throw failure('HANDOFF_TARGET_MISMATCH', 'host', 'Inspect the original owned target and exact URL.');
  verifyOwner(dir, host);
  return { files, host, base, generation };
}

async function assess(dir, ctx, built, api) {
  const { host, files } = ctx;
  const history = state(dir);
  const selection = api.mappings(built.artifact, files['script-path']);
  const current = await api.inspectBuild(host, selection);
  const comparison = api.compareSource(built, files.recipe);
  const intent = readStage(dir, 'deployment-intent');
  const locked = readStage(dir, 'load') || readStage(dir, 'deployment-ack');
  const causes = new Set(current.observations?.filter(item => item.status === 'unknown').map(item => item.reason));
  const loadReason = causes.size === 1 ? [...causes][0] : current.reason;
  const stale = current.reason === 'document-changed' || current.observations?.some(item => item.reason === 'document-changed');
  const beforeDispatch = intent?.documentSha256 === host.documentSha256;
  const proof = api.inspectProof(built, files.recipe, host, selection, stale || beforeDispatch ? { status: 'unknown' } : current);
  let advice;
  const unresolved = intent && !readStage(dir, 'load');
  if (comparison.source === 'needs-rebuild' && !unresolved) advice = decision('build-current-source-in-new-receipt', 'build-inputs-changed', 'inputs', 'Build the reviewed current inputs with new output paths and a new receipt.');
  else if (stale && locked) advice = decision('inspect-replacement-document', 'proven-document-ended', 'host', 'Keep the historical result and start separate verification for the replacement document.');
  else if (stale) advice = decision('rebind-original-target', 'document-changed', 'host', 'Explicitly bind the same browser, tab and exact URL.', 'rebind');
  else if (current.status === 'unknown') advice = decision('inspect-original-target', loadReason, 'host',
    loadReason === 'cdp-unavailable' ? 'Check the owned browser and whether this process may reach its loopback CDP endpoint. The cause is unconfirmed.'
      : 'Inspect the original target and the sealed script mapping. Resume after observation is available.');
  else if (beforeDispatch) advice = decision('inspect-pending-deployment', 'original-dispatch-document', 'host', 'Inspect the project deployment and original tab. Wait for independent load evidence before continuing.');
  else if (intent && current.status === 'mismatch' && unresolved) advice = decision('inspect-pending-deployment', 'pending-package-mismatch', 'host', 'Inspect the loaded package and original deployment. Preserve its uncertain outcome.');
  else if (comparison.source === 'needs-rebuild') advice = decision('build-current-source-in-new-receipt', 'build-inputs-changed', 'inputs', 'Build the reviewed current inputs with new output paths and a new receipt.');
  else if (comparison.source !== 'matched') advice = decision('inspect-source-comparison', comparison.sourceReason, 'recipe', 'Restore the declared checkout inputs and driver, then resume.');
  else if (current.status === 'mismatch') advice = decision('inspect-loaded-artifact', 'loaded-script-mismatch', 'artifact', 'Inspect the sealed ZIP and project deployment. A fresh dispatch requires a separate explicit decision.');
  else if (history.load !== 'matched') advice = decision('record-loaded-artifact', 'matching-live-script', 'load', 'Record independent load evidence on this document.', 'check-load');
  else if (history.behavior === 'failed') advice = decision('inspect-behavior-failure', 'recorded-behavior-failure', 'behavior', 'Inspect the preserved observation and expected value.');
  else if (proof.archives.status !== 'matched')
    advice = decision('inspect-local-archives', proof.archives.status === 'mismatch' ? 'archive-bytes-changed' : 'archive-unavailable',
      'artifact', 'Compare the original ZIP set with the build record. The historical page result does not verify a replacement archive. Do not replay deployment.');
  else if (history.behavior === 'passed') advice = decision('complete', 'original-document-and-source-match', 'behavior', 'Historical behavior passed on this document. The current check compared source and loaded script.');
  else advice = decision('verify-behavior', 'behavior-evidence-required', 'behavior', 'After any authorized project interaction, collect the reviewed observation or supply fresh Evidence with --evidence.', 'check-behavior');
  return { history, current: { ...comparison, ...proof, load: stale || beforeDispatch ? 'unknown' : current.status,
    ...(current.observations ? { artifacts: current.observations.map(({ role, status, reason }) =>
      ({ role, status: stale || beforeDispatch ? 'unknown' : status, ...(reason ? { reason } : {}) })) } : {}) }, ...advice };
}

async function handoff(command, args, api) {
  const dir = args.receipt;
  directory(dir);
  if (!readStage(dir, 'build-intent')) throw failure('HANDOFF_BUILD_INTENT_MISSING', 'receipt', 'Select the original receipt containing build-intent.json.');
  const history = state(dir);
  const built = readStage(dir, 'build');
  const failed = readStage(dir, 'build-failure');
  if (!built || failed) {
    const reason = failed?.code || 'build-incomplete';
    const hint = failed?.hint || 'Inspect the build driver and its output, then use a fresh receipt and fresh ZIP paths.';
    if (command !== 'resume') throw failure('BUILD_NOT_VERIFIED', failed?.field || 'build', hint);
    return { history, ...decision(history.next, reason, failed?.field || 'build', hint) };
  }
  if (command === 'prepare-handoff') return prepare(dir, args, built, api);
  const manifest = readStage(dir, 'handoff');
  if (!manifest) {
    const hint = 'The originating developer can seal the original recipe, host, probe and expectation with prepare-handoff.';
    if (command !== 'resume') throw failure('HANDOFF_NOT_PREPARED', 'handoff', hint);
    return { history, ...decision('prepare-handoff', 'original-inputs-not-sealed', 'handoff', hint) };
  }
  const ctx = inputs(dir, manifest, built);
  const view = await assess(dir, ctx, built, api);
  if (command === 'resume') return view;
  if (!args.step || args.step !== view.argv?.at(-1)) throw failure('HANDOFF_STEP_BLOCKED', 'step', view.hint);
  const local = { ...ctx.files, receipt: dir };
  if (args.evidence && args.step !== 'check-behavior') throw failure('RECEIPT_USAGE', 'evidence', 'Evidence applies to the behavior step.');
  if (args.step === 'rebind') {
    const name = 'host-' + randomUUID() + '.json';
    const out = path.join(ctx.base, name);
    try { await pc.bind(local.host, ctx.host.target.targetId, ctx.host.target.document.url, out); }
    catch { throw failure('HANDOFF_REBIND_UNCONFIRMED', 'host', 'Inspect the original browser, tab and exact URL. Preserve any pending deployment.'); }
    verifyOwner(dir, hostRecord(out));
    append(ctx.base, 'binding-' + (ctx.generation + 1), { name, sha256: digest(localInput(out, 'host')) });
    return { completed: 'rebind', next: 'resume' };
  }
  if (args.step === 'check-behavior') {
    local.evidence = args.evidence || path.join(dir, 'evidence-' + randomUUID());
    if (!args.evidence) {
      try { await pc.capture({ 'host-file': local.host, probe: local.probe, out: local.evidence }); }
      catch { throw failure('HANDOFF_CAPTURE_FAILED', 'evidence', 'Inspect the preserved capture in the receipt and reconfirm the original document.'); }
    }
  }
  return api.advance(args.step, local);
}

// A projection of the same assessment. Never fetch, run the probe, or advance the receipt here.
function summary({ history, current, next, reason, argv }) {
  const lines = [`构建记录：${history.build}　部署回执：${history.deployment}　历史行为：${history.behavior}`];
  if (history.deployment === 'unknown') lines.push('部署结果未确认。保留原回执，不自动重发。');
  if (current) {
    const identity = current.sourceIdentity;
    lines.push(`当前源码：${current.source}（按声明的输入与构建驱动核对）`);
    if (identity) {
      lines.push(`构建时 HEAD：${identity.buildHead}　工作区有改动：${identity.buildDirty ? '是' : '否'}`,
        `当前源 HEAD：${identity.currentHead}　工作区有改动：${identity.currentDirty ? '是' : '否'}`);
      if (identity.buildInputsSha256 !== identity.currentInputsSha256) lines.push('构建输入内容已变化。');
      if (!identity.driverMatched) lines.push('构建驱动已变化。');
    }
    lines.push(`本地 ZIP：${current.archives.status}`);
    for (const item of current.archives.files) {
      lines.push(`  ${item.role}：${item.status}　构建 SHA-256：${item.buildSha256}`);
      if (item.status !== 'matched') lines.push(`  当前 SHA-256：${item.currentSha256 ?? '无法核对'}`);
    }
    lines.push(`绑定文档的代表脚本：${current.load}（只核对脚本文本）`);
    lines.push(`绑定记录：目标 ${current.binding.targetSha256.slice(0,12)}，文档 ${current.binding.documentSha256.slice(0,12)}（摘要前缀）`);
    for (const item of current.scripts) lines.push(`  ${item.role}：${item.status}　观测文本 SHA-256：${item.observedTextSha256 ?? '无法核对'}`);
    if (history.behavior === 'passed') lines.push(next === 'complete'
      ? '原行为记录与这次核对的输入和文档对应。本次没有重跑行为。'
      : '旧行为通过仅供追溯，不能据此判定当前版本通过。');
  }
  const guidance = {
    'fix-build-and-start-new-receipt': '检查构建失败原因，修复后用新路径构建。',
    'inspect-build-interruption': '核对构建中断时留下的文件，保留原回执。',
    'prepare-handoff': '请用原构建配方、绑定、探针和预期封存交接材料。',
    'build-current-source-in-new-receipt': '输入已变，使用新目录为当前源码构建。',
    'inspect-replacement-document': '原文档已结束，单独验证新文档。',
    'rebind-original-target': '确认原标签页和地址，重新绑定文档。',
    'inspect-original-target': '核对原浏览器、文档和脚本来源。当前实载无法证明。',
    'inspect-pending-deployment': '核对原部署与原页面，等待独立实载证据。',
    'inspect-source-comparison': '核对原配方、源码和构建驱动。',
    'inspect-loaded-artifact': '页面脚本与预期不符，核对加载来源。',
    'inspect-local-archives': '核对原 ZIP 与构建摘要。不要将旧结果用于替换包。',
    'record-loaded-artifact': '在已绑定文档记录实载证据。',
    'inspect-behavior-failure': '核对已保留的行为观察与预期值。',
    'verify-behavior': '在授权范围内核验原问题的行为。',
    complete: '当前输入和现场与历史验证相符。'
  };
  lines.push(`下一步：${guidance[next] ?? next}（${reason}）`);
  if (argv) lines.push(`在原回执目录中按需执行：node "$CLI" ${argv.join(' ')}`);
  return lines.join('\n');
}

module.exports = { handoff, summary };
