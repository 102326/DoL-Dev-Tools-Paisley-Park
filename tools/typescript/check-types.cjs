// Generated from check-types.cts by TypeScript 6.0.2; source-lf-sha256=21a3304f41e795be3fdf5d1c80e0f2ca2bb64a13b768a12990d455d6fa475ddf
'use strict';
Object.defineProperty(exports, "__esModule", { value: true });
const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), assert = require('node:assert/strict'), { spawnSync } = require('node:child_process');
const compiler = process.env.PAISLEY_TSC || require.resolve('typescript/bin/tsc');
const typeRoots = process.env.PAISLEY_TYPE_ROOTS || path.join(__dirname, 'node_modules/@types');
const root = path.resolve(__dirname, '../..'), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'paisley-types-'));
const from = (relative) => JSON.stringify(path.join(root, relative));
try {
    const imports = `import type {Kind,Code,Result,Candidate} from ${from('scripts/lib/source-find.cjs')};\n` +
        `import type {ResolverCode,ResolverStage,Resolution,ResolverEnvironment} from ${from('.agents/skills/dol-dev-tools-paisley-park/scripts/resolve.cjs')};\n` +
        `import type diagnostic = require(${from('scripts/lib/diagnostics.cjs')});\nimport type target = require(${from('scripts/lib/runtime-target.cjs')});\n` +
        `import type transport = require(${from('scripts/lib/cdp.cjs')});\n` +
        `import type integration = require(${from('scripts/lib/integration.cjs')});\n` +
        `import type execution = require(${from('scripts/lib/execution-context.cjs')});\nimport type hostModule = require(${from('scripts/lib/chrome-host.cjs')});\n` +
        `import type launcher = require(${from('scripts/lib/chrome-launch.cjs')});\nimport type session = require(${from('scripts/lib/pc-session.cjs')});\nimport type http = require(${from('scripts/lib/pc-http.cjs')});\nimport type hostOptions = require(${from('scripts/lib/host-options.cjs')});\n` +
        `import type collectors = require(${from('scripts/lib/collectors.cjs')});\nimport type files = require(${from('scripts/lib/owned-files.cjs')});\n` +
        `import dom = require(${from('scripts/lib/dom.cjs')});\nimport css = require(${from('scripts/lib/css.cjs')});\n` +
        `import type inspector = require(${from('scripts/lib/browser/inspectors.cjs')});\n` +
        `import type boundPage = require(${from('scripts/lib/bound-page.cjs')});\nimport type performance = require(${from('scripts/lib/performance.cjs')});\n` +
        `import type doctor = require(${from('scripts/lib/doctor.cjs')});\n` +
        `import type android = require(${from('scripts/android-inspect.cjs')});\nimport type support = require(${from('scripts/lib/support.cjs')});\nimport evaluator = require(${from('scripts/adb-evaluate.cjs')});\n` +
        `import action = require(${from('scripts/lib/action.cjs')});\n` +
        `import type journey = require(${from('scripts/lib/journey.cjs')});\nimport type chromeEvidence = require(${from('scripts/lib/chrome-evidence.cjs')});\n` +
        `import type evidence = require(${from('scripts/lib/evidence.cjs')});\n` +
        `import type series = require(${from('scripts/lib/performance-series.cjs')});\nimport type processes = require(${from('scripts/lib/process-memory.cjs')});\nimport type layout = require(${from('scripts/lib/native-layout.cjs')});\n` +
        `import type viewport = require(${from('scripts/lib/viewport.cjs')});\nimport type matrix = require(${from('scripts/lib/matrix.cjs')});\n` +
        `import type environment = require(${from('scripts/lib/environment.cjs')});\nimport type environmentProbe = require(${from('scripts/lib/browser/environment.cjs')});\n` +
        `import lifecycle = require(${from('scripts/lib/app-lifecycle.cjs')});\nimport deep = require(${from('scripts/lib/deep.cjs')});\nimport recorder = require(${from('scripts/lib/recorder.cjs')});\nimport timeline = require(${from('scripts/lib/timeline.cjs')});\nimport cli = require(${from('scripts/dol-dev.cjs')});\n`;
    const args = ['--noEmit', '--strict', '--target', 'ES2022', '--lib', 'ES2022', '--module', 'Node16', '--moduleResolution', 'Node16', '--types', 'node', '--typeRoots', typeRoots];
    const run = (source, extraImports = '') => { const file = path.join(tmp, 'contracts.mts'); fs.writeFileSync(file, imports + extraImports + source); return spawnSync(process.execPath, [compiler, ...args, file], { encoding: 'utf8' }); };
    const positive = run("const stage: diagnostic.Stage='pc.document'; const code: diagnostic.Code='PC_DOCUMENT_CHANGED';\nconst original: target.Android={serial:'synthetic',package:'com.example.fixture',userId:'0',targetId:123};\nconst host: target.Chrome['host']='chrome'; const kind:Kind='passage';\n");
    assert.equal(positive.status, 0, positive.stdout + positive.stderr);
    const negative = run("const kind:Kind='regex'; const code:Code='RAW_EXCEPTION'; const outcome:Result['outcome']='matched'; const role:Candidate['basis'][number]['role']='executed';\n" +
        "const resolverCode:ResolverCode='RAW_EXCEPTION'; const resolverStage:ResolverStage='resolve.guess'; const version:Resolution['version']=26; const env:ResolverEnvironment={DOL_DEV_TOOLS_HOME:42};\n" +
        "const diagnosticCode:diagnostic.Code='RAW_EXCEPTION'; const diagnosticStage:diagnostic.Stage='database.root';\n" +
        "const host:target.Chrome['host']='android'; const serial:target.Android['serial']=42; const androidHost:target.Android['host']='android'; const processId:target.Chrome['processId']='123';\n" +
        "const transportCode:transport.ErrorCode='RAW_EXCEPTION'; const open:ReturnType<transport.Client['isOpen']>='open'; const event:transport.OnEvent=(method:number)=>{};\n" +
        "async function unvalidated(client:transport.Client){const data=await client.evaluate('1');return data.value}\n" +
        "const packet:integration.Result={status:'available',data:{status:'available'},moduleSha256:['not-a-string']}; const reason:integration.FailureReason=['integration-load-failed']; const status:integration.Status='complete';\n" +
        "declare const probe:integration.ProbeClient;probe.close();\ndeclare const bound:execution.BoundClient;bound.close(); const cleanup:execution.CleanupResult['status']='deleted'; const context:execution.Context={};\nasync function rawHost(host:InstanceType<typeof hostModule.ChromeHost>){const data=await host.evaluate('1');return data.value}\nconst mode:launcher.Options['mode']='android'; const digest:session.OwnedRecord['resourceDigest']=['a']; const bytes:http.Resource['bytes']='text'; declare const owned:hostOptions.Record;owned.executable;\nconst networkStatus:collectors.NetworkEvent['status']='200';const cleanupResult:ReturnType<ReturnType<typeof files.owned>['cleanup']>='yes';\ndom.expression(42);const nodeId:ReturnType<typeof dom.snapshot>['nodes'][number]['id']=42;const contractLimits=css.contract({}).limits;const display:string=css.contract({}).nodes[0].style.display;\nconst inspectMode:inspector.Mode='storage';\nconst badPage:boundPage.Page['documentHash']=42;const pageHost:boundPage.Page['host']='browser';const memory:ReturnType<typeof performance.memory>['pssKb']='12';\nconst doctorStatus:doctor.Check['status']='healthy';\nconst processStatus:android.Check['status']='complete';declare const projected:ReturnType<typeof support.support>;const incident:string=projected.incidentId;async function rawEvaluation(){const data=await evaluator.evaluate('http://127.0.0.1:9222','1');return data.value}\nconst missingInput:action.Action={type:'web-input',selector:'#fixture'};const wrongNativeField:action.Action={type:'back',selector:'#fixture'};const actionStatus:action.Completed['status']='verified';\nconst mixedWait:journey.Step={type:'wait',milliseconds:1,selector:'#fixture'};const capture:journey.Checkpoint['capture']=['tap'];declare const shot:chromeEvidence.Screenshot;const screenshotBytes:string=shot.binary;const cancelled:journey.Report['remoteCancellationGuaranteed']=true;\nconst evidenceStatus:evidence.Manifest['status']='game-complete';const stepStatus:evidence.StepStatus='unavailable';declare const artifact:evidence.Artifact;const safePath:string=artifact.filename;\nconst seriesStatus:series.Sample['status']='verified';const processStatus2:processes.Report['collectorStatus']='complete';const offScreen:layout.Node['offScreen']='false';\nconst only:evidence.Options['only']='dom';const baseline:viewport.Plan['baseline']='custom';const matrixStatus:matrix.Entry['status']='available';\nconst environmentIncomplete:environment.Contract['incomplete']='yes';const modEnabled:environmentProbe.Snapshot['mods']['items'][number]['enabled']=true;\nconst lifecycleText:string=lifecycle.contract({}).incomplete;const runnable:true=recorder.candidate({},'#synthetic').isExecutable;recorder.snapshot('#synthetic','100');async function toolFacts(){const sensitive:string=({} as Awaited<ReturnType<typeof deep.bugreport>>).metadata.sensitive;const measured:number=(await timeline.collect({} as Parameters<typeof timeline.collect>[0])).capabilities;await cli.main([42]);}\n");
    assert.equal(negative.status, 2, 'negative controls must fail compilation');
    const expected = { TS18046: 3, TS2322: 58, TS2339: 4, TS2345: 2, TS2740: 1 };
    const counts = {};
    for (const [, code] of negative.stdout.matchAll(/error (TS\d+):/g))
        counts[code] = (counts[code] ?? 0) + 1;
    assert.deepEqual(counts, expected, negative.stdout);
    console.log('PASS: authoritative CJS types and 68 negative controls for shared tools.');
}
finally {
    fs.rmSync(tmp, { recursive: true, force: true });
}
