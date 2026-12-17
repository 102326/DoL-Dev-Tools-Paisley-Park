// Generated from dol-dev.cts by TypeScript 6.0.2; source-lf-sha256=b077c6e8f3efc523d17f46e3a9008f6ed0fa1e502ad65a16166213d6c8a12a3b
"use strict";
const fs = require('node:fs');
const path = require('node:path');
const { randomUUID, createHash } = require('node:crypto');
const { evidence } = require('./lib/evidence.cjs');
const state = require("./lib/state-diff.cjs");
const pages = require("./lib/bound-page.cjs");
const pc = require("./lib/pc-session.cjs");
const dom = require('./lib/dom.cjs');
const css = require('./lib/css.cjs');
const environment = require('./lib/environment.cjs');
const timeline = require('./lib/timeline.cjs');
const inspectors = require('./lib/inspectors.cjs');
const { redact } = require('./lib/privacy.cjs');
const { doctor } = require('./lib/doctor.cjs');
const { support } = require('./lib/support.cjs');
const { version, displayName } = require('../package.json');
const usage = {
    doctor: 'doctor --out NEW_JSON [--target android:SERIAL/PACKAGE] [--endpoint LOCAL_CDP]',
    install: `install --out NEW_SKILL_DIRECTORY_NAMED_dol-dev-tools-paisley-park
  Check with node .agents/skills/dol-dev-tools-paisley-park/scripts/resolve.cjs --diagnose --skill ABS_SKILL_DIR`,
    host: `host start --file ABS_HTML --chrome ABS_CHROME --port PORT --mode visible|headless --out NEW_DIR
    [--resources ABS_MANIFEST] [--resume-from ABS_OLD_HOST_JSON] [--allow-resource-update yes]
    Keep running. Ctrl+C stops the owned browser and server. Profile retained.
  host pages --target chrome:HOST_JSON
  host bind --target chrome:HOST_JSON --target-id ID --url EXACT_URL --out NEW_HOST_JSON
  host inspect --endpoint LOCAL_CDP --out NEW_JSON
  host android --serial SERIAL --out NEW_DIR --allow-helper yes   (Android CLI capture and layout)`,
    snapshot: `snapshot --target TARGET --only dom,css,storage,env [--scope SELECTOR] --out NEW_DIR
    Select one or more. Android also supports lifecycle. Scope defaults to body.
    For unassociated read-only CDP replace --target with --endpoint LOCAL_CDP --target-id ID.
  snapshot --only state --target TARGET --out NEW_DIR [--paths '$money,$kit'] [--ignore '$clock,$kit.tick']
    Local state.json. Use --show-strings yes only with explicit --paths. Android needs --target-id.
  snapshot --only page --target chrome:HOST_JSON --out NEW_DIR [--scope SELECTOR] [--probe ABS_REVIEWED_JS]
    Local debug view with DOM, CSS, screenshot and events.`,
    evidence: `evidence --target TARGET --out NEW_DIR [--profile standard|capture|performance|series|memory|layout|logcat|record|bugreport]
    [--include dom,css,storage,env,processes,lifecycle,layout,web-performance] [--scope SELECTOR] [--window-ms 1000]
    [--css yes] [--storage yes] [--environment yes] [--inspectors selector-health,accessibility,overlays,scroll,ownership,hitboxes]
    [--timeline-ms N] [--observer-instrumentation yes] [--web-performance yes] [--repro NOTE_JSON]
    [--logcat-seconds N] [--record-seconds N] [--integration soft-and-wet] [--integration-file REVIEWED.cjs]
  evidence --profile series --target ANDROID --out NEW_DIR [--samples 3] [--interval-ms 1000] [--webview yes]
  evidence --profile logcat --target ANDROID --out NEW_DIR [--seconds N]
  evidence --profile record --target ANDROID --out NEW_DIR [--seconds N]
  evidence --profile performance --deep --target ANDROID --seconds 10 --out NEW_DIR --sensitive yes
    --full and bugreport also require --sensitive yes. Native layout requires --allow-helper yes.
  evidence share --from EVIDENCE_DIR --out NEW_DIR [--include-screenshot yes]
  evidence report --from EVIDENCE_OR_SUPPORT_DIR --out NEW_DIR
  evidence timeline --from EVIDENCE_OR_JOURNEY_DIR --out NEW_DIR
  evidence reference --from COMPLETE_DIR --out NEW_DIR [--label SLUG] [--snapshots dom-contract,css-contract,environment,storage]
    Example: evidence reference --from artifacts/after --out artifacts/reference --snapshots css-contract
    Add --css yes when collecting the original evidence. Use a complete capture and a new output directory.`,
    diff: `diff BEFORE AFTER --out NEW_DIR [--tolerance 8] [--region x,y,width,height]
    Compare state.json from the same document. Optional --ignore '$clock,$kit.tick' filters subtrees.
    For reviewed local state keys, --sample-paths yes lists up to three changed paths without values.
    Match two snapshot JSON files, Evidence/Journey directories or PNGs (optional Python + Pillow).
    Check scope, incomplete fields and comparable counts. File changes alone do not prove a fix.`,
    audit: `audit --mode selector-health|accessibility|overlays|scroll|ownership|hitboxes --target TARGET --scope SELECTOR --out NEW_JSON
  audit --mode patch --passage NAME --target TARGET [--widget NAME] [--rules JSON] --out NEW_DIR
    Offline use --input INTEGRATION_JSON alone or --file PASSAGE_TEXT --rules JSON in place of target.
  audit --mode canvas --scope SELECTOR --target TARGET [--model Renderer.current] [--layer-offset N] --out NEW_DIR
    Optional temporary draw tracing: --observer-instrumentation yes --test-environment yes [--milliseconds 1000]
  audit --mode cascade --target TARGET --scope SELECTOR --property color --out NEW_DIR
    Bound audits require --target-id on Android. Partial coverage exits 2. See docs/MOD_AUDIT.md.
  audit --mode overlay --input HITBOX_JSON --out NEW_SVG [--minimum-css-px 44]
  audit --mode leak --target TARGET --out NEW_JSON [--detached yes]
  audit --mode timeline --target TARGET --scope SELECTOR --milliseconds 1000 --out NEW_JSON [--observer-instrumentation yes]
  audit --mode contact-sheet --target TARGET --out NEW_DIR --test-environment yes --exclusive-metrics yes [--plan]
    Three CSS viewports at 100/120/150% root font. PNG assembly uses optional Python and Pillow (DOL_PYTHON).
  audit --mode viewport --file PLAN_JSON --target TARGET --out NEW_DIR --test-environment yes --exclusive-metrics yes [--plan]
    Standalone inspections also accept --endpoint LOCAL_CDP --target-id ID. No device equivalence.`,
    source: `source --root ABS_SOURCE --file QUERY_JSON --out NEW_JSON [--revision REVIEWED_REF]
    Example QUERY_JSON: {"schemaVersion":1,"clues":[{"kind":"selector","value":"#passages"}]}
    Passage/widget/text/selector/event/symbol/path. Partial result exits 2. See schemas/source-find-query-v1.schema.json.`,
    star: `star watch (--target TARGET | --goal DIR) --test-environment yes --out NEW_DIR [--seconds 60]
    Wait 1..3600 s. Quiet 0 (no files), first incident 2 (private evidence), interrupted capture 1.
    Inspect incident.json for focus, passage, center hits, mutation bursts or slow replies.
    If binding is lost, review the partial manifest. No screenshot from another document.`,
    inject: `inject --target TARGET --test-environment yes --css REVIEWED.css --out NEW_DIR
    [--asset LOCAL.webp|LOCAL.png] [--token NAME]   (CSS var(--NAME), default --ge-asset)
    [--watch SECONDS]   (Chrome only, 1..3600 s, reload changed CSS/images, remove on exit)
  inject --target TARGET --test-environment yes --revert ORIGINAL_PREVIEW_DIR --out NEW_DIR
    An asset can also override an existing token without a CSS file. Android requires --target-id ID.
    Open compare.html locally. Revert only removes the exact style in the same document.`,
    project: 'project live --help for build, preview and verification. project resume --receipt . [--format text] is read-only.',
    play: `play observe --target TARGET --out NEW_DIR [--gameplay yes] [--shop yes]
  play action | journey --file REVIEWED_JSON --target TARGET --out NEW_DIR --test-environment yes [--plan]
    Optional --state-diff yes [--paths '$money,$kit'] [--ignore '$clock'] [--show-strings yes]
    Net state changes for bound web actions. Review coverage in state-diff.json or step-N-state-diff.json.
    Chrome single actions include diff.json. Optional --scope SELECTOR and --probe ABS_REVIEWED_JS.
    Android protected steps use --authorization-file SCOPE_JSON --store ORIGINAL_SQLITE. No automatic replay.
  play record --target TARGET --scope SELECTOR --milliseconds 1000 --out NEW_JSON
  play matrix --file REVIEWED_JSON --out NEW_DIR --test-environment yes [--plan]
  play start --file GOAL_JSON --target TARGET --out NEW_DIR --test-environment yes [--store ABS_SQLITE]
  play step --goal DIR --test-environment yes [--file ACTION_JSON --intent INTENT] [--resume yes]
  play status --goal DIR [--format text|json]
  play request|propose|dispatch|resume|reconcile|checkpoint|cancel --goal DIR --test-environment yes
    propose and checkpoint require --file JSON. Preserve original Store, target, budgets and unknown effects.`,
};
const targetHelp = `TARGET = chrome:HOST_JSON or android:SERIAL/PACKAGE [--target-id ID] [--webview-socket VERIFIED_PID_SOCKET]
Use authorized isolated targets. Keep screenshots, page state and logs private. Inspect before sharing.`;
const summary = `${displayName} ${version}
  环境与连接  doctor  install  host
  观察与质检  snapshot  evidence  diff  audit
  源码与接手  source  project
  试玩与恢复  play  star  inject

<command> --help  ·  --help all  ·  --version  ·  README.md  ·  README.en.md
${targetHelp}
核对原任务的未决动作请用 play status --goal DIR`;
const invalid = (code = 'INVALID_CLI_ARGUMENTS') => Object.assign(Error('Invalid command input'), { code });
const sessions = ['request', 'propose', 'dispatch', 'resume', 'reconcile', 'checkpoint', 'cancel', 'status'];
const targetFlags = ['--target', '--target-id', '--webview-socket'];
function selectTarget(options) {
    if (options.target === undefined)
        return;
    if (['host', 'host-file', 'serial', 'package', 'endpoint'].some(k => options[k] !== undefined))
        throw invalid('INVALID_TARGET');
    const value = options.target;
    const android = /^android:([\w.:-]{1,128})\/([A-Za-z][A-Za-z0-9_]*(?:\.[A-Za-z][A-Za-z0-9_]*)+)$/.exec(value);
    if (android) {
        options.serial = android[1];
        options.package = android[2];
    }
    else if (value.startsWith('chrome:') && value.slice(7).trim() && !options['webview-socket']) {
        options.host = 'chrome';
        options['host-file'] = path.resolve(value.slice(7));
    }
    else
        throw invalid('INVALID_TARGET');
    delete options.target;
}
function selectList(input, allowed) {
    if (typeof input !== 'string')
        throw invalid('INVALID_SELECTION');
    const list = input.split(',');
    if (new Set(list).size !== list.length || list.some(k => !allowed.includes(k)))
        throw invalid('INVALID_SELECTION');
    return list;
}
function parse(args, allowed) {
    const options = Object.create(null);
    while (args.length) {
        const flag = args.shift();
        if (flag === '--seconds' && !allowed.includes(flag))
            throw Object.assign(Error('Option not applicable'), { code: 'CLI_OPTION_NOT_APPLICABLE' });
        if (['--deep', '--full', '--plan'].includes(flag) && allowed.includes(flag) && !Object.hasOwn(options, flag.slice(2))) {
            options[flag.slice(2)] = true;
            continue;
        }
        if (!allowed.includes(flag) || Object.hasOwn(options, flag.slice(2)) || !args.length)
            throw Object.assign(new Error('Unknown, duplicate or incomplete option'), { code: 'INVALID_CLI_ARGUMENTS' });
        if (args[0].startsWith('--'))
            throw invalid();
        options[flag.slice(2)] = args.shift();
    }
    selectTarget(options);
    return options;
}
function sessionSummary(s) {
    const lines = ['本地会话记录，未重新观察游戏。'];
    if (!('pendingEffects' in s))
        return [...lines, '旧版只读记录，不自动迁移。', s.pending ? '存在未决操作，请保留原始证据，不重放。' : '不能据此判断当前游戏状态。'].join('\n');
    lines.push(`本次任务：${s.status} · 动作预留 ${s.actions} 次 · 观察 ${s.observations} 次。`);
    if (s.status === 'completed')
        lines.push(s.actions === 0 ? '零动作完成，状态已满足，不能证明本次执行过操作。' : '目标已满足。核对具体操作请看原尝试的结果证明。');
    const pending = s.pendingEffects;
    if (pending.count) {
        const mine = pending.items.filter(e => e.owner === 'current-session').length;
        const other = pending.items.filter(e => e.owner === 'other-session').length;
        lines.push(`同一目标未决 ${pending.count} 项${pending.truncated ? '（仅列出前 32 项）' : ''}。已列出本会话 ${mine} 项、其他会话 ${other} 项、归属未知 ${pending.items.length - mine - other} 项。`);
        lines.push('用 JSON 核对所属会话和原始回执。未确认结果前不要重放。');
    }
    else if (s.status === 'active') {
        lines.push(s.phase === 'ready' ? '已有提案，核对当前目标与授权后再决定是否派发。' :
            s.phase === 'waitingDecision' ? '等候决策。原宿主查看当前请求，新宿主先接管再取新请求。' : '核对目标后获取新观察。');
    }
    else if (s.status === 'paused' && s.reason === 'star-jump-unknown-inspect') {
        lines.push('旧回场结果未知，不要重放。保留原任务和回场目录，先核对原现场与回执，租约到期后用 play resume 重新观察。');
    }
    else if (s.status === 'paused' && s.reason === 'star-restored-observe-again') {
        lines.push('回场已核对，旧决策已失效。确认现场后用 play resume 重新观察。');
    }
    else if (s.status === 'paused' && s.reason === 'star-not-dispatched-observe-again') {
        lines.push('本次回场未派发，已预留动作预算。核对目标后用 play resume 重新观察。');
    }
    else if (s.status !== 'completed')
        lines.push('查看 JSON 中的原因与检查点，保留已有结果。');
    if (s.historicalPendingEffects.length)
        lines.push(`另有旧资源代次未决 ${s.historicalPendingEffects.length} 项，保留原记录。`);
    return lines.join('\n');
}
function snapshotHint(steps) {
    const flags = [];
    if (steps.includes('css-contract') || steps.includes('dom-contract'))
        flags.push('--scope SELECTOR');
    if (steps.includes('css-contract'))
        flags.push('--css yes');
    if (steps.includes('environment'))
        flags.push('--environment yes');
    if (steps.includes('storage'))
        flags.push('--storage yes');
    return flags.join(' ');
}
function errorMessage(value) {
    const error = value;
    const detail = require('./lib/diagnostics.cjs').describe(error);
    if (detail)
        return `[${detail.code} stage=${detail.stage}] ${detail.method ? 'method=' + detail.method + '; ' : ''}${detail.field ? 'field=' + detail.field + ': ' : ''}${detail.reason ? 'reason=' + detail.reason + '; ' : ''}${detail.hint}`;
    const known = {
        CANVAS_LAYER_RANGE: ['audit.canvas', 'field=layer-offset: choose a non-negative layer index below the layer count. Use layerWindow.nextOffset from the previous read.'],
        CANVAS_MODEL: ['audit.canvas', 'field=model: choose a data path such as Renderer.current with layers and the selected canvas or context.'],
        CANVAS_OPT_IN: ['audit.canvas', 'Use --observer-instrumentation yes --test-environment yes only in a disposable copy. Optional --milliseconds 100..10000.'],
        CANVAS_ACTIVE: ['audit.canvas', 'A draw observer already owns this page. Let the current capture finish first.'],
        CANVAS_CAPTURE: ['audit.canvas', 'Check the original document and observer cleanup. Do not replace another observer or reuse an unconfirmed page.'],
        PATCH_QUERY: ['audit.patch', 'field=passage: select one exact Passage and an optional simple --widget name.'],
        PATCH_RULES: ['audit.patch', 'field=rules: provide 1..32 reviewed findString or findRegex checks. No replacements or callbacks.'],
        PATCH_AUDIT_INPUT: ['audit.patch', 'field=input: use one integration-N.json or supply --file with one bounded UTF-8 passage and --rules.'],
        AUDIT_SCOPE: ['audit.scope', 'field=scope: select exactly one element in the bound document.'],
        CASCADE_PROPERTY: ['audit.cascade', 'field=property: use one supported lowercase CSS property such as color.'],
        STATE_PATH: ['state.selection', 'field=paths/ignore: choose distinct $variable, .field and [index] paths. Use quoted lists. Text values require --paths.'],
        STATE_UNAVAILABLE: ['state.read', 'No readable SugarCube variable tree. Check the bound document and engine readiness before continuing. Inspect any existing action receipt first.'],
        STATE_MISMATCH: ['state.compare', 'Use intact state.json files from the same document, engine and selection. Check missing capture or changed inputs. Do not replay an action.'],
        STATE_INCOMPLETE: ['state.coverage', 'Review omitted paths, the observation limit and acknowledged actions. Narrow --paths. Do not replay.'],
        STATE_TARGET: ['state.target', 'Use bound web actions with --target. Android also requires the precise --target-id.'],
        WATCH_GOAL: ['star.watch', 'Select an idle, authorized original Goal with a live lease, stable identity and no pending effects. Do not combine --goal and --target.'],
        RETURN_BUDGET_EXHAUSTED: ['play.resume', 'Original observation budget exhausted. Preserve the unresolved return and evidence. Do not replay.'],
        CAPSULE_UNKNOWN: ['play.resume', 'Old return unresolved. Keep the original evidence. Inspect the original target and use play resume after the lease expires. Do not replay.'],
        WATCH_SECONDS: ['star.watch', 'field=seconds: Provide a whole number of seconds from 1 to 3600.'],
        WATCH_PROBE: ['star.watch', 'Unable to validate the bound observer. Check target generation and document readiness.'],
        WATCH_INCOMPLETE: ['star.capture', 'Inspect the partial incident in the private output directory. Verify the original document and free space.'],
        TEST_ONLY: ['target.authority', 'Use an authorized isolated test target with --test-environment yes. Android requires an explicit --target-id.'],
        OUTPUT_PARENT: ['cli.output', 'Create a writable parent for the new --out path. Existing files are never replaced.'],
        SHEET_CONTROLS: ['audit.contact-sheet', 'Check the selected page. Control measurements were incomplete. Inspect the partial manifest.'],
        SHEET_SCALE: ['audit.font', 'The page did not hold the requested root font size. Review root styles and the partial manifest.'],
        SHEET_VIEWPORT: ['audit.viewport', 'Observed viewport or screenshot dimensions differ from the request. Review the partial matrix.'],
        SHEET_CLEANUP: ['audit.cleanup', 'Font cleanup or measurement is unconfirmed. Preserve the original document and inspect the affected cell.'],
        SHEET_INCOMPLETE: ['audit.capture', 'Inspect the last cell and the metrics cleanup in manifest.json. An incomplete matrix is not a contact sheet.'],
        SHEET_PILLOW: ['audit.prerequisites', 'Set DOL_PYTHON to an existing Python 3 with Pillow. No browser metrics were changed.'],
        SHEET_COMPOSE: ['audit.compose', 'Local composition failed. Verify Pillow, available space and the nine original image hashes.'],
        PATCH_WATCH: ['inject.watch', 'Use --watch 1..3600 with reviewed CSS or an asset on a bound Chrome test page. Do not combine it with --revert.'],
        PATCH_WATCH_STOPPED: ['inject.watch', 'Preview stopped before the first change was applied. No style was injected. To try again, use a new --out directory.'],
        PATCH_WATCH_PENDING: ['inject.watch', 'The file changed at the end of the preview. The comparison shows only the last applied input. See manifest.json before resuming.'],
        PATCH_WATCH_IO: ['inject.watch', 'Cannot watch the declared local files. Check their parent folders and access. Review the last receipt before resuming.'],
        PATCH_INPUT: ['inject.input', 'Use reviewed local UTF-8 CSS up to 128 KiB without imports, escapes or URLs. For assets use PNG/WebP up to 2 MiB. Supply --revert with the original directory alone.'],
        PATCH_DOCUMENT: ['inject.document', 'The preview belongs to a different document. Check the original host, target and generation.'],
        PATCH_OWNERSHIP: ['inject.ownership', 'The exact preview style could not be verified. Retain the original receipt and inspect the live document. No forced removal.'],
        PATCH_UNAVAILABLE: ['inject.apply', 'Check valid CSS rules, image decoding and document policy. No patch was confirmed.'],
        PATCH_VIEWPORT_CHANGED: ['inject.compare', 'The viewport changed during preview. Check the manifest and restore a stable layout.'],
        SCREENSHOT_INVALID: ['capture.image', 'Review the selected viewport and page. A valid bounded PNG is required.'],
        INVALID_TARGET: ['cli.target', 'Choose one --target chrome:HOST_JSON or android:SERIAL/PACKAGE. A standalone --endpoint requires --target-id.'],
        INVALID_SELECTION: ['cli.select', 'Check --only, --include, --mode or --profile in the command help. Do not combine overlapping selections.'],
        DIFF_INPUT_MISMATCH: ['diff.identify', 'Use two matching snapshot contracts, two PNGs or two evidence directories.'],
        PAGE_CLEANUP_UNKNOWN: ['target.cleanup', 'Check the original transport and artifacts. Do not repeat an uncertain action.'],
        OUTPUT_EXISTS: ['cli.output', 'Output already exists. Choose a new --out path. Existing evidence was preserved.'],
        REFERENCE_SNAPSHOT_MISSING: ['known-good.validate', 'Check --snapshots against the source or collect the missing snapshots in a new directory.'],
        PC_INPUT_INVALID: ['pc.validate', 'Review explicit absolute inputs, owned host file and command help. Private input omitted.'],
        PC_RESOURCES_INVALID: ['pc.resources', 'Select reviewed HTML and a bounded explicit resource manifest; see docs/PC_RUNTIME.md.'],
        PC_LAUNCH_INVALID: ['pc.launch', 'Use an installed absolute Chrome executable, visible/headless mode and the owned HTTP instance.'],
        PC_LAUNCH_FAILED: ['pc.launch', 'Owned Chrome startup did not complete. Inspect this instance local logs; do not use a personal profile.'],
        PC_TARGET_UNAVAILABLE: ['pc.target', 'Read host pages, select exact target ID and URL, then host bind. No replacement page was adopted.'],
        PC_BROWSER_UNAVAILABLE: ['pc.browser', 'The original owned browser is unavailable. Inspect its instance records; no other browser will be adopted.'],
        PC_BROWSER_IDENTITY_CHANGED: ['pc.browser', 'Live browser, debug endpoint or Profile identity differs from the owned record. Preserve records and select the original instance.'],
        ANDROID_DOCUMENT_CHANGED: ['android.document', 'The bound WebView document changed. Keep existing evidence. Recheck the page ID and bind a fresh observation. Do not replay an uncertain action.'],
        ANDROID_TARGET_CHANGED: ['android.target', 'The App process changed. Check the original device, package, PID and WebView socket before selecting a page. Do not replay an uncertain action.'],
        PC_DOCUMENT_CHANGED: ['pc.document', 'Old document binding is invalid. Observe current pages and explicitly host bind a new document; preserve original uncertain actions.'],
        PC_RESUME_IDENTITY_CHANGED: ['pc.resume', 'Keep the same origin and resource inventory; reviewed source edits can use --allow-resource-update yes with --resume-from. Preserve the old Profile and confirm the actually loaded version.'],
        PC_PROFILE_IN_USE: ['pc.resume', 'The previous owned browser or endpoint may still be running. Close it before resuming; no profile was taken over.'],
        PC_STOP_UNCONFIRMED: ['pc.cleanup', 'Browser termination was not confirmed. Retain its Profile and local records; inspect this instance before reusing it.'],
        PC_ACTION_UNSUPPORTED: ['pc.action', 'Chrome supports reviewed Web actions. Native Android actions require their explicit Android target; see docs/PC_RUNTIME.md.'],
        GAMEPLAY_RUNTIME_UNAVAILABLE: ['runtime.prerequisites', 'Gameplay Runtime requires XState and Node SQLite. Use Node.js 26+ and run npm ci --ignore-scripts --no-audit --no-fund in the Tools root. Generic diagnostics remain available.'],
        SESSION_STORE_UNAVAILABLE: ['game-session.store', 'The original Session Store is missing or unavailable. Locate the original Store or a verified backup; do not create a replacement or replay actions.'],
        CHECKPOINT_WITNESS_UNAVAILABLE: ['game-session.checkpoint', 'No matching settled operation. Check this Session and its original attempt, intent, operation and Recipe digest. Do not replay an uncertain action.'],
        PLAYTEST_START_MISMATCH: ['game-session.propose', 'No comparable starting state. Check the original choice, Recipe and current scene before comparing routes.'],
        INVALID_CLI_ARGUMENTS: ['cli.parse', 'Unknown, duplicate or incomplete option; use --help. Supplied arguments omitted.'],
        UNSUPPORTED_CHECKPOINT_NAME: ['journey.validate', 'field=name: Action/Journey checkpoints do not accept name. See docs/ACTIONS.md.'],
        CLI_OPTION_NOT_APPLICABLE: ['cli.validate', 'field=seconds: omit --seconds here. Use star watch or evidence profiles logcat, record or performance --deep. See --help.'],
        CLI_WEB_PERFORMANCE_HOST: ['cli.validate', '--web-performance requires a Chrome host. For Android, omit it from evidence and use evidence --profile series --webview yes for WebView metrics.'],
        SKILL_TARGET_EXISTS: ['install.preflight', 'field=out: Existing target preserved. Select a target path that does not exist and is named dol-dev-tools-paisley-park; see docs/SKILL_INSTALL.md.'],
        INVALID_SKILL_TARGET: ['install.preflight', 'field=out: Select a target path that does not exist and is named dol-dev-tools-paisley-park; see docs/SKILL_INSTALL.md.'],
        SKILL_SOURCE_INCOMPLETE: ['install.preflight', 'Required Skill source files are missing, unreadable or invalid. Recheck the complete toolkit from its verified package; no installation was published.'],
        SKILL_INSTALL_FAILED: ['install.write', 'Installation failed; owned temporary files were removed. Check local directory permissions/filesystem support and retry an unused target; existing installations remain protected.'],
        SKILL_INSTALL_INCOMPLETE: ['install.cleanup', 'Installation failed and some paths could not be safely removed. Preserve the target and unknown leftovers; retry a different unused parent path. See docs/SKILL_INSTALL.md.'],
        ETIMEDOUT: ['command.timeout', 'Operation timed out; this is not proof of device failure or remote cancellation. Check the original target and execution evidence. Do not blindly replay an operation that may have been dispatched.'],
    };
    const code = typeof error?.code === 'string' && Object.hasOwn(known, error.code) ? error.code : 'COMMAND_FAILED';
    const stage = ['request', 'propose', 'dispatch', 'resume', 'reconcile', 'checkpoint', 'cancel', 'status'].includes(error?.cliOperation) ? 'game-session.' + error.cliOperation : 'command';
    const [where, message] = known[code] ?? [stage, 'Command failed. Check arguments, target availability and output protection; cause unknown, raw error content omitted.'];
    const missing = value?.missing;
    const hints = code === 'REFERENCE_SNAPSHOT_MISSING' && Array.isArray(missing)
        ? snapshotHint(missing) : '';
    return `[${code} stage=${where}] ${message}` + (hints ? ' Evidence options: ' + hints : '');
}
function write(out, source, data) {
    if (!out)
        throw new Error('Provide --out');
    fs.writeFileSync(out, JSON.stringify({ schemaVersion: 1, incidentId: randomUUID(), capturedAt: new Date().toISOString(), source, data: redact(data) }, null, 2), { flag: 'wx' });
}
// Extract the same syntax used in the grouped and full help. A nested
// command must match a declared token, never a user's substring or regexp.
function focusedHelp(group, body, sub) {
    const entries = body.split(/\n  (?=[a-z])/);
    for (const block of entries) {
        const names = block.match(/^([a-z]+) ([a-z-]+(?: *\| *[a-z-]+)*) /);
        if (names?.[1] !== group || !names[2].split(/ *\| */).includes(sub))
            continue;
        let text = block.replace(names[0], group + ' ' + sub + ' ');
        if (group === 'play' && sub === 'journey')
            text = text.replace(/\n    Chrome single actions[^\n]*/, '');
        if (group === 'play' && sessions.includes(sub)) {
            text = text.replace('propose and checkpoint require --file JSON. ', '');
            if (sub === 'propose' || sub === 'checkpoint')
                text = text.replace('--goal DIR', '--goal DIR --file JSON');
        }
        return text;
    }
    throw invalid();
}
async function main(args = process.argv.slice(2)) {
    const command = args.shift();
    if (!command || command === '--help') {
        if (args.length === 0) {
            console.log(summary);
            return;
        }
        if (args.length === 1 && args[0] === 'all') {
            console.log([summary, ...Object.values(usage)].join('\n\n'));
            return;
        }
        throw invalid();
    }
    if (command === '--version' && !args.length) {
        console.log(version);
        return;
    }
    if (!Object.hasOwn(usage, command))
        throw invalid();
    if (command === 'project') {
        const receipt = require('./lib/dev-receipt.cjs');
        await receipt.run(args);
        return;
    }
    const sub = ['host', 'play', 'star', 'evidence'].includes(command) && args.length && !args[0].startsWith('-') ? args.shift() : undefined;
    if (args.length === 1 && args[0] === '--help') {
        const body = usage[command];
        const text = sub ? focusedHelp(command, body, sub) : body;
        console.log(text.includes('--target TARGET') ? text + '\n' + targetHelp : text);
        return;
    }
    if (command === 'host' && sub === 'android') {
        const o = parse(args, ['--serial', '--out', '--allow-helper']);
        if (!o.serial || !o.out || o['allow-helper'] !== 'yes')
            throw invalid();
        const { inspect } = require('./android-inspect.cjs');
        const { complete } = inspect(o.serial, o.out);
        console.log(JSON.stringify({ complete }));
        if (!complete)
            process.exitCode = 1;
    }
    else if (command === 'host' && sub === 'start') {
        const options = parse(args, ['--file', '--chrome', '--port', '--mode', '--out', '--resources', '--resume-from', '--allow-resource-update']);
        let finish;
        const ended = new Promise(resolve => { finish = resolve; });
        const signal = () => finish();
        process.once('SIGINT', signal);
        process.once('SIGTERM', signal);
        let instance;
        try {
            instance = await pc.start(options);
            instance.browser.once('close', signal);
            if (instance.isClosed() || instance.browser.exitCode !== null || instance.browser.signalCode !== null)
                signal();
            console.log(JSON.stringify({ url: instance.url, hostFile: instance.hostFile, processId: instance.record.target.processId, mode: instance.record.mode, profileRetained: true }));
            await ended;
        }
        finally {
            process.removeListener('SIGINT', signal);
            process.removeListener('SIGTERM', signal);
            if (instance)
                await instance.stop();
        }
    }
    else if (command === 'host' && sub === 'pages') {
        const options = parse(args, ['--target']);
        if (options.host !== 'chrome')
            throw invalid('INVALID_TARGET');
        console.log(JSON.stringify(await pc.pages(options['host-file']), null, 2));
    }
    else if (command === 'host' && sub === 'bind') {
        const options = parse(args, ['--target', '--target-id', '--url', '--out']);
        if (options.host !== 'chrome')
            throw invalid('INVALID_TARGET');
        await pc.bind(options['host-file'], options['target-id'], options.url, options.out);
        console.log('Fresh document binding saved; old effects unchanged.');
    }
    else if (command === 'source') {
        const options = parse(args, ['--root', '--file', '--out', '--revision']);
        const { result, cleanup } = await require('./lib/source-find-cli.cjs').run(options);
        console.log(`Source lookup ${result.outcome}; ${result.candidates.length} candidates. Output stays local and may contain private source.`);
        if (cleanup !== 'completed')
            console.log('Temporary cleanup unconfirmed; preserve unknown leftovers.');
        if (!result.complete)
            process.exitCode = 2;
    }
    else if (command === 'play' && sub && sessions.includes(sub)) {
        const options = parse(args, ['--goal', '--file', '--test-environment', '--format']);
        options.operation = sub;
        if (options.format !== undefined && (options.operation !== 'status' || !['text', 'json'].includes(options.format)))
            throw Object.assign(Error('Invalid Session format'), { code: 'INVALID_CLI_ARGUMENTS' });
        if (!options.goal || options['test-environment'] !== undefined && options['test-environment'] !== 'yes' ||
            ['propose', 'checkpoint'].includes(sub) !== !!options.file)
            throw invalid();
        options.testEnvironment = options['test-environment'] === 'yes';
        let result;
        try {
            result = await require('./lib/game-goal.cjs').session(options.goal, options.operation, options);
        }
        catch (error) {
            if (error && typeof error === 'object')
                error.cliOperation = options.operation;
            throw error;
        }
        console.log(options.format === 'text' ? sessionSummary(result) : JSON.stringify(result, null, 2));
        if (['paused', 'exhausted', 'failed'].includes(result.status))
            process.exitCode = 1;
    }
    else if (command === 'play' && (sub === 'start' || sub === 'step')) {
        const goal = require('./lib/game-goal.cjs');
        let result;
        const options = parse(args, sub === 'start' ? ['--file', '--target', '--out', '--test-environment', '--target-id', '--webview-socket', '--store'] : ['--goal', '--file', '--intent', '--test-environment', '--resume']);
        if (options.host !== undefined && options.host !== 'chrome' || options.host === undefined && options['host-file'] !== undefined)
            throw Object.assign(Error('Invalid host'), { code: 'PC_INPUT_INVALID' });
        if (options['test-environment'] !== 'yes')
            throw Error('Explicit test environment required');
        options.testEnvironment = true;
        if (sub === 'start') {
            if (!options.file || fs.statSync(options.file).size > 65536)
                throw Error('Provide bounded Goal request');
            options.targetId = options['target-id'];
            options.webviewSocket = options['webview-socket'];
            result = await goal.start(options, JSON.parse(fs.readFileSync(options.file, 'utf8')));
        }
        else {
            if (!options.goal)
                throw Error('Provide Goal directory');
            if (options.resume !== undefined && options.resume !== 'yes')
                throw Error('Invalid resume option');
            options.resume = options.resume === 'yes';
            result = await goal.advance(options.goal, options);
        }
        console.log(JSON.stringify(result, null, 2));
        if (['paused', 'exhausted', 'failed'].includes(result.status))
            process.exitCode = 1;
    }
    else if (command === 'play' && sub === 'observe') {
        const options = parse(args, ['--target', '--out', '--target-id', '--webview-socket', '--gameplay', '--shop']);
        if (options.host !== undefined && options.host !== 'chrome' || options.host === undefined && options['host-file'] !== undefined)
            throw Object.assign(Error('Invalid host'), { code: 'PC_INPUT_INVALID' });
        options.targetId = options['target-id'];
        options.webviewSocket = options['webview-socket'];
        if (options.gameplay !== undefined && options.gameplay !== 'yes')
            throw Error('Invalid gameplay view');
        options.gameplay = options.gameplay === 'yes';
        options.inspectControls = options.gameplay;
        if (options.shop !== undefined && options.shop !== 'yes')
            throw Error('Invalid shop view');
        options.shop = options.shop === 'yes';
        const site = require('./lib/game-dol-provider.cjs');
        const report = await site.observe(options, options.shop ? { probeCapabilities: (client) => require('./lib/game-clothing-provider.cjs').observe(client, { kind: 'purchase-one' }) } : {});
        // Preserve the explicit domain CLI view while the shared collector uses a
        // generic provider hook instead of importing shop semantics itself.
        if (options.shop) {
            report.shop = report.capabilities?.shop;
            fs.writeFileSync(path.join(options.out, 'semantic.json'), JSON.stringify(report, null, 2));
        }
        console.log(`Experimental game semantic operation ${report.status}; inspect semantic.json and original-state proof limits.`);
        if (report.status !== 'observed')
            process.exitCode = 1;
    }
    else if (command === 'snapshot' || (command === 'evidence' && !sub)) {
        const profiles = ['standard', 'capture', 'performance', 'series', 'memory', 'layout', 'logcat', 'record', 'bugreport'];
        const shared = [...targetFlags, '--out', '--scope'];
        const options = parse(args, command === 'snapshot' ? [...shared, '--only', '--endpoint', '--probe', '--paths', '--ignore', '--show-strings'] : [
            ...shared, '--profile', '--include', '--window-ms', '--integration', '--integration-file', '--logcat-seconds', '--record-seconds',
            '--repro', '--full', '--sensitive', '--css', '--environment', '--timeline-ms', '--observer-instrumentation', '--inspectors',
            '--storage', '--layout', '--allow-helper', '--processes', '--lifecycle', '--web-performance', '--deep', '--seconds', '--samples', '--interval-ms', '--webview'
        ]);
        const profile = options.profile ?? 'standard';
        if (!profiles.includes(profile))
            throw invalid('INVALID_SELECTION');
        if (options.out && fs.existsSync(options.out))
            throw invalid('OUTPUT_EXISTS');
        if (!options.out)
            throw invalid();
        if (!options.host && !options.serial && options.endpoint === undefined || options.host === 'chrome' && options['target-id'] !== undefined)
            throw invalid('INVALID_TARGET');
        if (command === 'snapshot' && options.only === 'state') {
            if (options.probe !== undefined || options.scope !== undefined || options.endpoint !== undefined)
                throw invalid('INVALID_TARGET');
            const result = await state.snapshot(options, options.out, state.selection(options));
            console.log(JSON.stringify(result));
            if (!result.complete)
                process.exitCode = 2;
            return;
        }
        if (options.ignore !== undefined || options.paths !== undefined || options['show-strings'] !== undefined)
            throw invalid();
        if (command === 'snapshot' && options.only === 'page') {
            if (options.host !== 'chrome' || options['target-id'] || options.endpoint)
                throw invalid('INVALID_TARGET');
            const report = await pc.capture(options);
            console.log(JSON.stringify({ status: report.status, businessOutcome: report.businessOutcome }));
            return;
        }
        if (options.probe !== undefined)
            throw invalid();
        if (command === 'snapshot') {
            const only = selectList(options.only, ['dom', 'css', 'storage', 'env', 'lifecycle']);
            if (only.some(k => ['dom', 'css'].includes(k)))
                options.scope ??= 'body';
            if (options.endpoint !== undefined)
                return standaloneSnapshot(options, only);
            options.only = only;
            options.profile = 'snapshot';
            options.windowMs = 0;
        }
        else {
            if (options.seconds !== undefined && !['logcat', 'record'].includes(profile) && !(profile === 'performance' && options.deep))
                throw invalid('CLI_OPTION_NOT_APPLICABLE');
            if (options.deep && profile !== 'performance' || options.full && profile !== 'standard' ||
                profile !== 'series' && [options.samples, options['interval-ms'], options.webview].some(v => v !== undefined) ||
                profile !== 'standard' && [options.integration, options['integration-file'], options['timeline-ms'], options.inspectors, options.include, options['logcat-seconds'], options['record-seconds'], options.layout, options.css, options.storage, options.environment, options.processes, options.lifecycle, options['web-performance']].some(v => v !== undefined))
                throw invalid('INVALID_SELECTION');
            if (options.include !== undefined) {
                const selected = selectList(options.include, ['dom', 'css', 'storage', 'env', 'processes', 'lifecycle', 'layout', 'web-performance']);
                if (selected.includes('dom') || selected.includes('css'))
                    options.scope ??= 'body';
                for (const item of selected) {
                    if (item === 'dom')
                        continue;
                    const key = item === 'env' ? 'environment' : item;
                    if (options[key] !== undefined)
                        throw invalid();
                    options[key] = 'yes';
                }
            }
            options.windowMs = options['window-ms'] === undefined ? 1000 : Number(options['window-ms']);
            options.profile = profile === 'standard' ? 'evidence' : profile === 'performance' ? (options.deep ? 'deep' : 'perf') : profile === 'memory' ? 'processes' : profile;
        }
        if (options['web-performance'] !== undefined) {
            if (options['web-performance'] !== 'yes')
                throw invalid();
            options.webPerformance = true;
        }
        if (options.integration && options.integration !== 'soft-and-wet')
            throw invalid();
        if (profile === 'series') {
            options.samples = Number(options.samples ?? 3);
            options.intervalMs = Number(options['interval-ms'] ?? 1000);
            if (options.webview !== undefined && options.webview !== 'yes')
                throw invalid();
            options.seriesWebview = options.webview === 'yes';
            options.windowMs = 0;
        }
        for (const name of ['css', 'environment', 'storage', 'layout', 'processes', 'lifecycle'])
            if (options[name] !== undefined) {
                if (options[name] !== 'yes')
                    throw new Error('Explicit selection must be yes');
                options[name] = true;
            }
        options.targetId = options['target-id'];
        options.webviewSocket = options['webview-socket'];
        if (options['allow-helper'] !== undefined) {
            if (options['allow-helper'] !== 'yes')
                throw Error('Helper selection must be yes');
            options.allowHelper = true;
        }
        if (options.inspectors !== undefined)
            options.inspectors = options.inspectors.split(',');
        if (options['timeline-ms'] !== undefined)
            options.timelineMs = Number(options['timeline-ms']);
        if (options['observer-instrumentation'] !== undefined) {
            if (options['observer-instrumentation'] !== 'yes')
                throw Error('Instrumentation selection must be yes');
            options.observerInstrumentation = true;
        }
        if (options.sensitive !== undefined && options.sensitive !== 'yes')
            throw new Error('Sensitive selection must be yes');
        options.sensitive = options.sensitive === 'yes';
        if (options.deep || options.full)
            options.deepSeconds = Number(options.seconds ?? 10);
        if (options.full) {
            options.bugreport = true;
            options.logcatSeconds = 30;
            options.recordSeconds = 10;
        }
        if (profile === 'logcat' || options['logcat-seconds'] !== undefined)
            options.logcatSeconds = Number(options['logcat-seconds'] ?? options.seconds ?? 30);
        if (profile === 'record' || options['record-seconds'] !== undefined)
            options.recordSeconds = Number(options['record-seconds'] ?? options.seconds ?? 10);
        const integrations = options.integration ? [{ modulePath: path.join(__dirname, '../integrations/soft-and-wet/index.cjs') }] : [];
        if (options['integration-file'])
            integrations.push({ modulePath: path.resolve(options['integration-file']) });
        const manifest = await evidence(options, { integrations });
        console.log(`Evidence ${manifest.status}; manifest: ${path.resolve(options.out, 'manifest.json')}`);
        console.log('Status describes requested collection steps, not complete content coverage or a functional test verdict.');
        const targetProblem = manifest.steps.find(step => step.diagnostic?.stage === 'cdp.target')?.diagnostic;
        if (targetProblem)
            console.error(errorMessage(targetProblem));
        const domCoverage = manifest.steps.find(step => step.name === 'dom-contract')?.coverage;
        if (domCoverage?.truncated)
            console.log(`DOM coverage truncated: ${domCoverage.reasons.length ? domCoverage.reasons.join(', ') : 'reason unknown'}; inspect dom-contract.json limits.`);
        if (manifest.completed.includes('console')) {
            const counts = manifest.steps.find(step => step.name === 'console')?.consoleCounts;
            if (counts)
                console.log(`Console received: errors=${counts.consoleErrors} exceptions=${counts.exceptions} omitted=${counts.omitted} truncated=${counts.truncated}`);
            console.log('Console receive window may include cached Runtime events; timestamps are target event time, not receipt time or a live-event rate. See console.json.');
        }
        if (manifest.completed.includes('versions')) {
            const display = (value) => typeof value === 'string' && /^[0-9A-Za-z._()+-]{1,64}$/.test(value) ? value : 'unknown';
            console.log(`Game version: ${display(manifest.gameVersion)} (CDP GameVersion); wrapper App version: ${display(manifest.app?.versionName)} (ADB package versionName).`);
            if (manifest.gameVersionSources)
                console.log(`Game version sources: StartConfig.version=${display(manifest.gameVersionSources.startConfig)}; GameVersion Mod=${display(manifest.gameVersionSources.gameVersionMod)}. unknown means no usable value from that source, not a known cause.`);
        }
        if (manifest.status !== 'complete')
            process.exitCode = 1;
    }
    else if (command === 'install') {
        const options = parse(args, ['--out']);
        const result = require('./lib/install-skill.cjs').install(options.out);
        console.log('Skill files installed at ' + result.skillDir + '. Host discovery is not verified; follow docs/SKILL_INSTALL.md and verify the resolved Tools location before use.');
        if (result.stagingCleanup === 'retained-unknown')
            console.log('Temporary staging cleanup could not be confirmed; unknown leftovers were preserved. See docs/SKILL_INSTALL.md.');
    }
    else if (command === 'star' && sub === 'watch') {
        const options = parse(args, [...targetFlags, '--goal', '--out', '--test-environment', '--seconds']);
        const watch = require('./lib/watch.cjs');
        const result = await watch.run(options, status => console.log(JSON.stringify(status)));
        console.log(JSON.stringify(result));
        if (result.status === 'captured')
            process.exitCode = 2;
    }
    else if (command === 'inject') {
        const options = parse(args, [...targetFlags, '--css', '--asset', '--token', '--revert', '--watch', '--out', '--test-environment']);
        const preview = require('./lib/preview.cjs');
        console.log(JSON.stringify(await preview.run(options, progress => console.log(JSON.stringify(progress)))));
    }
    else if (command === 'audit') {
        const options = parse(args, [...targetFlags, '--mode', '--endpoint', '--scope', '--out', '--input', '--minimum-css-px', '--detached', '--milliseconds', '--observer-instrumentation', '--file', '--test-environment', '--exclusive-metrics', '--plan', '--passage', '--widget', '--rules', '--property', '--model', '--layer-offset']);
        const mode = options.mode;
        if (!mode || !options.out)
            throw invalid('INVALID_SELECTION');
        if (fs.existsSync(options.out))
            throw invalid('OUTPUT_EXISTS');
        const requireOnly = (fields, target = true) => {
            const allowed = ['out', 'mode', ...fields, ...(target ? ['host', 'host-file', 'serial', 'package', 'webview-socket', 'target-id', 'endpoint'] : [])];
            if (Object.keys(options).some(k => !allowed.includes(k)))
                throw invalid();
        };
        if (mode === 'canvas') {
            requireOnly(['scope', 'model', 'layer-offset', 'observer-instrumentation', 'test-environment', 'milliseconds']);
            const trace = require('./lib/canvas-audit.cjs');
            const result = await trace.run(options, data => console.log(JSON.stringify(data)));
            console.log(JSON.stringify(result));
            if (result.status !== 'observed')
                process.exitCode = result.status === 'partial' ? 2 : 1;
            return;
        }
        if (mode === 'patch' || mode === 'cascade') {
            if (options.endpoint !== undefined)
                throw invalid('INVALID_TARGET');
            requireOnly(mode === 'patch' ? ['passage', 'widget', 'rules', 'input', 'file'] : ['scope', 'property'], mode === 'cascade' || options.input === undefined && options.file === undefined);
            const audit = require('./lib/patch-audit.cjs');
            const result = await audit[mode](options);
            console.log(JSON.stringify(result));
            if (result.status === 'partial')
                process.exitCode = 2;
            return;
        }
        if (mode === 'overlay') {
            requireOnly(['input', 'minimum-css-px'], false);
            require('./lib/hitbox-overlay.cjs').write(options.input, options.out, options['minimum-css-px'] === undefined ? 44 : Number(options['minimum-css-px']));
            return;
        }
        if (mode === 'contact-sheet') {
            requireOnly(['test-environment', 'exclusive-metrics', 'plan']);
            if (options.endpoint !== undefined)
                throw invalid('INVALID_TARGET');
            const contact = require('./lib/contact-sheet.cjs');
            console.log(JSON.stringify(contact.summary(await contact.run(options))));
            return;
        }
        if (mode === 'viewport') {
            requireOnly(['file', 'test-environment', 'exclusive-metrics', 'plan']);
            if (!options.file || options.endpoint || ['test-environment', 'exclusive-metrics'].some(k => options[k] !== undefined && options[k] !== 'yes'))
                throw invalid();
            const vp = require('./lib/viewport.cjs'), plan = vp.read(options.file);
            const settings = { out: options.out, plan: options.plan, testEnvironment: options['test-environment'] === 'yes', exclusiveMetrics: options['exclusive-metrics'] === 'yes' };
            if (!options.plan && (!settings.testEnvironment || !settings.exclusiveMetrics))
                throw invalid();
            const result = options.plan ? await vp.run(settings, plan) : await pages.use(options, page => vp.run(settings, plan, { bound: page }), { allowMetrics: true });
            console.log('Viewport matrix ' + result.status + '. Check cleanup and observed dimensions.');
            if (!['planned', 'complete'].includes(result.status))
                process.exitCode = 1;
            return;
        }
        if (mode === 'leak') {
            requireOnly(['detached']);
            if (options.detached !== undefined && options.detached !== 'yes')
                throw invalid();
            const data = await pages.inspect(options, c => require('./lib/performance-series.cjs').web(c, { detached: options.detached === 'yes' }));
            write(options.out, 'CDP memory observations', data);
            if (data.status !== 'available' || data.cleanupWarning || options.detached && data.detachedNodes?.status !== 'available')
                process.exitCode = 1;
            return;
        }
        const timed = mode === 'timeline';
        requireOnly(timed ? ['scope', 'milliseconds', 'observer-instrumentation'] : ['scope']);
        if (!timed && !inspectors.domModes.includes(mode) || options['observer-instrumentation'] !== undefined && options['observer-instrumentation'] !== 'yes')
            throw invalid('INVALID_SELECTION');
        const scope = options.scope ?? 'body', duration = Number(options.milliseconds ?? 1000);
        if (options.endpoint !== undefined && options['observer-instrumentation'] === 'yes')
            throw invalid('INVALID_TARGET');
        const source = timed ? timeline.expression(scope, duration, options['observer-instrumentation'] === 'yes') : inspectors.expression(mode, scope);
        const data = await pages.inspect(options, c => c.evaluate(source), duration + 10000);
        write(options.out, mode + ' inspection', { ...data, scopeHash: createHash('sha256').update(scope).digest('hex') });
        if ((data?.capabilities?.cleanupConflicts ?? 0) > 0)
            process.exitCode = 1;
    }
    else if (command === 'play' && sub === 'matrix') {
        const options = parse(args, ['--file', '--out', '--plan', '--test-environment']);
        if (!options.file || options['test-environment'] !== undefined && options['test-environment'] !== 'yes')
            throw Error('Invalid matrix options');
        options.testEnvironment = options['test-environment'] === 'yes';
        const matrix = require('./lib/matrix.cjs');
        const result = await matrix.run(options, matrix.read(options.file));
        console.log(`Selected matrix ${result.status}; labels do not prove configuration or device equivalence.`);
        if (!['complete', 'planned'].includes(result.status))
            process.exitCode = 1;
    }
    else if (command === 'play' && sub === 'record') {
        const options = parse(args, [...targetFlags, '--scope', '--milliseconds', '--out']);
        if (!options.out || fs.existsSync(options.out))
            throw Error('Provide endpoint and new recorder output');
        const recorder = require('./lib/recorder.cjs'), duration = Number(options.milliseconds ?? 1000);
        const source = recorder.expression(options.scope, duration);
        const data = await pages.use(options, c => c.evaluate(source), { connectTimeoutMs: duration + 5000 });
        write(options.out, 'bounded WebView manual recorder; native actions and input content omitted', { recording: data, candidate: recorder.candidate(data, options.scope) });
        console.log('Review-required candidates saved; input placeholders cannot be executed as Journey steps.');
        if (data.cleanupConflicts > 0)
            process.exitCode = 1;
    }
    else if (command === 'play' && (sub === 'action' || sub === 'journey')) {
        const options = parse(args, ['--file', '--target', '--probe', '--scope', '--out', '--plan', '--state-diff', '--paths', '--ignore', '--show-strings', '--authorization-file', '--store', '--test-environment', '--target-id', '--webview-socket']);
        if (options.host !== undefined && options.host !== 'chrome' || options.host === undefined && options['host-file'] !== undefined)
            throw Error('Invalid host options');
        if (!options.file || options['test-environment'] !== undefined && options['test-environment'] !== 'yes')
            throw Error('Invalid execution options');
        options.testEnvironment = options['test-environment'] === 'yes';
        options.targetId = options['target-id'];
        options.webviewSocket = options['webview-socket'];
        if (options['state-diff'] === 'yes')
            options.stateSelection = state.selection(options);
        else if (['state-diff', 'paths', 'ignore', 'show-strings'].some(key => options[key] !== undefined))
            throw invalid();
        if (options.host === 'chrome' && sub === 'action' && !options.plan) {
            if (options['authorization-file'] || options.store || options.targetId || options.webviewSocket)
                throw invalid('INVALID_TARGET');
            const report = await pc.capture(options, true);
            console.log(JSON.stringify({ status: report.status, businessOutcome: report.businessOutcome, automaticReplay: false, diff: report.diff, stateDiff: report.stateDiff }));
            if (report.stateDiff && !report.stateDiff.complete)
                process.exitCode = 2;
            return;
        }
        if (options.probe !== undefined || options.scope !== undefined)
            throw invalid();
        if (options['authorization-file']) {
            if (fs.statSync(options['authorization-file']).size > 8192)
                throw Error('Oversized authorization scope');
            options.authorization = JSON.parse(fs.readFileSync(options['authorization-file'], 'utf8'));
            if (!require('./lib/game-scope.cjs').validate(options.authorization))
                throw Error('Invalid host-granted authorization scope');
        }
        const journey = require('./lib/journey.cjs'), loaded = journey.read(options.file, sub === 'action');
        const report = await journey.run(options, loaded);
        console.log(`Journey ${report.status}; inspect local manifest and checkpoints.`);
        if (!['planned', 'complete'].includes(report.status))
            process.exitCode = 1;
    }
    else if (command === 'host' && sub === 'inspect') {
        const options = parse(args, ['--endpoint', '--out']);
        if (!options.endpoint || !options.out || fs.existsSync(options.out))
            throw new Error('Provide endpoint and new output');
        const list = await require('./lib/cdp.cjs').targets(options.endpoint);
        write(options.out, 'caller-specified CDP target inventory; app association unverified', { targets: list.filter(t => t?.type === 'page').map(raw => {
                const t = raw;
                return ({
                    id: typeof t.id === 'string' && /^[A-Za-z0-9._:-]{1,128}$/.test(t.id) ? t.id : null,
                    standardDoLTitle: t.title === 'Degrees of Lewdity',
                    titleHash: typeof t.title === 'string' ? createHash('sha256').update(t.title).digest('hex') : null,
                    debuggerAvailable: typeof t.webSocketDebuggerUrl === 'string', titleAndUrl: 'omitted'
                });
            }) });
        console.log('Target inventory saved; select an explicit ID when the default game title is ambiguous.');
    }
    else if (command === 'doctor') {
        const options = parse(args, ['--out', '--target', '--endpoint', '--serial', '--package']);
        if (!options.out)
            throw new Error('Provide a new --out file');
        if (fs.existsSync(options.out))
            throw Object.assign(Error('Output exists'), { code: 'OUTPUT_EXISTS' });
        if (options.host)
            throw invalid('INVALID_TARGET');
        const report = await doctor(options);
        write(options.out, 'environment checks', report);
        console.log(`Doctor ${report.status}; no environment repairs performed.`);
        const missing = report.checks.filter(c => c.required && c.status !== 'available');
        if (missing.length)
            console.log('Required checks unavailable: ' + missing.map(c => `${c.name} (${c.reason})`).join(', '));
        else if (report.status === 'partial')
            console.log(options.serial ? 'Selected device is not ready.' : 'ADB reported no ready device.');
        if (report.status === 'partial' && !options.serial && !options.endpoint && missing.every(c => c.name === 'adb' || c.name === 'devices'))
            console.log('PC Chrome works without ADB or an Android device. See host start --help.');
        if (report.status !== 'complete')
            process.exitCode = 1;
    }
    else if (command === 'evidence' && sub === 'share') {
        const options = parse(args, ['--from', '--out', '--include-screenshot']);
        if (!options.from || !options.out || options['include-screenshot'] !== undefined && options['include-screenshot'] !== 'yes')
            throw new Error('Invalid Support options');
        const report = support(options.from, options.out, options['include-screenshot'] === 'yes');
        console.log(`Support ${report.status}; inspect before sharing.`);
        if (report.status !== 'complete')
            process.exitCode = 1;
    }
    else if (command === 'evidence' && sub && ['report', 'reference', 'timeline'].includes(sub)) {
        const options = parse(args, ['--from', '--out', ...(sub === 'reference' ? ['--label', '--snapshots'] : [])]);
        if (!options.out || !options.from)
            throw Error('Provide source and new output');
        if (fs.existsSync(options.out))
            throw Object.assign(Error('Output exists'), { code: 'OUTPUT_EXISTS' });
        const helpers = require('./lib/evidence-tools.cjs');
        const result = sub === 'report' ? helpers.report(options.from, options.out) : sub === 'timeline' ? helpers.timelineReport(options.from, options.out) : helpers.knownGood(options.from, options.out, { ...(options.label ? { label: options.label } : {}), ...(options.snapshots !== undefined ? { snapshots: options.snapshots.split(',') } : {}) });
        console.log(`Local ${command} ${result.status}; no upload or automatic compatibility verdict.`);
        if (result.status !== 'complete')
            process.exitCode = 1;
    }
    else if (command === 'diff') {
        const before = args.shift(), after = args.shift();
        const options = parse(args, ['--out', '--tolerance', '--region', '--ignore', '--sample-paths']);
        if (options['sample-paths'] !== undefined && options['sample-paths'] !== 'yes')
            throw invalid();
        if (!before || !after || !options.out || before.startsWith('--') || after.startsWith('--'))
            throw invalid();
        if (options.tolerance !== undefined && !/^(?:\d{1,2}|1\d\d|2[0-4]\d|25[0-5])$/.test(options.tolerance) ||
            options.region !== undefined && !/^\d+,\d+,[1-9]\d*,[1-9]\d*$/.test(options.region))
            throw invalid();
        if (fs.existsSync(options.out))
            throw invalid('OUTPUT_EXISTS');
        const left = identify(before), right = identify(after);
        if (left.type !== right.type)
            throw invalid('DIFF_INPUT_MISMATCH');
        if (left.type !== 'png' && (options.tolerance !== undefined || options.region !== undefined))
            throw invalid();
        if (left.type === 'SugarCube state') {
            const result = state.compare(left.value, right.value, options.ignore);
            const local = require('./lib/local-evidence.cjs');
            local.directory(options.out);
            local.save(path.join(options.out, 'diff.json'), result);
            const brief = state.summary(result);
            if (options['sample-paths'] === 'yes') {
                const sample = result.changes.filter(c => c.path.length <= 96).slice(0, 3).map(({ path, kind }) => ({ path, kind }));
                console.log(JSON.stringify({ ...brief, sample, remaining: result.changed - sample.length }));
            }
            else
                console.log(JSON.stringify(brief));
            if (!result.complete)
                process.exitCode = 2;
            return;
        }
        if (options.ignore !== undefined || options['sample-paths'] !== undefined)
            throw invalid();
        if (left.type === 'directory') {
            const result = require('./lib/evidence-tools.cjs').compare(before, after, options.out);
            console.log('Local comparison ' + result.status + '. No automatic compatibility verdict.');
            if (result.status !== 'complete')
                process.exitCode = 1;
            comparisonSummary(result);
            return;
        }
        if (left.type === 'png') {
            const execute = require('node:util').promisify(require('node:child_process').execFile);
            try {
                const result = await execute(process.env.DOL_PYTHON || (process.platform === 'win32' ? 'python' : 'python3'), [path.join(__dirname, 'visual-diff.py'), '--golden', path.resolve(before), '--current', path.resolve(after), '--out', path.resolve(options.out),
                    '--tolerance', options.tolerance ?? '8', ...(options.region !== undefined ? ['--region', options.region] : [])], { timeout: 30000, maxBuffer: 65536, windowsHide: true });
                console.log(result.stdout.trim());
            }
            catch (error) {
                const code = error.code;
                console.error(code === 2 || code === 'ENOENT' ? 'Visual comparison needs Python with optional Pillow. Select DOL_PYTHON.' : 'Check PNG dimensions, size limits and output protection.');
                process.exitCode = 1;
            }
            return;
        }
        const compare = left.type === 'DOM' ? dom.diff : left.type === 'CSS' ? css.diff : left.type === 'storage' ? inspectors.storageDiff :
            left.type === 'Android lifecycle' ? require('./lib/app-lifecycle.cjs').diff : environment.diff;
        let comparison;
        try {
            comparison = compare(left.value, right.value);
        }
        catch {
            throw invalid('DIFF_INPUT_MISMATCH');
        }
        const inputIncidents = [left.value, right.value].map(v => typeof v?.incidentId === 'string' && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(v.incidentId) ? v.incidentId : null);
        fs.mkdirSync(options.out, { mode: 0o700 });
        write(path.join(options.out, 'diff.json'), left.type + ' comparison', { ...comparison, inputIncidents });
        if (comparison.incomplete)
            process.exitCode = 1;
        console.log(comparison.incomplete ? 'Incomplete comparison. Inspect diff.json.' : 'Diff saved. Changes alone do not prove a failure.');
    }
    else
        throw invalid();
}
function identify(file) {
    const stat = fs.statSync(file, { throwIfNoEntry: false });
    if (!stat)
        throw invalid('DIFF_INPUT_MISMATCH');
    if (stat.isDirectory())
        return { type: 'directory' };
    if (!stat.isFile() || stat.size > 64 * 1024 * 1024)
        throw invalid('DIFF_INPUT_MISMATCH');
    const header = Buffer.alloc(8), fd = fs.openSync(file, 'r');
    try {
        fs.readSync(fd, header, 0, 8, 0);
    }
    finally {
        fs.closeSync(fd);
    }
    if (header.toString('hex') === '89504e470d0a1a0a')
        return { type: 'png' };
    if (stat.size > 8 * 1024 * 1024)
        throw invalid('DIFF_INPUT_MISMATCH');
    try {
        const value = JSON.parse(fs.readFileSync(file, 'utf8'));
        if (value?.source === 'SugarCube state')
            return { type: value.source, value };
        if (stat.size > 1024 * 1024)
            throw invalid('DIFF_INPUT_MISMATCH');
        const data = value?.data ?? value;
        if (data?.schemaVersion === 1 && ['DOM', 'CSS', 'storage', 'Android lifecycle', 'Environment', 'Chrome environment'].includes(data.source))
            return { type: data.source, value };
    }
    catch { }
    throw invalid('DIFF_INPUT_MISMATCH');
}
function comparisonSummary(result) {
    const available = result.comparisons.filter(item => item.status === 'available');
    console.log(`Comparable checks: ${available.length}.` + (available.length ? '' :
        ' No matching checks. File differences alone do not verify the fix.'));
    for (const item of result.comparisons) {
        if (item.status === 'available') {
            const count = Array.isArray(item.changes) ? ` (change entries: ${item.changes.length})` : '';
            console.log(`Compared: ${item.step}${count}`);
            continue;
        }
        const hint = snapshotHint([item.step]);
        console.log(`Not compared: ${item.step} (${item.reason ?? 'unavailable'}).` + (hint ? ' Evidence options: ' + hint : ''));
    }
    if (result.reasons.some(reason => reason.code === 'incompatible-manifest-kinds'))
        console.log('Compare two Evidence directories or two Journeys, not one of each.');
}
async function standaloneSnapshot(o, only) {
    if (!o.out || only.includes('lifecycle') || o.scope !== undefined && (!o.scope.trim() || o.scope.length > 256))
        throw invalid();
    const out = o.out;
    await pages.inspect(o, async (client) => {
        fs.mkdirSync(out, { mode: 0o700 });
        for (const name of only) {
            const scopeHash = createHash('sha256').update(o.scope ?? 'body').digest('hex');
            let value;
            if (name === 'env') {
                const runtime = await client.evaluate('(' + environment.snapshot.toString() + ')()');
                const browser = await client.send('Browser.getVersion');
                value = { schemaVersion: 1, source: 'Chrome environment', browser: { product: browser.product, protocolVersion: browser.protocolVersion, jsVersion: browser.jsVersion }, runtime };
            }
            else if (name === 'storage') {
                value = await client.evaluate(inspectors.expression('storage'));
            }
            else {
                const module = name === 'dom' ? dom : css;
                value = { ...module.contract(await client.evaluate(module.expression(o.scope))), scopeHash };
            }
            const file = name === 'env' ? 'environment' : name === 'storage' ? 'storage' : name + '-contract';
            write(path.join(out, file + '.json'), 'Standalone CDP, unverified host association', value);
        }
    });
}
if (require.main === module)
    main().catch(error => {
        console.error(errorMessage(error));
        process.exitCode = 1;
    });
module.exports = { main, parse };
