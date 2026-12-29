'use strict';
// Portable handoff. Only named sources and the installable ZIP cross machines.
// No Git checkout, build invocation, deployment or browser is required to inspect it.
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { isDeepStrictEqual } = require('node:util');
const { readBytes, readStage, digest, failure, append } = require('./dev-receipt-store.cjs');
const { archiveIdentity, hostRecord, inspect } = require('./dev-receipt-load.cjs');

const MiB = 1024 * 1024;
const python = () => process.env.DOL_PYTHON || (process.platform === 'win32' ? 'python' : 'python3');
function need(ok, field, hint = 'Use a reviewed ge.json with relative, portable file names.') {
  if (!ok) throw failure('DELIVERY_INVALID', field, hint);
}
function fileName(name) {
  need(typeof name === 'string' && name.length && name.length <= 240 && name === name.normalize('NFC') &&
    !/[\\:*?"<>|\x00-\x1f\x7f]/u.test(name) && name.split('/').every(part =>
      part && !/^[. ]|[. ]$|^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(part) &&
      !/^(node_modules|artifacts|browser-profile|cookies|login data|local state|host\.json)$/i.test(part) &&
      !/\.(sqlite\d?|db|save|log|pem|key|keystore|jks|apk|zip)$/i.test(part)), 'files',
    'Use explicit portable source names. Exclude private data, logs, credentials, dependencies and build outputs.');
  return name;
}
function readPlan(dir) {
  let plan;
  try { plan = JSON.parse(readBytes(path.join(dir, 'ge.json'), 65536)); }
  catch { throw failure('DELIVERY_PLAN', 'file', 'Provide a regular ge.json file with valid JSON.'); }
  need(plan?.schemaVersion === 1 && Object.keys(plan).every(k =>
    ['schemaVersion','files','notes','scriptMember','scriptPath','transformation','build'].includes(k)), 'schemaVersion');
  need(Array.isArray(plan.files) && plan.files.length > 0 && plan.files.length <= 512, 'files');
  const names = ['ge.json', fileName(plan.notes), ...plan.files.map(fileName)];
  need(new Set(names.map(v => v.toLowerCase())).size === names.length, 'files', 'List unique paths. Keep notes and ge.json out of files.');
  need(plan.build === undefined || plan.build === 'receipt', 'build');
  need(plan.build ? fileName(plan.scriptMember) : plan.files.includes(plan.scriptMember), 'scriptMember',
    'Select a representative JavaScript member from the installable ZIP.');
  need(typeof plan.scriptPath === 'string' && /^\/[^/\\#\s][^\\#\s]*$/u.test(plan.scriptPath), 'scriptPath');
  need(['utf8','utf8-strip-bom','utf8-inline-html'].includes(plan.transformation ?? 'utf8'), 'transformation');
  return { plan, names };
}
function entry(root, name) {
  const source = path.join(root, name);
  try {
    if (fs.realpathSync(source) !== source) throw Error();
    return readBytes(source, 64 * MiB);
  } catch { throw failure('DELIVERY_SOURCE', 'files', 'Check the named sources and notes. Use regular files without symlinks.'); }
}
function sources(dir, names, dest) {
  let total = 0;
  return names.map(name => {
    const bytes = entry(dir, name);
    need((total += bytes.length) <= 256 * MiB, 'files', 'Reduce source selection to 256 MiB.');
    if (dest) {
      fs.mkdirSync(path.dirname(path.join(dest, name)), {recursive:true, mode:0o700});
      fs.writeFileSync(path.join(dest, name), bytes, {flag:'wx', mode:0o600});
    }
    return { name, size:bytes.length, sha256:digest(bytes) };
  });
}
function direct(source, file, plan) {
  // Use the same Python installation as archiveIdentity. Stable metadata makes
  // identical ready-to-ship members reproducible without invoking a project script.
  const run = spawnSync(python(), ['-I','-X','utf8','-c',
    'import sys,json,zipfile\nfrom pathlib import Path\n' +
    'with zipfile.ZipFile(sys.argv[1],"x") as z:\n' +
    ' for name in json.load(sys.stdin):\n' +
    '  z.writestr(zipfile.ZipInfo(name),Path(name).read_bytes(),compress_type=zipfile.ZIP_DEFLATED,compresslevel=6)', file],
    {cwd:source, input:JSON.stringify([...plan.files].sort()), encoding:'utf8', timeout:120000, windowsHide:true});
  need(run.status === 0, 'python', 'Check Python 3, ZIP support and free space. DOL_PYTHON selects the interpreter.');
}
function fromBuild(root, plan, args, file, api) {
  const built = readStage(args.receipt, 'build');
  const { r } = api.recipe(args.recipe);
  need(built?.status === 'built' && r.schemaVersion === 1 && fs.realpathSync(r.root) === root &&
    api.compareSource(built, args.recipe).source === 'matched', 'receipt',
    'Check the original single-ZIP receipt, recipe and inputs. Rebuild drifted sources.');
  const driver = path.relative(root, r.driver).split(path.sep).join('/');
  need([...r.inputs, driver].every(v => plan.files.includes(v)), 'files', 'Include all build inputs and the reviewed driver.');
  const bytes = readBytes(r.artifact, 64 * MiB);
  need(digest(bytes) === built.artifact.sha256 && r.scriptMember === plan.scriptMember &&
    r.scriptPath === plan.scriptPath && r.transformation === (plan.transformation ?? 'utf8'), 'recipe',
    'Select the original artifact and representative mapping. Do not relabel a changed ZIP.');
  fs.writeFileSync(file, bytes, {flag:'wx', mode:0o600});
  return { driver, graph:built.graph, inputSha256:built.inputs.sha256, recipeSha256:built.sourceProof.recipeSha256 };
}
function inventory(root, compareMembers = false) {
  const source = path.join(root, 'source');
  need(fs.realpathSync(source) === source, 'source');
  const {plan,names} = readPlan(source);
  const inputs = sources(source, names);
  const archive = archiveIdentity(path.join(root, 'mod.zip'), plan.scriptMember, python(), plan.transformation ?? 'utf8');
  if (!plan.build && compareMembers) {
    const expected = inputs.slice(2).sort((a,b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0);
    need(isDeepStrictEqual(expected, [...archive.members].sort((a,b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0)),
      'mod.zip', 'ZIP members differ from the delivered source. Preserve the original and build a new copy.');
  }
  return {inputs, archive, scriptPath:plan.scriptPath};
}
function pack(args, api) {
  need(path.basename(args.file) === 'ge.json', 'file');
  const root = fs.realpathSync(path.dirname(args.file));
  const initial = digest(entry(root, 'ge.json'));
  const {plan,names} = readPlan(root);
  need(plan.build ? args.recipe && args.receipt : !args.recipe && !args.receipt, 'build',
    'For compiled projects use build "receipt" with --recipe and --receipt. Otherwise list ready ZIP members.');
  const out = path.resolve(args.out);
  try { fs.mkdirSync(out,{mode:0o700}); }
  catch { throw failure('DELIVERY_OUTPUT', 'out', 'Select a fresh directory in an existing parent. Preserve earlier deliveries.'); }
  const dir = fs.realpathSync(out);
  const source = path.join(dir,'source');
  const file = path.join(dir,'mod.zip');
  const inputs = sources(root, names, source);
  need(inputs[0].sha256 === initial && inputs[1].size > 0, 'notes', 'Include nonempty handoff notes and keep the plan stable.');
  const build = plan.build ? fromBuild(root,plan,args,file,api) : direct(source,file,plan);
  const identity = inventory(dir,true);
  need(isDeepStrictEqual(inputs,identity.inputs) && isDeepStrictEqual(inputs,sources(root,names)),
    'files', 'Sources changed during packaging. Stabilize inputs and use a new output.');
  append(dir, 'delivery', {toolVersion:require('../../package.json').version, ...identity, build,
    checked:'declared-files-only', load:'not-checked', behavior:'not-checked'});
  return {status:'packed', source:'source/ge.json', notes:'source/'+plan.notes, install:'mod.zip',
    sha256:identity.archive.sha256, members:identity.archive.members.length, load:'not-checked', behavior:'not-checked'};
}
async function verify(args) {
  const dir = fs.realpathSync(args.from);
  const saved = readStage(dir,'delivery');
  need(saved?.schemaVersion === 1, 'delivery.json', 'Use a finished delivery. A directory without delivery.json may be interrupted.');
  const current = inventory(dir);
  const source = isDeepStrictEqual(saved.inputs,current.inputs) && saved.scriptPath === current.scriptPath ? 'matched' : 'changed';
  const artifact = isDeepStrictEqual(saved.archive,current.archive) ? 'matched' : 'changed';
  const result = {source, artifact, sha256:current.archive.sha256, load:'not-checked', behavior:'not-checked'};
  if (args.host && source === 'matched' && artifact === 'matched') {
    const host = hostRecord(path.resolve(args.host));
    const observed = await inspect(host,current.scriptPath,current.archive.representative.comparableTextSha256);
    // CDP collection is asynchronous. A replacement on disk cannot inherit this observation.
    const after = inventory(dir);
    if (!isDeepStrictEqual(after.inputs,current.inputs)) result.source = 'changed';
    if (!isDeepStrictEqual(after.archive,current.archive)) result.artifact = 'changed';
    result.load = observed.status;
    result.reason = observed.reason;
    // Keep the exact receipt-origin digest for existing build records.
    // Expose the same observation identity as play session/history as well.
    result.document = require('./bound-page.cjs').digest(host.target);
    result.documentSha256 = host.documentSha256;
    result.coverage = 'representative-script-only';
  }
  if (result.source !== 'matched' || result.artifact !== 'matched' || (args.host && result.load !== 'matched')) process.exitCode = 2;
  return result;
}
module.exports = {pack,verify};
