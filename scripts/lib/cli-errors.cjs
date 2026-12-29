// Generated from cli-errors.cts by TypeScript 6.0.2; source-lf-sha256=0c0d49c7374277d302b8c3e8d73f39796e77bd510c1ccbd84880d4a2fd619933
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.snapshotHint = snapshotHint;
exports.errorMessage = errorMessage;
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
    const detail = require('./diagnostics.cjs').describe(error);
    if (detail) {
        const method = detail.method ? 'method=' + detail.method + '; ' : '';
        const field = detail.field ? 'field=' + detail.field + ': ' : '';
        const reason = detail.reason ? 'reason=' + detail.reason + '; ' : '';
        return `[${detail.code} stage=${detail.stage}] ${method}${field}${reason}${detail.hint}`;
    }
    const known = {
        FIXTURE_TARGET: ['fixture.target', 'Use an authorized disposable copy. Loads and Android exports require --test-environment yes. Android needs an exact page and a verified dedicated APK.'],
        FIXTURE_NAME: ['fixture.path', 'Use one local name under artifacts/fixtures. Do not use paths, links or reserved device names.'],
        PLAY_ACTION_NAME: ['play.command', 'Use play action --help for a file or play session --help for live controls. No input sent.'],
        PLAY_SESSION_INPUT: ['play.session', 'Use --test-environment yes and one JSON object per line. Try {"op":"look"}. Round and delivery require --task. See play session --help.'],
        PLAY_OBSERVATION: ['play.look', 'Check the document or narrow the selector. Prior references are invalid.'],
        PLAY_TASK_BINDING: ['play.target', 'Check the original Chrome binding or Android --target, --target-id and test build. Incomplete identity cannot prove a current match. Bind a new segment explicitly.'],
        PLAY_HISTORY_SUMMARY: ['play.history', 'Use play history --task DIR --summary yes [--also OTHER_DIR] offline without a target, --current, --segment or --paths.'],
        PLAY_TASK_INVALID: ['play.history', 'Use the original GE task directory or a fresh directory. Keep history.sqlite, the step folders and any fixture start together.'],
        PLAY_TASK_OPTIONS: ['play.task', 'Use --task DIR instead of --out for executed Action or Journey. Optional --round SLUG and Chrome --delivery DIR. Use --out for plan, probe, scope or --observe-ms.'],
        PLAY_TASK_WRITE: ['play.task', 'Journal could not record a step. Preserve the task and inspect the original page before further input.'],
        PLAY_DELIVERY_MISMATCH: ['play.delivery', 'Check project verify --from DIR --host HOST_JSON against the original delivery and exact document. No input was sent.'],
        PLAY_BUSY: ['play.input', 'Another GE writer is using this profile, Android device or task. Check its result before continuing.'],
        PLAY_LOCK: ['play.input', 'Check local temporary directory ownership and SQLite locking. Do not remove another process lock.'],
        FIXTURE_INVALID: ['fixture.input', 'Check the original fixture.json and save.dat together. Do not import unknown saves.'],
        FIXTURE_UNSUPPORTED: ['fixture.native', 'This game does not expose the supported native SugarCube save and render APIs. No slot fallback.'],
        FIXTURE_BUSY: ['fixture.ready', 'Wait for a playable scene, a closed dialog and an idle engine. No fixture operation was sent.'],
        FIXTURE_INCOMPATIBLE: ['fixture.identity', 'The game or engine does not match this fixture. No import was sent.'],
        FIXTURE_REFUSED: ['fixture.save', 'The current scene changed or does not allow saving. No export was requested.'],
        FIXTURE_STATE: [
            'fixture.state',
            error?.fixtureReason === 'accessor'
                ? 'A selected path crosses a getter. Choose an own data field instead. See docs/REPLAY.md. No export was requested.'
                : 'Choose existing state with --paths. Include a verifiable field if all three default fields are absent.',
        ],
        PLAY_RUN_INVALID: ['play.run', 'Check the original run directory and intact start/end records. A missing end cannot prove the result.'],
        PLAY_RUN_CHANGED: ['play.run', 'The document, game or native load changed. Recheck the active run. No endpoint recorded.'],
        PLAY_RUN_MISMATCH: ['play.compare', 'Use two distinct verified loads of the same fixture with matching initial state.'],
        PLAY_STEP_INVALID: ['play.compare', 'Check step-* folders, action digests, document and capture times. Keep records from other runs separate.'],
        FIXTURE_UNCONFIRMED: ['fixture.result', 'The native operation may have run. Inspect the current scene and local output before continuing. Do not replay automatically.'],
        FIXTURE_UNSTABLE: ['fixture.render', 'Load was sent but a stable new passage was not confirmed. Inspect the live page. Do not retry blindly.'],
        FIXTURE_MISMATCH: ['fixture.verify', 'The loaded scene or selected variables differ from the saved start. Stop the comparison and inspect the live game.'],
        OUTPUT_REQUIRED: ['cli.output', 'field=out: add --out with a new private output path for this operation.'],
        AUDIT_RESULT: ['audit.read', 'Incomplete inspection data. Check the selected document and scope before drawing conclusions.'],
        AUDIT_SCOPE_INVALID: ['audit.scope', 'field=scope: use one valid CSS selector, up to 256 characters.'],
        AUDIT_SCOPE_MISSING: ['audit.scope', 'field=scope: no matching element. Check the current document and try audit --mode selector-health with the same scope.'],
        AUDIT_SCOPE_AMBIGUOUS: ['audit.scope', 'field=scope: multiple matches. Select one shared parent to inspect its controls, or use audit --mode selector-health to count matches.'],
        CANVAS_LAYER_RANGE: [
            'audit.canvas',
            'field=layer-offset: choose a non-negative layer index below the layer count. ' +
                'Use layerWindow.nextOffset from the previous read.',
        ],
        CANVAS_MODEL: [
            'audit.canvas',
            'field=model: choose a data path such as Renderer.current with layers and the selected canvas or context.',
        ],
        CANVAS_OPT_IN: [
            'audit.canvas',
            'Use --observer-instrumentation yes --test-environment yes only in a disposable copy. Optional --milliseconds 100..10000.',
        ],
        CANVAS_ACTIVE: [
            'audit.canvas',
            'A draw observer already owns this page. Let the current capture finish first.',
        ],
        CANVAS_CAPTURE: [
            'audit.canvas',
            'Check the original document and observer cleanup. Do not replace another observer or reuse an unconfirmed page.',
        ],
        PATCH_QUERY: ['audit.patch', 'field=passage: select one exact Passage and an optional simple --widget name.'],
        PATCH_RULES: [
            'audit.patch',
            'field=rules: provide 1..32 reviewed findString or findRegex checks. No replacements or callbacks.',
        ],
        PATCH_AUDIT_INPUT: [
            'audit.patch',
            'field=input: use one integration-N.json or supply --file with one bounded UTF-8 passage and --rules.',
        ],
        AUDIT_SCOPE: ['audit.scope', 'field=scope: select exactly one element in the bound document.'],
        CASCADE_PROPERTY: ['audit.cascade', 'field=property: use one supported lowercase CSS property such as color.'],
        STATE_PATH: [
            'state.selection',
            'field=paths/ignore: choose distinct $variable, .field and [index] paths. Use quoted lists. Text values require --paths.',
        ],
        STATE_UNAVAILABLE: [
            'state.read',
            'No readable SugarCube variable tree. ' +
                'Check the bound document and engine readiness before continuing. ' +
                'Inspect any existing action receipt first.',
        ],
        STATE_MISMATCH: [
            'state.compare',
            'Use intact state.json files from the same document, engine and selection. ' +
                'Check missing capture or changed inputs. ' +
                'Do not replay an action.',
        ],
        STATE_INCOMPLETE: [
            'state.coverage',
            'Review omitted paths, the observation limit and acknowledged actions. Narrow --paths. Do not replay.',
        ],
        STATE_TARGET: [
            'state.target',
            'Use bound web actions with --target. Android also requires the precise --target-id.',
        ],
        TEST_APP_REQUIRED: ['target.test-app', 'Use host test-app with a reviewed dedicated APK. Set GE_TEST_APP or pass --test-app matching the device and package.'],
        TEST_APP_CHANGED: ['target.test-app', 'Android user or installed APK changed. Check the dedicated test installation.'],
        TEST_APP_UNVERIFIED: ['target.test-app', 'Check pm path, sha256sum and process UID for the selected user. Use a single base APK without splits.'],
        TEST_BUILD_INVALID: [
            'target.declare', 'Provide --dedicated-test-app yes, the reviewed APK, user ID and exact Android target.',
        ],
        WATCH_SECONDS: ['star.watch', 'field=seconds: Provide a whole number of seconds from 1 to 3600.'],
        WATCH_PROBE: [
            'star.watch',
            'Unable to validate the bound observer. Check target generation and document readiness.',
        ],
        WATCH_DIALOG_OPENED: [
            'star.watch',
            'A main-frame dialog opened. No reply was sent. Check the original page and partial incident before further input. Do not replay.',
        ],
        WATCH_INCOMPLETE: [
            'star.capture',
            'Inspect the partial incident in the private output directory. Verify the original document and free space.',
        ],
        TEST_ONLY: [
            'target.authority',
            'Check the owned Chrome host file or pass --test-environment yes on an isolated target. ' +
                'Android also needs --target-id and, for contact-sheet, --exclusive-metrics yes.',
        ],
        OUTPUT_PARENT: [
            'cli.output',
            'Create a writable parent for the new --out path. Existing files are never replaced.',
        ],
        SHEET_CONTROLS: [
            'audit.contact-sheet',
            'Check the selected page. Control measurements were incomplete. Inspect the partial manifest.',
        ],
        SHEET_SCALE: [
            'audit.font',
            'The page did not hold the requested root font size. Review root styles and the partial manifest.',
        ],
        SHEET_VIEWPORT: [
            'audit.viewport',
            'Observed viewport or screenshot dimensions differ from the request. Review the partial matrix.',
        ],
        SHEET_CLEANUP: [
            'audit.cleanup',
            'Font cleanup or measurement is unconfirmed. Preserve the original document and inspect the affected cell.',
        ],
        SHEET_INCOMPLETE: [
            'audit.capture',
            'Inspect the last cell and the metrics cleanup in manifest.json. An incomplete matrix is not a contact sheet.',
        ],
        SHEET_RENDERER: [
            'audit.prerequisites',
            'For Android, supply --renderer chrome:HOST_JSON for local composition. No browser metrics were changed.',
        ],
        SHEET_RENDERER_CLEANUP: [
            'audit.compose',
            'Could not confirm cleanup of the temporary Chrome context. Inspect the owned browser and original screenshots.',
        ],
        SHEET_COMPOSE: [
            'audit.compose',
            'Local composition failed. Check the isolated Chrome, available space and the nine original image hashes.',
        ],
        PATCH_WATCH: [
            'inject.watch',
            'Use --watch 1..3600 with reviewed CSS or an asset on a bound Chrome test page. Do not combine it with --revert.',
        ],
        PATCH_WATCH_STOPPED: [
            'inject.watch',
            'Preview stopped before the first change was applied. No style was injected. To try again, use a new --out directory.',
        ],
        PATCH_WATCH_PENDING: [
            'inject.watch',
            'The file changed at the end of the preview. ' +
                'The comparison shows only the last applied input. ' +
                'See manifest.json before resuming.',
        ],
        PATCH_WATCH_IO: [
            'inject.watch',
            'Cannot watch the declared local files. Check their parent folders and access. Review the last receipt before resuming.',
        ],
        PATCH_INPUT: [
            'inject.input',
            'Use reviewed UTF-8 CSS up to 128 KiB. ' +
                'Use local fragments or inline image data in url(), without imports or external resources. ' +
                'For assets use PNG/WebP up to 2 MiB. ' +
                'Supply --revert with the original directory alone.',
        ],
        PATCH_DOCUMENT: [
            'inject.document',
            'The preview belongs to a different document. Check the original host, target and generation.',
        ],
        PATCH_OWNERSHIP: [
            'inject.ownership',
            'The exact preview style could not be verified. ' +
                'Retain the original receipt and inspect the live document. ' +
                'No forced removal.',
        ],
        PATCH_UNAVAILABLE: [
            'inject.apply',
            'Check valid CSS rules, image decoding and document policy. No patch was confirmed.',
        ],
        PATCH_VIEWPORT_CHANGED: [
            'inject.compare',
            'The viewport changed during preview. Check the manifest and restore a stable layout.',
        ],
        SCREENSHOT_INVALID: [
            'capture.image',
            'Review the selected viewport and page. A valid bounded PNG is required.',
        ],
        INVALID_TARGET: [
            'cli.target',
            'Choose one --target chrome:HOST_JSON or android:SERIAL/PACKAGE. A standalone --endpoint requires --target-id.',
        ],
        INVALID_SELECTION: [
            'cli.select',
            'Check --only, --include, --mode or --profile in the command help. Do not combine overlapping selections.',
        ],
        DIFF_INPUT_MISMATCH: [
            'diff.identify',
            'Use two matching snapshot contracts, two PNGs or two evidence directories.',
        ],
        PAGE_CLEANUP_UNKNOWN: [
            'target.cleanup',
            'Check the original transport and artifacts. Do not repeat an uncertain action.',
        ],
        OUTPUT_EXISTS: [
            'cli.output',
            'Output already exists. Choose a new --out path. Existing evidence was preserved.',
        ],
        REFERENCE_SNAPSHOT_MISSING: [
            'known-good.validate',
            'Check --snapshots against the source or collect the missing snapshots in a new directory.',
        ],
        PC_INPUT_INVALID: [
            'pc.validate',
            'Review explicit absolute inputs, owned host file and command help. Private input omitted.',
        ],
        PC_VIEWPORT_INVALID: ['pc.viewport', 'Use --viewport 390x844 (CSS width x height, 240..2560) on a new host without --resume-from. Use a separate host without --viewport for viewport or contact-sheet audits.'],
        PC_VIEWPORT_UNCONFIRMED: ['pc.viewport', 'The requested initial viewport or exact navigation was not confirmed. Check the owned startup record. Do not assume the page was unused.'],
        PC_HOST_STOP: ['pc.stop', 'Stop only the owning host start process with Ctrl+C. For scripted starts use --stop-on-eof yes and close the child stdin pipe. No process was stopped.'],
        PC_LOOPBACK_DENIED: ['pc.listen', 'Permission to listen on loopback was denied. Check local network permissions in the authorized environment and use a fresh --out. Chrome was not started.'],
        PC_LOOPBACK_BUSY: ['pc.listen', 'field=port: address already in use. Use --port auto for a fresh profile. To resume, keep the original port and verify its owner. Use a new --out. Chrome was not started.'],
        PC_RESOURCES_INVALID: [
            'pc.resources',
            'Use --asset ABS_FILE for one reviewed file by basename, or --resources ABS_MANIFEST for explicit mappings. Do not combine them. See docs/PC_RUNTIME.md.',
        ],
        PC_LAUNCH_INVALID: [
            'pc.launch',
            'Use an installed absolute Chrome executable, visible/headless mode and the owned HTTP instance.',
        ],
        PC_LAUNCH_FAILED: [
            'pc.launch',
            'Owned Chrome startup did not complete. Inspect this instance local logs; do not use a personal profile.',
        ],
        PC_TARGET_UNAVAILABLE: [
            'pc.target',
            'Read host pages, select exact target ID and URL, then host bind. No replacement page was adopted.',
        ],
        PC_BROWSER_UNAVAILABLE: [
            'pc.browser',
            'The original owned browser is unavailable. Inspect its instance records; no other browser will be adopted.',
        ],
        PC_BROWSER_IDENTITY_CHANGED: [
            'pc.browser',
            'Live browser, debug endpoint or Profile identity differs from the owned record. ' +
                'Preserve records and select the original instance.',
        ],
        ANDROID_DOCUMENT_CHANGED: [
            'android.document',
            'The bound WebView document changed. ' +
                'Keep existing evidence. ' +
                'Recheck the page ID and bind a fresh observation. ' +
                'Do not replay an uncertain action.',
        ],
        ANDROID_TARGET_CHANGED: [
            'android.target',
            'The App process changed. ' +
                'Check the original device, package, PID and WebView socket before selecting a page. ' +
                'Do not replay an uncertain action.',
        ],
        PC_DOCUMENT_CHANGED: [
            'pc.document',
            'Old document binding is invalid. ' +
                'Observe current pages and explicitly host bind a new document; preserve original uncertain actions.',
        ],
        PC_RESUME_IDENTITY_CHANGED: [
            'pc.resume',
            'Keep the same origin and resource inventory; reviewed source edits can use --allow-resource-update yes with --resume-from. ' +
                'Preserve the old Profile and confirm the actually loaded version.',
        ],
        PC_TEST_PROFILE_REQUIRED: ['target.profile', 'Use host start to create a new isolated test profile. Do not reuse a personal or legacy profile.'],
        PC_PROFILE_IN_USE: [
            'pc.resume',
            'The previous owned browser or endpoint may still be running. Close it before resuming; no profile was taken over.',
        ],
        PC_STOP_UNCONFIRMED: [
            'pc.cleanup',
            'Browser termination was not confirmed. Retain its Profile and local records; inspect this instance before reusing it.',
        ],
        PC_ACTION_UNSUPPORTED: [
            'pc.action',
            'Chrome supports reviewed Web actions. ' +
                'Native Android actions require their explicit Android target; see docs/PC_RUNTIME.md.',
        ],
        INVALID_CLI_ARGUMENTS: [
            'cli.parse',
            'Unknown, duplicate or incomplete option; use --help. Supplied arguments omitted.',
        ],
        UNSUPPORTED_CHECKPOINT_NAME: [
            'journey.validate',
            'field=name: Action/Journey checkpoints do not accept name. See docs/ACTIONS.md.',
        ],
        CLI_OPTION_NOT_APPLICABLE: [
            'cli.validate',
            'field=seconds: omit --seconds here. Use star watch or evidence profiles logcat, record or performance --deep. See --help.',
        ],
        CLI_WEB_PERFORMANCE_HOST: [
            'cli.validate',
            '--web-performance requires a Chrome host. ' +
                'For Android, omit it from evidence and use evidence --profile series --webview yes for WebView metrics.',
        ],
        SKILL_TARGET_EXISTS: [
            'install.preflight',
            'field=out: Existing target preserved. ' +
                'Select a target path that does not exist and is named dol-dev-tools-paisley-park; see docs/SKILL_INSTALL.md.',
        ],
        INVALID_SKILL_TARGET: [
            'install.preflight',
            'field=out: Select a target path that does not exist and is named dol-dev-tools-paisley-park; see docs/SKILL_INSTALL.md.',
        ],
        SKILL_SOURCE_INCOMPLETE: [
            'install.preflight',
            'Required Skill source files are missing, unreadable or invalid. ' +
                'Recheck the complete toolkit from its verified package; no installation was published.',
        ],
        SKILL_INSTALL_FAILED: [
            'install.write',
            'Installation failed; owned temporary files were removed. ' +
                'Check local directory permissions/filesystem support and retry an unused target; existing installations remain protected.',
        ],
        SKILL_INSTALL_INCOMPLETE: [
            'install.cleanup',
            'Installation failed and some paths could not be safely removed. ' +
                'Preserve the target and unknown leftovers; retry a different unused parent path. ' +
                'See docs/SKILL_INSTALL.md.',
        ],
        ETIMEDOUT: [
            'command.timeout',
            'Operation timed out; this is not proof of device failure or remote cancellation. ' +
                'Check the original target and execution evidence. ' +
                'Do not blindly replay an operation that may have been dispatched.',
        ],
    };
    const code = typeof error?.code === 'string' && Object.hasOwn(known, error.code) ? error.code : 'COMMAND_FAILED';
    const stage = 'command';
    const [where, message] = known[code] ?? [
        stage,
        'Command failed. Check arguments, target availability and output protection; cause unknown, raw error content omitted.',
    ];
    const missing = value?.missing;
    const hints = code === 'REFERENCE_SNAPSHOT_MISSING' && Array.isArray(missing) ? snapshotHint(missing) : '';
    return `[${code} stage=${where}] ${message}` + (hints ? ' Evidence options: ' + hints : '');
}
