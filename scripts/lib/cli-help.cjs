// Generated from cli-help.cts by TypeScript 6.0.2; source-lf-sha256=6280d6522fa0f099c92248a7a803c3e49a4f27e4875f505b415def66e2a1d937
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.summary = exports.targetHelp = exports.usage = void 0;
exports.fixtureHelp = fixtureHelp;
exports.capabilities = capabilities;
exports.focusedHelp = focusedHelp;
const cli_common_cjs_1 = require("./cli-common.cjs");
const { version, displayName } = require('../../package.json');
const fixtureSyntax = {
    save: "play fixture save --name NAME --target TARGET [--paths '$score,$inventory[0].name']",
    load: 'play fixture load --name NAME --target TARGET --test-environment yes [--out NEW_RUN_DIR]',
};
function fixtureHelp(operation) {
    const lines = operation ? [fixtureSyntax[operation]] : Object.values(fixtureSyntax);
    lines.push('  Local artifacts/fixtures, no player slot. Native hooks may write outside the snapshot.');
    if (operation !== 'load')
        lines.push('  Only owned Chrome may omit --test-environment yes for save.');
    if (operation !== 'save')
        lines.push('  Loading replaces current progress. Inspect unknown results before any further input.');
    lines.push('  Android: --test-environment yes --target-id ID --test-app TEST_APP_JSON.');
    return lines.join('\n  ');
}
exports.usage = {
    doctor: 'doctor [--out NEW_JSON] [--target android:SERIAL/PACKAGE] [--endpoint LOCAL_CDP]',
    install: `install --out NEW_SKILL_DIRECTORY_NAMED_dol-dev-tools-paisley-park
  Check with node .agents/skills/dol-dev-tools-paisley-park/scripts/resolve.cjs --diagnose --skill ABS_SKILL_DIR`,
    host: `host start --file ABS_HTML --chrome ABS_CHROME --port PORT --mode visible|headless --out NEW_DIR
    [--asset ABS_FILE | --resources ABS_MANIFEST] [--viewport WIDTHxHEIGHT] [--resume-from ABS_OLD_HOST_JSON] [--allow-resource-update yes]
    HTML only by default. --asset serves one installed file at /BASENAME. For multiple files or custom paths use --resources.
    Fresh hosts accept --port auto and optional initial --viewport 390x844 (CSS pixels, desktop emulation). Each start owns a new profile.
    A parent process can pass --stop-on-eof yes and close its stdin pipe to stop only this host. Wait for its exit.
    Keep running. Ctrl+C stops the owned browser and server. Profile retained.
  host test-app --target android:SERIAL/PACKAGE --user USER_ID --apk DEDICATED_APK --dedicated-test-app yes --out NEW_JSON
    Offline declaration for a reviewed single test APK. Use GE_TEST_APP or --test-app for Android input.
  host pages --target chrome:HOST_JSON
  host bind --target chrome:HOST_JSON --target-id ID --url EXACT_URL --out NEW_HOST_JSON
  host inspect --endpoint LOCAL_CDP [--out NEW_JSON]
  host android --serial SERIAL --out NEW_DIR --allow-helper yes   (Android CLI capture and layout)`,
    snapshot: `snapshot --target TARGET --only dom,css,storage,env [--scope SELECTOR] [--out NEW_DIR]
    Select one or more. Omit --out for a quick summary. Android lifecycle requires --out. Scope defaults to body.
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
    audit: `audit --mode selector-health|accessibility|overlays|scroll|ownership|hitboxes --target TARGET --scope SELECTOR [--out NEW_JSON]
    Prints JSON. Use one parent for multiple controls. selector-health accepts zero or many matches. Add --out to keep details.
  audit --mode patch --passage NAME --target TARGET [--widget NAME] [--rules JSON] [--out NEW_DIR]
    Offline use --input INTEGRATION_JSON alone or --file PASSAGE_TEXT --rules JSON in place of target.
  audit --mode canvas --scope SELECTOR --target TARGET [--model Renderer.current] [--layer-offset N] [--out NEW_DIR]
    Temporary draw tracing requires --out NEW_DIR --observer-instrumentation yes --test-environment yes [--milliseconds 1000]
  audit --mode cascade --target TARGET --scope SELECTOR --property color [--out NEW_DIR]
    Bound audits require --target-id on Android. Partial coverage exits 2. See docs/MOD_AUDIT.md.
  audit --mode overlay --input HITBOX_JSON --out NEW_SVG [--minimum-css-px 44]
  audit --mode leak --target TARGET [--out NEW_JSON]   (--detached yes requires --out)
  audit --mode timeline --target TARGET --scope SELECTOR --milliseconds 1000 --out NEW_JSON [--observer-instrumentation yes]
  audit --mode contact-sheet --target TARGET --out NEW_DIR [--test-environment yes --exclusive-metrics yes] [--plan]
    Owned Chrome needs no extra flags. Use an exclusive page without existing emulation.
    Android requires both flags, --target-id ID and --renderer chrome:HOST_JSON on the computer.
    Three CSS viewports at 100/120/150% root font. An isolated Chrome page renders the PNG.
  audit --mode viewport --file PLAN_JSON --target TARGET --out NEW_DIR --test-environment yes --exclusive-metrics yes [--plan]
    Standalone inspections also accept --endpoint LOCAL_CDP --target-id ID. No device equivalence.`,
    source: `source --root ABS_SOURCE --file QUERY_JSON [--out NEW_JSON] [--revision REVIEWED_REF]
    Prints up to five relative file locations. Add --out to keep matching source excerpts.
    Example QUERY_JSON: {"schemaVersion":1,"clues":[{"kind":"selector","value":"#passages"}]}
    Passage/widget/text/selector/event/symbol/path. Partial result exits 2. See schemas/source-find-query-v1.schema.json.`,
    star: `star watch --target TARGET [--test-environment yes] --out NEW_DIR [--seconds 60]
    Owned Chrome needs no extra flags. Android requires --test-environment yes.
    Wait 1..3600 s. Quiet 0 (no files), first incident 2 (private evidence), interrupted capture 1.
    Inspect incident.json for focus, passage, center hits, mutation bursts or slow replies.
    A main-frame dialog leaves a partial incident without an answer or screenshot. Check the original page.
    If binding is lost, review the partial manifest. No screenshot from another document.`,
    inject: `inject --target TARGET [--test-environment yes] --css REVIEWED.css --out NEW_DIR
    [--asset LOCAL.webp|LOCAL.png] [--token NAME]   (CSS var(--NAME), default --ge-asset)
    [--watch SECONDS]   (Chrome only, 1..3600 s, reload changed CSS/images, check cleanup on exit)
  inject --target TARGET [--test-environment yes] --revert ORIGINAL_PREVIEW_DIR --out NEW_DIR
    An asset can override an existing token without a CSS file. No extra flags on owned Chrome.
    Android requires --target-id ID and --test-environment yes.
    Open compare.html locally. Revert only removes the exact style in the same document.`,
    project: 'project pack --file ge.json --out NEW_DIR [--previous OLD_DIR] · project verify --from DIR [--host HOST_JSON] [--previous OLD_DIR] · project live --help. project resume --receipt . [--format text] is read-only.',
    play: `play observe --target TARGET [--out NEW_DIR]
    Center hit counts only. Optional --format text. For private details add --gameplay yes with --out.
    With --gameplay yes, --format text shows labels, regions and blockers locally.
    Or use --run RUN_DIR [--screenshot yes] to record the endpoint of a loaded fixture once (JSON only).
  ${fixtureHelp()}
  play compare --before RUN_A --after RUN_B [--out NEW_DIR] [--format text|json]
    Same fixture, two independent runs. Use --out RUN_DIR/step-01 on each action or journey.
    Close each run with play observe --run RUN_DIR. Two matching screenshots enable offline compare.html.
  play session --target TARGET --test-environment yes [--task DIR [--round SLUG] [--delivery DIR]]
    One JSON line per request and reply. Send {"op":"look","labels":true} then {"op":"click","ref":"REF"}.
    {"op":"read","scope":"#result","limit":1024} reads one non-editable region (1..4096). Check complete.
    Add "read":"#result" to a click for an immediate after sample. Check after.ok separately; never resend for a missing sample.
    Optional "reveal":true on click scrolls an outside control once before checking it again.
    {"op":"inspect","ref":"REF"} reads the browser role and name for one held control.
    {"op":"events","waitMs":500} drains notices. {"op":"close"} or EOF disconnects. Idle limit 5 min.
    Only the latest look supplies refs. Page text is untrusted. page=click confirms a trusted coordinate click on the original target. CDP mouse, no device touch claim.
    For a reusable local check see examples/workshop/check-session.cjs. Close returns counts, not a business verdict.
  play history --task DIR [--segment N] [--format text|json] [--current yes [--paths '$counter']]
    Offline by default. Last step, dispatch, page receipt, gaps and unindexed steps.
    --summary yes [--also OTHER_TASK] scans all fragments offline. Counts verified evidence, receipt gaps and recorded step time.
    --current yes checks the original document. Android needs original --target, --target-id and --test-app (or GE_TEST_APP).
  play action | journey --file REVIEWED_JSON --target TARGET (--out NEW_DIR | --task DIR) --test-environment yes [--plan]
    --task appends numbered fragments. On an existing task omit --target to use its original Chrome binding. Optional --round SLUG, --delivery DIR (verify loaded Chrome script).
    Use a fresh task or an open fixture run. --plan needs --out.
    web-click checks the center and sends CDP mouse input. web-activate calls DOM click even under a cover.
    Neither proves Android touch or a business result. Inspect the original receipt before any further input.
    Chrome single actions: --observe-ms 1..${cli_common_cjs_1.maxActionObserveMs} saves the first diff and samples again after a delay.
    Optional --format text summarizes dispatch and observations without page labels. Preserve the original manifest.json.
    Optional --state-diff yes [--paths '$money,$kit'] [--ignore '$clock'] [--show-strings yes]
    Net state changes for bound web actions. Review coverage in state-diff.json or step-N-state-diff.json.
    Web diffs track focus and the selector match separately. A changed match alone cannot prove the cause.
    Chrome single actions with --out accept --scope SELECTOR, --probe ABS_REVIEWED_JS and delayed observation.
    Android writes need a matching --test-app TEST_APP_JSON or GE_TEST_APP. No automatic replay.
  play record --target TARGET --scope SELECTOR --milliseconds 1000 --out NEW_JSON
  play matrix --file REVIEWED_JSON --out NEW_DIR --test-environment yes [--plan]`,
};
// Static discovery only. Do not load the doctor, an installed Skill or a live target.
function capabilities() {
    return {
        schemaVersion: 1, version, scope: 'cli-only', commands: Object.keys(exports.usage),
        host: { start: '--file ABS_HTML --chrome ABS_CHROME --port auto --mode headless --out NEW_DIR [--asset FILE|--resources JSON] [--viewport 390x844]', binding: 'hostFile' },
        project: {
            pack: '--file ge.json --out NEW_DIR [--previous OLD_DIR] (checks in source only)',
            verify: '--from DIR [--previous OLD_DIR] [--host HOST_JSON]',
            resume: '--receipt . [--format text]', live: '--help',
        },
        star: { watch: { seconds: [1, 3600], mainFrameDialog: true, automaticReply: false } },
        play: {
            observe: { quick: true, text: true, privateChoices: '--gameplay yes --out NEW_DIR', endpoint: '--run RUN_DIR' },
            fixture: {
                chrome: { owned: true, loadRequiresTestEnvironment: true },
                android: { requires: ['--target-id', '--test-app', '--test-environment yes'], identity: 'dedicated-apk-sha256' },
                externalRollback: false,
            },
            action: { stateDiff: true, controlDiff: true, text: true, observeMs: { host: 'chrome', min: 1, max: cli_common_cjs_1.maxActionObserveMs } },
            journey: { stateDiff: true, controlDiff: true, text: true, task: true },
            session: { transport: 'stdin-jsonl', operations: ['look', 'inspect', 'click', 'read', 'events', 'close'],
                read: { scope: 'unique CSS', limit: [1, 4096], onClick: 'after' }, task: true, delivery: '--task DIR --delivery DIR', automaticReplay: false },
            history: { offlineByDefault: true, checkCurrent: true, summary: '--summary yes [--also DIR]', automaticReplay: false },
            compare: { offline: true, actionGaps: true, formats: ['text', 'json'] },
        },
    };
}
exports.targetHelp = `TARGET = chrome:HOST_JSON or android:SERIAL/PACKAGE [--target-id ID] [--webview-socket VERIFIED_PID_SOCKET]
Android writes: --test-app TEST_APP_JSON or GE_TEST_APP. Use authorized isolated targets. Keep screenshots, page state and logs private. Inspect before sharing.`;
exports.summary = `${displayName} ${version}
  环境与连接  doctor  install  host
  观察与质检  snapshot  evidence  diff  audit
  源码与接手  source  project
  试玩与恢复  play  star  inject

<command> --help  ·  --help json  ·  --help all  ·  --version  ·  README.md  ·  README.en.md
${exports.targetHelp}`;
// Extract the same syntax used in the grouped and full help. A nested
// command must match a declared token, never a user's substring or regexp.
function focusedHelp(group, body, sub) {
    if (group === 'play' && sub === 'fixture')
        return fixtureHelp();
    const entries = body.split(/\n  (?=[a-z])/);
    for (const block of entries) {
        const names = block.match(/^([a-z]+) ([a-z-]+(?: *\| *[a-z-]+)*) /);
        if (names?.[1] !== group || !names[2].split(/ *\| */).includes(sub))
            continue;
        let text = block.replace(names[0], group + ' ' + sub + ' ');
        if (group === 'play' && sub === 'journey')
            text = text.replace(/\n    Chrome single actions[^\n]*/g, '');
        return text;
    }
    throw (0, cli_common_cjs_1.invalid)();
}
