import type collectors from './collectors.cjs';
import type cdp from './cdp.cjs';
import type execution from './execution-context.cjs';
declare namespace actionAPI {
 type Degrees=0|90|180|270;
 type Web=({type:'web-click'|'web-activate'|'web-focus';selector:string;value?:never}|{type:'web-input';selector:string;value:string});
 type Native={type:'tap';x:number;y:number}|{type:'input';value:string}|{type:'rotate';degrees:Degrees}|{type:'back'|'home'|'launch'|'restart'|'data-reset'|'wake'|'lock'|'unlock'};
 type Closed<T> = T extends unknown ? T & Partial<Record<Exclude<'selector'|'value'|'x'|'y'|'degrees',keyof T>,never>> : never;
 type Action=Closed<Web|Native>;
 type Kind=Action['type'];
 interface Summary {type:Kind;selectorHash?:string;inputLength?:number;x?:number;y?:number;degrees?:Degrees}
 interface Operation {name:string;source:string}
 interface Guard {objectId:string;source:string;arguments?:unknown[];operation?:Operation;invocation?:{receiverId:string;callableId:string}}
 interface Options extends execution.Options {expectedUserId?:string;authorization?:unknown;projectGoal?:{scope?:unknown};store?:string;projectIntent?:string}
 interface Context {options?:Options;adb?:collectors.Adb;cleanupAdb?:(...args:string[])=>Promise<Buffer>;ensureWebview?:()=>Promise<Pick<cdp.Client,'send'|'evaluate'>|undefined>;client?:Pick<cdp.Client,'send'|'evaluate'>;assertForeground?:()=>Promise<void>;markSideEffect?:()=>void;webGuard?:Guard;cleanup?:(()=>unknown)[];resourceGeneration?:string;resourceEvidence?:unknown[];recordResource?:(value:unknown)=>void}
 interface Completed extends Summary {status:'completed';[key:string]:unknown}
 interface Failure extends Error {code?:string|number;killed?:true;cdpStage?:string;cdpMethod?:string;actionReason?:string;operationReason?:string}
}
interface ErrorView {code?:unknown;killed?:unknown}
interface WebResult {ok?:unknown;guardRejected?:unknown;reason?:unknown;receipt?:unknown}
const {createHash}:typeof import('node:crypto')=require('node:crypto');
const {android}:typeof import('./collectors.cjs')=require('./collectors.cjs');
const diagnostics:typeof import('./diagnostics.cjs')=require('./diagnostics.cjs');

const fields:Record<actionAPI.Kind,string[]> = {
  'web-click': ['selector'], 'web-activate': ['selector'], 'web-focus': ['selector'], 'web-input': ['selector', 'value'],
  tap: ['x', 'y'], input: ['value'], back: [], home: [], launch: [], restart: [], 'data-reset': [], wake: [], lock: [], unlock: [], rotate: ['degrees'],
};
const own = (value:object, key:PropertyKey) => Object.prototype.hasOwnProperty.call(value, key);
function sanitized(raw:unknown, message:string) {
  const error=raw as ErrorView|null|undefined;
  const result:actionAPI.Failure = new Error(message);
  if (typeof error?.code === 'string' && /^[A-Z0-9_]{1,32}$/.test(error.code)) result.code = error!.code as string|number;
  else if (Number.isInteger(error?.code)) result.code = error!.code as string|number;
  if (error?.killed === true) result.killed = true;
  const detail = diagnostics.describe(error);
  if (detail?.code === 'ETIMEDOUT') {
    result.cdpStage = detail.stage;
    if (detail.method) result.cdpMethod = detail.method;
  }
  return result;
}

function validate(raw:unknown):actionAPI.Action {
  const action=raw as Record<string,unknown>|null|undefined;
  const invalid = (message:string,code:string,actionField:string) => Object.assign(new Error(message),{code,actionField});
  if (!action || typeof action !== 'object' || Array.isArray(action) || !own(action, 'type') || typeof action.type!=='string' || !own(fields, action.type) ||
      Object.keys(action).some(key => key !== 'type' && !fields[action.type as actionAPI.Kind].includes(key))) throw invalid('Invalid action','ACTION_INVALID','action');
  const missing = fields[action.type as actionAPI.Kind].find(key => !own(action,key));
  if (missing) throw invalid('Invalid action','ACTION_FIELD_MISSING',missing);
  if (action.type.startsWith('web-') && (typeof action.selector !== 'string' || !action.selector || action.selector.length > 256)) throw invalid('Invalid selector',typeof action.selector==='string'&&action.selector.length>256?'ACTION_LENGTH_EXCEEDED':'ACTION_FIELD_INVALID','selector');
  if (action.type === 'web-input' && (typeof action.value !== 'string' || action.value.length > 1024)) throw invalid('Invalid web input',typeof action.value==='string'?'ACTION_LENGTH_EXCEEDED':'ACTION_FIELD_INVALID','value');
  if (action.type === 'input' && (typeof action.value !== 'string' || !action.value || action.value.length > 256 || !/^[A-Za-z0-9 .,_@:+-]+$/.test(action.value))) throw invalid('Invalid native input',typeof action.value!=='string'||!action.value?'ACTION_FIELD_INVALID':action.value.length>256?'ACTION_LENGTH_EXCEEDED':'ACTION_INPUT_UNSUPPORTED','value');
  if (action.type === 'tap' && (!Number.isSafeInteger(action.x) || (action.x as number) < 0 || !Number.isSafeInteger(action.y) || (action.y as number) < 0)) throw invalid('Invalid tap','ACTION_FIELD_INVALID',!Number.isSafeInteger(action.x)||(action.x as number)<0?'x':'y');
  if (action.type === 'rotate' && ![0, 90, 180, 270].includes(action.degrees as number)) throw invalid('Invalid rotation','ACTION_FIELD_INVALID','degrees');
  return action as actionAPI.Action;
}

function summary(raw:unknown):actionAPI.Summary {
  const action=validate(raw);
  const result:actionAPI.Summary = { type: action.type };
  if (action.selector !== undefined) result.selectorHash = createHash('sha256').update(action.selector).digest('hex');
  if (action.value !== undefined) result.inputLength = action.value.length;
  if (action.type === 'tap') { result.x = action.x; result.y = action.y; }
  if (action.type === 'rotate') result.degrees = action.degrees;
  return result;
}

// Private in-process provenance. A page result or Action JSON cannot opt into
// authoritative zero-dispatch semantics. Local producers remain reviewed code.
const reviewedOperations=new WeakSet<actionAPI.Operation>();
function reviewedOperation(name:string,source:string){const value=Object.freeze({name,source});reviewedOperations.add(value);return value}
function webExpression(action:actionAPI.Action, guard = '', operation?:actionAPI.Operation, hasGuard = false, invocation=false) {
  // Reuse the existing DOM primitive for explicit activation and guarded operations.
  const domType=action.type==='web-activate'?'web-click':action.type;
  const rejected = hasGuard ? '{ok:false,guardRejected:true}' : '{ok:false}';
  const reject = (reason:string) => hasGuard ? rejected : `{ok:false,reason:${JSON.stringify(reason)}}`;
  return `(() => {
    const nodes = document.querySelectorAll(${JSON.stringify(action.selector)});
    if (nodes.length !== 1) return ${hasGuard ? rejected : "{ok:false,reason:nodes.length===0?'missing':'ambiguous'}"};
    const node = nodes[0];
    if (!(node instanceof HTMLElement) || !node.isConnected || node.matches(':disabled') || node.closest('[inert]') ||
        !node.getClientRects().length) return ${reject('unavailable')};
    const style = getComputedStyle(node);
    if (style.display === 'none' || style.visibility !== 'visible' || style.opacity === '0') return ${reject('unavailable')};
    ${invocation?`const currentClick=()=>{for(let p=boundReceiver,i=0;p&&i<16;p=Object.getPrototypeOf(p),i++){const d=Object.getOwnPropertyDescriptor(p,'click');if(d)return Object.hasOwn(d,'value')?d.value:null}return null};
    if(!(boundReceiver instanceof HTMLElement)||!boundReceiver.isConnected||typeof boundCallable!=='function'||currentClick()!==boundCallable)return ${rejected};
    const invokeBoundClick=receiver=>{if(receiver!==boundReceiver||currentClick()!==boundCallable)throw Error('Native invocation identity changed');return Reflect.apply(boundCallable,boundReceiver,[])};`:''}
    ${guard}
    ${operation ? `let operationDispatched=false;
    const markOperationDispatch=()=>{operationDispatched=true;};
    const operated=(function(){ ${operation.source} })();
    const completed=result=>({...result,guardRejected:${reviewedOperations.has(operation)}&&result?.guardRejected===true&&!operationDispatched});
    return operated&&typeof operated.then==='function'?Promise.resolve(operated).then(completed):completed(operated);` : ''}
    if (${JSON.stringify(domType)} === 'web-input') {
      const input = node instanceof HTMLInputElement, area = node instanceof HTMLTextAreaElement;
      if (!input && !area) return ${reject('unsupported-type')};
      if (node.readOnly || (input && ['password','file','hidden','button','submit','radio','checkbox'].includes(node.type))) return ${reject('unsupported-type')};
      const setter = Object.getOwnPropertyDescriptor(input ? HTMLInputElement.prototype : HTMLTextAreaElement.prototype, 'value').set;
      setter.call(node, ${JSON.stringify(action.value || '')});
      node.dispatchEvent(new Event('input', {bubbles:true}));
      node.dispatchEvent(new Event('change', {bubbles:true}));
    } else if (${JSON.stringify(domType)} === 'web-click') ${invocation?'invokeBoundClick(node)':'node.click()'};
    else { node.focus(); if (document.activeElement !== node) return ${hasGuard ? '{ok:false}' : reject('focus-unconfirmed')}; }
    return {ok:true};
  })()`;
}

// The public pointer path never falls back to DOM activation. The held receiver
// survives the hover check, while the host continues to check the document.
async function pointerClick(client:Pick<cdp.Client,'send'>, selector:string, mark:()=>void, foreground:()=>Promise<void>) {
  const prepare = require('./browser/pointer.cjs') as typeof import('./browser/pointer.cjs');
  type Reply={exceptionDetails?:unknown;result?:{objectId?:string;value?:unknown}};
  function reject(reason: unknown): never {
    const known=['missing','ambiguous','unavailable','selector','changed','outside','covered','pointer-unconfirmed'];
    throw Object.assign(Error('Pointer action not confirmed'),{code:'WEB_ACTION_REJECTED',
      actionReason:typeof reason==='string'&&known.includes(reason)?reason:'pointer-unconfirmed'});
  }
  const raw=await client.send('Runtime.evaluate',{
    expression:'('+prepare.toString()+')('+JSON.stringify(selector)+')',returnByValue:false
  }) as Reply;
  const objectId=raw.result?.objectId;
  if(raw.exceptionDetails||!objectId)reject(raw.result?.value);
  async function call(body:string){
    const reply=await client.send('Runtime.callFunctionOn',{objectId,functionDeclaration:'function(){return this.'+body+'}',
      awaitPromise:true,returnByValue:true}) as Reply;
    if(reply.exceptionDetails)reject(null);
    return reply.result?.value;
  }
  let armed=false;
  try {
    const point=await call('point') as {x:number;y:number}|undefined;
    if(!point||![point.x,point.y].every(v=>Number.isSafeInteger(v)&&v>=0&&v<65536))reject(null);
    const {x,y}=point;
    await foreground();
    // Hover may itself trigger page code, so journal before the first input.
    mark();
    await client.send('Input.dispatchMouseEvent',{type:'mouseMoved',x,y});
    const ready=await call('arm()');
    if(ready!==true)reject(ready);
    armed=true;
    await foreground();
    await client.send('Input.dispatchMouseEvent',{type:'mousePressed',x,y,button:'left',buttons:1,clickCount:1});
    await client.send('Input.dispatchMouseEvent',{type:'mouseReleased',x,y,button:'left',buttons:0,clickCount:1});
    const observed=await call('finish()');
    armed=false;
    if(observed!==true)reject('pointer-unconfirmed');
  } finally {
    try {if(armed)await call('finish()')}
    finally {await client.send('Runtime.releaseObject',{objectId})}
  }
}

async function executeWeb(ctx:actionAPI.Context, raw:unknown, assertForeground = ctx.assertForeground):Promise<actionAPI.Completed> {
  const action=validate(raw);
  if (!action.type.startsWith('web-') || typeof assertForeground !== 'function') throw Error('Explicit Web host required');
    await assertForeground();
    let client;
    try { client = await ctx.ensureWebview!(); } catch (error) { throw sanitized(error, 'WebView unavailable'); }
    client ||= ctx.client;
    if (!client || typeof client.evaluate !== 'function') throw new Error('WebView unavailable');
    await assertForeground();
    if(action.type==='web-click'&&!ctx.webGuard){
      try {await pointerClick(client,action.selector,()=>ctx.markSideEffect?.(),assertForeground)}
      catch(e){
        if((e as actionAPI.Failure)?.code==='WEB_ACTION_REJECTED')throw e;
        throw sanitized(e,'Pointer input failed');
      }
      return {status:'completed',...summary(action),execution:'cdp-mouse'};
    }
    let result:WebResult|null|undefined;
    // Internal reviewed semantic callers may bind a CDP object and a synchronous guard.
    // This is deliberately not an Action JSON field or an arbitrary-JS CLI option.
    if(ctx.webGuard && (!['web-click','web-input'].includes(action.type) || typeof ctx.webGuard.objectId !== 'string' || typeof ctx.webGuard.source !== 'string'))
      throw Object.assign(Error('Invalid internal guard'),{notDispatched:true});
    const operation=ctx.webGuard?.operation;
    const invocation=ctx.webGuard?.invocation;
    if(invocation!==undefined&&(action.type!=='web-click'||!invocation||typeof invocation.receiverId!=='string'||!invocation.receiverId||typeof invocation.callableId!=='string'||!invocation.callableId))throw Object.assign(Error('Invalid internal invocation'),{notDispatched:true});
    if(operation!==undefined && (action.type!=='web-click'||!ctx.webGuard||!operation||typeof operation!=='object'||Array.isArray(operation)||Object.keys(operation).length!==2||!Object.hasOwn(operation,'name')||!Object.hasOwn(operation,'source')||typeof operation.name!=='string'||!/^[a-z][a-z0-9-]{0,63}$/.test(operation.name)||typeof operation.source!=='string'||!operation.source.trim()||Buffer.byteLength(operation.source,'utf8')>32768))
      throw Object.assign(Error('Invalid internal operation'),{notDispatched:true});
    try {
      ctx.markSideEffect?.();
      if (ctx.webGuard) {
        const response = await client.send('Runtime.callFunctionOn', {
          objectId: ctx.webGuard.objectId,
          functionDeclaration: `function(...allInputs) { const observedInputs=${invocation?'allInputs.slice(0,-2)':'allInputs'}; ${invocation?'const [boundReceiver,boundCallable]=allInputs.slice(-2);':''} const observedRoot = this; return ${webExpression(action, ctx.webGuard.source, operation, true,!!invocation)}; }`,
          arguments: [...(ctx.webGuard.arguments || []),...(invocation?[{objectId:invocation.receiverId},{objectId:invocation.callableId}]:[])],
          returnByValue: true, awaitPromise: true,
        }) as {exceptionDetails?:unknown;result?:{value?:WebResult}}|null|undefined;
        if (response?.exceptionDetails) throw Error('Guarded evaluation failed');
        result = response?.result?.value;
      } else result = await client.evaluate(webExpression(action)) as WebResult|null|undefined;
    } catch (error) { throw sanitized(error, 'Web action failed'); }
    if (ctx.webGuard && result?.ok === false && result.guardRejected === true) throw Object.assign(new Error('Semantic guard rejected'), { code: 'WEB_GUARD_REJECTED', notDispatched: true });
    if (result?.ok !== true) {
      const error:actionAPI.Failure=new Error('Web target unavailable');
      if (!ctx.webGuard) {
        error.code = 'WEB_ACTION_REJECTED';
        if (['missing','ambiguous','unavailable','unsupported-type','focus-unconfirmed'].includes(result?.reason as string)) error.actionReason = result!.reason as string;
      }
      // Only internal fixed categories reach the private Gameplay report; never
      // forward a page-supplied message or arbitrary JS result as diagnostics.
      if(operation?.name==='native-passage')error.operationReason=[
        'navigation-phase-incomplete','navigation-final-state-unavailable','passage-phase-order','passage-identity',
        'passage-content','passage-phase-threw','footer-save-intent','footer-threw','addon-phase-order',
        'addon-phase-threw','addon-promise-unavailable','addon-promise-observer-unavailable','addon-phase-rejected',
        'addon-phase-timeout','observer-ownership-conflict','original-navigation-threw','unreviewed-save-intent',
        'native-lifecycle-tasks-changed','native-environment-changed','native-environment-unavailable','native-history-changed',
        'native-time-witness-unavailable','native-time-unavailable'
      ].includes(result?.reason as string)?result!.reason as string:'native-operation-failed';
      throw error;
    }
    if (operation) return { status:'completed', ...summary(action), execution:'native-operation', operation:operation.name, receipt:result.receipt??null };

  return { status:'completed', ...summary(action) };
}

async function execute(ctx:actionAPI.Context, raw:unknown):Promise<actionAPI.Completed> {
  const action=validate(raw);
  const options = ctx?.options;
  if (options?.host === 'chrome') {
    if (!action.type.startsWith('web-')) throw Object.assign(Error('Unsupported Chrome action'),{code:'PC_ACTION_UNSUPPORTED',notDispatched:true});
    return executeWeb(ctx, action);
  }
  if (!options || typeof options.serial !== 'string' || !options.serial ||
      typeof options.package !== 'string' || !/^[A-Za-z_][A-Za-z0-9_]*(?:\.[A-Za-z_][A-Za-z0-9_]*)+$/.test(options.package)) throw new Error('Target unavailable');
  const rawAdb = ctx.adb || android(options);
  const adb = async (...args:string[]) => { try { return await rawAdb(...args); } catch (error) { throw sanitized(error, 'ADB command failed'); } };
  if ((await adb('get-state')).toString().trim() !== 'device') throw new Error('Device unavailable');
  const userId = (await adb('shell', 'am', 'get-current-user')).toString().trim();
  if (!/^\d+$/.test(userId)) throw new Error('Android user unavailable');
  if (options.expectedUserId !== undefined && options.expectedUserId !== userId) throw Object.assign(new Error('Android user changed'), { code: 'TARGET_USER_CHANGED' });
  const packageInfo = (await adb('shell', 'dumpsys', 'package', options.package)).toString();
  const authorization=options.authorization??options.projectGoal?.scope;
  if(authorization)require('./game-scope.cjs').assertTarget({...options,projectIntent:action.type==='data-reset'?'data-reset':options.projectIntent??'debug'},{scope:authorization},userId,packageInfo);
  const packageBlock = packageInfo.split(`Package [${options.package}]`)[1]?.split(/\n\s*Package \[/)[0];
  if (!packageBlock ||
      !(/\bversionCode=\d+\b/.test(packageBlock) || /\bversionName=[0-9A-Za-z._()+-]{1,64}\b/.test(packageBlock)) ||
      !(new RegExp(`^\\s*User ${userId}:[^\\r\\n]*\\binstalled=true\\b`, 'm')).test(packageBlock)) throw new Error('Package unavailable');

  if(authorization&&options.store&&action.type!=='data-reset'){
    const r=require('./game-goal.cjs').open(options.store);
    try{const t={serial:options.serial,package:options.package,userId},k=createHash('sha256').update(JSON.stringify([t.serial,t.package,t.userId])).digest('hex'),record=r.resource(k);
      if(record){const current=await require('./game-resource.cjs').snapshot(rawAdb,t,authorization,record);if(record.status!=='ready'||ctx.resourceGeneration&&ctx.resourceGeneration!==current.id)throw Error('Debug context data generation changed');ctx.resourceGeneration=current.id}
    }finally{r.close()}
  }

  const foreground = async () => {
    const activity = (await adb('shell', 'dumpsys', 'activity', 'activities')).toString();
    const window = (await adb('shell', 'dumpsys', 'window', 'displays')).toString();
    const resumed = activity.match(/(?:mResumedActivity|topResumedActivity)[^\n]*/)?.[0];
    const focused = window.match(/^\s*mCurrentFocus\s*=[^\n]*/m)?.[0];
    const component = (line:string|undefined) => line?.match(/\bu(\d+)\s+([A-Za-z_][A-Za-z0-9_.]*)\//);
    const active = component(resumed), focus = component(focused);
    if (!active || !focus || active[1] !== userId || focus[1] !== userId ||
        active[2] !== options.package || focus[2] !== options.package) throw new Error('Target app is not foreground');
  };
  const launcher = async () => {
    const output = (await adb('shell', 'cmd', 'package', 'resolve-activity', '--user', userId, '--brief', '-a', 'android.intent.action.MAIN', '-c', 'android.intent.category.LAUNCHER', options.package!)).toString().trim();
    const component = output.split(/\r?\n/).at(-1)!;
    const [pkg, activity, extra] = component.split('/');
    const segment = '[A-Za-z_$][A-Za-z0-9_$]*';
    const className = new RegExp(`^(?:\\.${segment}(?:\\.${segment})*|${segment}(?:\\.${segment})+)$`);
    if (extra !== undefined || pkg !== options.package || !className.test(activity || '')) throw new Error('Launcher unavailable');
    return component;
  };
  const start = async (component:string) => {
    ctx.markSideEffect?.();
    const output = (await adb('shell', 'am', 'start', '--user', userId, '-W', '-n', component)).toString();
    if (!/^Status:\s*ok\s*$/mi.test(output)) throw new Error('Launch failed');
  };
  const launch = async () => start(await launcher());
  const keyguard = async () => {
    const output = (await adb('shell', 'dumpsys', 'window', 'policy')).toString();
    const block = output.split(/\bKeyguardServiceDelegate\s*\r?\n/)[1]?.split(/\n\s*Looper state:/)[0];
    const showing = block?.match(/^\s*showing=(true|false)\s*$/m)?.[1];
    const user = block?.match(/^\s*userId=(\d+)\s*$/m)?.[1];
    const secure = block?.match(/^\s*secure=(true|false)\s*$/m)?.[1];
    if (!showing || user !== userId) throw Error('Keyguard state unavailable');
    return { showing: showing === 'true', secure: secure === undefined ? null : secure === 'true' };
  };

  if (action.type.startsWith('web-')) {
    return executeWeb(ctx, action, foreground);
  } else if (action.type === 'wake') {
    ctx.markSideEffect?.();
    await adb('shell','input','keyevent','KEYCODE_WAKEUP');
  } else if (action.type === 'lock') {
    await foreground();
    ctx.markSideEffect?.();
    await adb('shell', 'input', 'keyevent', 'KEYCODE_SLEEP');
    // Screen-off is a lifecycle action, not a guarantee that credential locking has occurred.
    const power = (await adb('shell', 'dumpsys', 'power')).toString();
    if (!/^\s*mWakefulness=(Asleep|Dozing|DozingSuspend)\s*$/m.test(power)) throw Error('Screen-off unconfirmed');
    return { status: 'completed', type: 'lock', screenOff: true, credentialLock: 'not inferred', restoration: 'explicit unlock or manual authentication' };
  } else if (action.type === 'unlock') {
    let state = await keyguard();
    if (state.showing && state.secure !== false) throw Error('Manual device authentication required or keyguard security unknown');
    ctx.markSideEffect?.();
    await adb('shell', 'input', 'keyevent', 'KEYCODE_WAKEUP');
    state = await keyguard();
    if (state.showing) {
      if (state.secure !== false) throw Error('Manual device authentication required or keyguard security unknown');
      ctx.markSideEffect?.();
      await adb('shell', 'wm', 'dismiss-keyguard');
    }
    if ((await keyguard()).showing) throw Error('Keyguard dismissal unconfirmed');
    if (!/^\s*mWakefulness=Awake\s*$/m.test((await adb('shell', 'dumpsys', 'power')).toString())) throw Error('Wake unconfirmed');
    return { status: 'completed', type: 'unlock', awake: true, keyguardShowing: false, appForeground: 'not inferred' };
  } else if(action.type==='data-reset'){
    if(!authorization||!options.store)throw Error('Data reset requires a host-granted scope and the original shared Store');
    const r=require('./game-goal.cjs').open(options.store);
    try{const proof=await require('./game-resource.cjs').rebuild(r,rawAdb,{serial:options.serial,package:options.package,userId},authorization,{record:(value:unknown)=>{ctx.resourceEvidence??=[];ctx.resourceEvidence.push(value);ctx.recordResource?.(value);ctx.markSideEffect?.()}});
      return {status:'completed',type:action.type,resourceGeneration:proof.id,nativeEvidence:ctx.resourceEvidence};
    }finally{r.close()}
  } else if (action.type === 'launch') await launch();
  else if (action.type === 'restart') {
    const component = await launcher();
    ctx.markSideEffect?.();
    await adb('shell', 'am', 'force-stop', '--user', userId, options.package);
    await start(component);
  } else if (action.type === 'rotate') {
    await foreground();
    if (!Array.isArray(ctx.cleanup)) throw new Error('Cleanup unavailable');
    const keys = ['accelerometer_rotation', 'user_rotation'];
    const originals:(string|null)[] = [];
    for (const key of keys) {
      const raw = (await adb('shell', 'settings', '--user', userId, 'get', 'system', key)).toString().trim();
      if (raw !== 'null' && !(key === 'accelerometer_rotation' ? /^[01]$/ : /^[0-3]$/).test(raw)) throw new Error('Rotation state unavailable');
      originals.push(raw === 'null' ? null : raw);
    }
    await foreground();
    const restoreAdb = ctx.cleanupAdb || rawAdb;
    const applied = ['0', String(action.degrees / 90)];
    ctx.cleanup.push(async () => {
      const results = await Promise.allSettled(keys.map(async (key, i) => {
        const raw = (await restoreAdb('shell', 'settings', '--user', userId, 'get', 'system', key)).toString().trim();
        const current = raw === 'null' ? null : raw;
        if (current === originals[i]) return;
        if (current !== applied[i]) throw new Error('Rotation restore conflict');
        await restoreAdb('shell', 'settings', '--user', userId,
          originals[i] === null ? 'delete' : 'put', 'system', key, ...(originals[i] === null ? [] : [originals[i]]));
      }));
      if (results.some(result => result.status === 'rejected')) throw new Error('Rotation restore failed');
    });
    ctx.markSideEffect?.();
    await adb('shell', 'settings', '--user', userId, 'put', 'system', 'accelerometer_rotation', applied[0]);
    ctx.markSideEffect?.();
    await adb('shell', 'settings', '--user', userId, 'put', 'system', 'user_rotation', applied[1]);
  } else {
    await foreground();
    if (action.type === 'tap') {
      const png = await adb('exec-out', 'screencap', '-p');
      if (png.length < 24 || !png.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10]))) throw new Error('Screen bounds unavailable');
      const width = png.readUInt32BE(16), height = png.readUInt32BE(20);
      if (!width || !height || action.x >= width || action.y >= height) throw new Error('Tap outside screen');
      await foreground();
      ctx.markSideEffect?.();
      await adb('shell', 'input', 'tap', String(action.x), String(action.y));
    } else if (action.type === 'input') {
      ctx.markSideEffect?.();
      await adb('shell', 'input', 'text', action.value.replace(/ /g, '%s'));
    } else {
      ctx.markSideEffect?.();
      await adb('shell', 'input', 'keyevent', action.type === 'back' ? 'KEYCODE_BACK' : 'KEYCODE_HOME');
    }
  }
  return { status: 'completed', ...summary(action) };
}

const actionAPI={validate,summary,execute,executeWeb,reviewedOperation};
export = actionAPI;
