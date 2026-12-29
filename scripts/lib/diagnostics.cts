declare namespace diagnostics {
  type CdpStage = 'cdp.discovery' | 'cdp.connect' | 'cdp.command';
  type Code = keyof typeof entries | 'CDP_DISCOVERY_TIMEOUT' | 'CDP_CONNECT_TIMEOUT' | 'ETIMEDOUT' | 'WEB_ACTION_REJECTED';
  type Stage = (typeof entries)[keyof typeof entries][0] | CdpStage | 'action.result';
  interface ErrorMetadata { code?:unknown; cdpStage?:unknown; cdpMethod?:unknown; actionReason?:unknown; actionField?:unknown; pcDocumentReason?:unknown; pcDialogPending?:unknown }
  interface Diagnostic { code:Code; stage:Stage; hint:string; method?:string; field?:string; reason?:string; source?:'page-reported' }
}
// Public diagnostic metadata is finite; page messages, input and paths never pass through.


const methods = new Set(['Input.dispatchMouseEvent','Runtime.evaluate','Runtime.callFunctionOn','Runtime.getProperties','Runtime.enable',
  'DOM.getDocument','DOM.querySelector','DOM.getDetachedDomNodes','CSS.getComputedStyleForNode',
  'Page.getFrameTree','Page.getNavigationHistory','Page.navigate','Page.reload','Page.captureScreenshot','Network.enable']);
const cdpStages = ['cdp.discovery','cdp.connect','cdp.command'];
const fields = ['action','type','selector','value','x','y','degrees'];
const initialDocumentReasons = new Set(['initial-empty-document','initial-url-mismatch','initial-context-unavailable','initial-loader-unavailable']);


const entries = {
  WAIT_CONDITION_TIMEOUT: ['journey.wait','The selected condition was not confirmed within its window. Check lastMatches, the intended selector and page state before continuing.'],
  WAIT_SELECTOR_INVALID: ['journey.wait','Fix the CSS selector in this wait step. Inspect previous steps before starting another run.'],
  TEST_APP_CHANGED: ['target.test-app','Confirm the dedicated APK, selected user and foreground process. Check the original target before sending input.'],
  TEST_APP_UNVERIFIED: ['target.test-app','Check installed APK bytes, Android user and matching process UID. Split APKs are not supported.'],
  PC_TEST_PROFILE_REQUIRED: ['target.profile','Use host start with a new isolated profile. Keep any previous profile separate.'],
  PC_DIALOG_PENDING: ['action.result','A page dialog opened without an observed close event. Inspect the original page and manifest before any further action. Do not replay the input.'],
  PC_DOCUMENT_CHANGED: ['pc.document','Verify the original page, then bind the exact current document for new work. Do not replay input.'],
  PC_TARGET_UNAVAILABLE: ['pc.target','The exact owned page is unavailable. Inspect host pages; no replacement page was adopted.'],
  PC_BROWSER_METADATA_INVALID: ['pc.browser','The original browser identity response is malformed. Inspect the owned endpoint; this does not prove a device fault or process change. No other browser was adopted.'],
  PC_BROWSER_UNAVAILABLE: ['pc.browser','The original owned browser is unavailable. Inspect its local instance records; no other browser was adopted.'],
  PC_BROWSER_IDENTITY_CHANGED: ['pc.browser','The live browser, endpoint or Profile differs from the original record. Preserve original execution evidence; do not retarget.'],
  PC_ACTION_UNSUPPORTED: ['pc.action','Use reviewed Web actions for Chrome; native Android actions require their explicit Android target.'],
  PC_CLEANUP_UNCONFIRMED: ['pc.cleanup','Owned instance cleanup was not fully confirmed. Retain its Profile and local records, including startup-failure.json when present; inspect this instance before reusing it. Do not assume its browser or HTTP listener is closed. No automatic cleanup retry or operation replay.'],
  SOURCE_REQUEST_INVALID: ['source.request','Use schemaVersion 1, bounded literal clues and limits. Supply an absolute --root; query files omit root/revision. See docs/GAME_SOURCE.md.'],
  SOURCE_QUERY_INVALID: ['source.query','Provide a readable regular UTF-8 JSON query file at most 65536 bytes; no output was published. See schemas/source-find-query-v1.schema.json.'],
  SOURCE_ROOT_UNAVAILABLE: ['source.identity','Check the reviewed source directory and permissions. No game download or alternate root was selected.'],
  SOURCE_REVISION_UNAVAILABLE: ['source.identity','Use the repository root and a locally available reviewed Git ref. No checkout, fetch or fallback revision was used.'],
  SOURCE_READ_FAILED: ['source.search','The selected source could not be read reliably. Inspect access and local source availability; cause unknown.'],
  SOURCE_CANCELLED: ['source.search','Source search was cancelled before a result was published. No source or gameplay was modified.'],
  SOURCE_TIMEOUT: ['source.search','Read-only search exceeded its elapsed budget; this does not diagnose a device. Narrow clues/root or review limits before a new local query.'],
  SOURCE_RUNTIME_UNAVAILABLE: ['source.runtime','This command requires Node 26+ and the complete prebuilt scripts/lib/source-find.cjs file. No TypeScript compiler or runtime loader is needed or installed automatically.'],
  SOURCE_OUTPUT_EXISTS: ['source.output','Existing output preserved. Choose a new local output filename; do not delete unknown data to retry.'],
  SOURCE_OUTPUT_TOO_LARGE: ['source.output','Result exceeds the output budget. Narrow the query or reduce maxResults/contextLines; no output was published.'],
  SOURCE_OUTPUT_FAILED: ['source.output','Result publication failed. Check the existing parent directory, permissions and same-filesystem hard-link support. No overwrite/copy fallback was performed. Inspect the selected output before retrying.'],
  SOURCE_OUTPUT_INCOMPLETE: ['source.cleanup','Result publication or owned temporary cleanup could not be confirmed; an output may already exist. Preserve unknown leftovers; inspect the selected parent before retrying a new output name.'],
  ANDROID_DOCUMENT_URL_UNAVAILABLE: ['context.identity','The complete document URL could not be verified. Check the original peer capabilities and binding; do not weaken identity checks or replay an uncertain operation.'],
  CDP_TARGET_MISSING: ['cdp.target','The selected page is absent. Check the original target identity; do not select another page by title.'],
  CDP_TARGET_TITLE_MISMATCH: ['cdp.target','Pages are present but none match the default title "Degrees of Lewdity". Verify the app PID and WebView socket, run inspect on the verified endpoint, then use --target-id with the intended page ID. No page was selected.'],
  CDP_TARGET_AMBIGUOUS: ['cdp.target','Page selection is ambiguous. Inspect the target inventory and bind the reviewed target ID.'],
  CDP_CONNECTION_CLOSED: ['cdp.transport','The transport closed. Check the original target and pending execution evidence. Do not blindly replay an operation.'],
  CDP_COMMAND_REJECTED: ['cdp.command','The protocol rejected the command. Check supported capabilities and the original target; raw protocol content omitted.'],
  ACTION_INVALID: ['action.validate','Use a supported Action object with only its documented fields.'],
  ACTION_FIELD_MISSING: ['action.validate','Provide the required field using the Action format in docs/ACTIONS.md.'],
  ACTION_FIELD_INVALID: ['action.validate','Check the documented field type and range; supplied data omitted.'],
  ACTION_LENGTH_EXCEEDED: ['action.validate','Reduce the field to its documented limit; do not split and replay a possible side effect automatically.'],
  ACTION_INPUT_UNSUPPORTED: ['action.validate','Use supported native input characters or the reviewed web-input route; supplied data omitted.'],
} as const;
/** @type {Record<string,string>} */
const rejections: Record<string,string> = {
  selector: 'Invalid selector. Check the CSS syntax on the bound page.',
  covered: 'Another element receives the center hit. Check audit --mode hitboxes and clear the obstruction before testing reachability.',
  outside: 'The target center is outside the viewport. Check the scroll position and the visible target.',
  changed: 'The control moved or changed during hover. Check the current item and any hover effects.',
  'pointer-unconfirmed': 'The intended click could not be confirmed. Check the target and the result before any further input.',
  missing: 'The page reported no matching node. Independently inspect the selector and current document before a new reviewed action.',
  ambiguous: 'The page reported multiple matching nodes. Narrow the selector using current identity and ownership evidence.',
  unavailable: 'The page reported an availability guard rejection. Inspect connected, disabled, inert and visible state; do not force a click.',
  'unsupported-type': 'The page reported an unsupported web-input control. Inspect its actual type and use a reviewed original entry point.',
  'focus-unconfirmed': 'The page did not confirm focus. Inspect the current control and document before continuing.',
};

function cdpTimeout(stage: diagnostics.CdpStage, method?: string) {
  const message = stage === 'cdp.discovery' ? 'CDP discovery timeout' : stage === 'cdp.connect' ? 'CDP connection timeout'
    : 'CDP evaluation timeout'; // Legacy message/manifest reason; new metadata identifies the actual command.
  const code = stage === 'cdp.discovery' ? 'CDP_DISCOVERY_TIMEOUT' : stage === 'cdp.connect' ? 'CDP_CONNECT_TIMEOUT' : 'ETIMEDOUT';
  return Object.assign(new Error(message), {code,cdpStage:stage,
    ...(methods.has(method as string) ? {cdpMethod:method} : {})});
}

function describe(error: unknown): diagnostics.Diagnostic | null {
  // Read an unknown metadata view; every exported field is still checked below.
  const metadata = error as diagnostics.ErrorMetadata | null | undefined;
  const code = metadata?.code;
  const phase = typeof metadata?.cdpStage === 'string' ? metadata.cdpStage : '';
  const method = typeof metadata?.cdpMethod === 'string' ? metadata.cdpMethod : '';
  const field = typeof metadata?.actionField === 'string' ? metadata.actionField : '';
  const reason = typeof metadata?.actionReason === 'string' ? metadata.actionReason : '';
  const pendingDialog = code === 'ETIMEDOUT' && phase === 'cdp.command' && metadata?.pcDialogPending === true;
  const initialReason = typeof metadata?.pcDocumentReason==='string'&&initialDocumentReasons.has(metadata.pcDocumentReason)?metadata.pcDocumentReason:undefined;
  let stage: diagnostics.Stage, hint: string;
  if (code === 'CDP_DISCOVERY_TIMEOUT' || code === 'CDP_CONNECT_TIMEOUT' || code === 'ETIMEDOUT' && cdpStages.includes(phase)) {
    stage = code === 'CDP_DISCOVERY_TIMEOUT' ? 'cdp.discovery' : code === 'CDP_CONNECT_TIMEOUT' ? 'cdp.connect' : phase as diagnostics.CdpStage;
    hint = 'The CDP phase timed out; this is not proof of device failure or remote cancellation. Check the original target and execution evidence. Do not blindly replay an operation that may have been dispatched.';
    if (pendingDialog) hint = 'A page dialog opened with no observed close event. Check the dialog first. ' + hint;
  } else if (code === 'WEB_ACTION_REJECTED') {
    stage = 'action.result';
    hint = Object.hasOwn(rejections,reason) ? rejections[reason] : 'The web action was not confirmed; the rejection cause is unknown.';
    hint += ' Check the original page for effects before another input.';
  } else if(code==='PC_DOCUMENT_CHANGED'&&initialReason){
    stage='pc.document';hint='The requested initial document binding is not ready on the selected target; no binding was created. For host start, inspect startup-failure.json when available, together with the owned HTTP/Chrome records. The cause is unknown; no alternate target or automatic action retry was attempted. Preserve any historical pending effects.';
  } else if (knownCode(code)) [stage,hint] = entries[code];
  else return null;
  return {code,stage,...(code === 'ETIMEDOUT' && stage === 'cdp.command' && methods.has(method) ? {method} : {}),
    ...(stage === 'action.validate' && fields.includes(field) ? {field} : {}),
    ...(code === 'WEB_ACTION_REJECTED' ? {source:'page-reported'} : {}),
    ...(code === 'WEB_ACTION_REJECTED' && Object.hasOwn(rejections,reason) ? {reason} : {}),
    ...(pendingDialog ? { reason: 'page-dialog-opened' } : {}),
    ...(code==='PC_DOCUMENT_CHANGED'&&initialReason?{reason:initialReason}:{}),hint};
}
function knownCode(code: unknown): code is keyof typeof entries { return typeof code === 'string' && Object.hasOwn(entries,code); }
const diagnostics = {describe,cdpTimeout};
export = diagnostics;
