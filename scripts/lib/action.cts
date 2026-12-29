import type collectors from './collectors.cjs';
import type cdp from './cdp.cjs';
import type execution from './execution-context.cjs';
declare namespace actionAPI {
 type PointerProgress='revealing'|'revealed'|'hovered'|'pressing'|'pressed'|'releasing'|'released'|'clicked';
 type Degrees=0|90|180|270;
 type Web=({type:'web-click'|'web-activate'|'web-focus';selector:string;value?:never}|{type:'web-input';selector:string;value:string});
 type Native={type:'tap';x:number;y:number}|{type:'input';value:string}|{type:'rotate';degrees:Degrees}|{type:'back'|'home'|'launch'|'restart'|'wake'|'lock'|'unlock'};
 type Closed<T> = T extends unknown ? T & Partial<Record<Exclude<'selector'|'value'|'x'|'y'|'degrees',keyof T>,never>> : never;
 type Held={type:'web-click';ref:string;reveal?:true};
 type Action=Closed<Web|Native|Held>;
 type Kind=Action['type'];
 interface Summary {type:Kind;ref?:string;reveal?:true;selectorHash?:string;inputLength?:number;x?:number;y?:number;degrees?:Degrees}
 interface Options extends execution.Options {testBuild?:ReturnType<typeof import('./test-app.cjs').declaration>}
 interface Context {options?:Options;adb?:collectors.Adb;cleanupAdb?:(...args:string[])=>Promise<Buffer>;ensureWebview?:()=>Promise<Pick<cdp.Client,'send'|'evaluate'>|undefined>;client?:Pick<cdp.Client,'send'|'evaluate'>;assertForeground?:()=>Promise<void>;markSideEffect?:()=>void;onPointer?:(phase:PointerProgress)=>void;cleanup?:(()=>unknown)[];}
 interface Completed extends Summary {status:'completed';[key:string]:unknown}
 interface Failure extends Error {code?:string|number;killed?:true;cdpStage?:string;cdpMethod?:string;actionReason?:string}
}
interface ErrorView {code?:unknown;killed?:unknown}
interface WebResult {ok?:unknown;reason?:unknown}
const {createHash}:typeof import('node:crypto')=require('node:crypto');
const {android}:typeof import('./collectors.cjs')=require('./collectors.cjs');
const diagnostics:typeof import('./diagnostics.cjs')=require('./diagnostics.cjs');

const fields:Record<actionAPI.Kind,string[]> = {
  'web-click': ['selector'], 'web-activate': ['selector'], 'web-focus': ['selector'], 'web-input': ['selector', 'value'],
  tap: ['x', 'y'], input: ['value'], back: [], home: [], launch: [], restart: [], wake: [], lock: [], unlock: [], rotate: ['degrees'],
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

// Only this process can mint a held click. Reference and CDP object IDs
// supplied in a JSON action file are never accepted as handles.
interface Receiver {objectId:string;index:number;reveal:boolean}
const receivers = new WeakMap<object,Receiver>();
function heldClick(ref:string, objectId:string, index:number, reveal=false):actionAPI.Held {
  const action=Object.freeze({type:'web-click' as const,ref,...(reveal?{reveal:true as const}:{})});
  receivers.set(action,{objectId,index,reveal});
  return action;
}

function validate(raw:unknown):actionAPI.Action {
  if (raw && typeof raw==='object' && receivers.has(raw)) return raw as actionAPI.Held;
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
  if ('ref' in action) {result.ref=action.ref;if(action.reveal)result.reveal=true}
  if (action.selector !== undefined) result.selectorHash = createHash('sha256').update(action.selector).digest('hex');
  if (action.value !== undefined) result.inputLength = action.value.length;
  if (action.type === 'tap') { result.x = action.x; result.y = action.y; }
  if (action.type === 'rotate') result.degrees = action.degrees;
  return result;
}

function webExpression(action:actionAPI.Action) {
  const reject = (reason:string) => `{ok:false,reason:${JSON.stringify(reason)}}`;
  return `(() => {
    const nodes = document.querySelectorAll(${JSON.stringify(action.selector)});
    if (nodes.length !== 1) return {ok:false,reason:nodes.length===0?'missing':'ambiguous'};
    const node = nodes[0];
    if (!(node instanceof HTMLElement) || !node.isConnected || node.matches(':disabled') || node.closest('[inert]') ||
        !node.getClientRects().length) return ${reject('unavailable')};
    const style = getComputedStyle(node);
    if (style.display === 'none' || style.visibility !== 'visible' || style.opacity === '0') return ${reject('unavailable')};
    if (${JSON.stringify(action.type)} === 'web-input') {
      const input = node instanceof HTMLInputElement, area = node instanceof HTMLTextAreaElement;
      if (!input && !area) return ${reject('unsupported-type')};
      if (node.readOnly || (input && ['password','file','hidden','button','submit','radio','checkbox'].includes(node.type))) return ${reject('unsupported-type')};
      const setter = Object.getOwnPropertyDescriptor(input ? HTMLInputElement.prototype : HTMLTextAreaElement.prototype, 'value').set;
      setter.call(node, ${JSON.stringify(action.value || '')});
      node.dispatchEvent(new Event('input', {bubbles:true}));
      node.dispatchEvent(new Event('change', {bubbles:true}));
    } else if (${JSON.stringify(action.type)} === 'web-activate') node.click();
    else { node.focus(); if (document.activeElement !== node) return ${reject('focus-unconfirmed')}; }
    return {ok:true};
  })()`;
}

// The public pointer path never falls back to DOM activation. The held receiver
// survives the hover check, while the host continues to check the document.
async function pointerClick(client:Pick<cdp.Client,'send'>, selector:string|Receiver, mark:()=>void, foreground:()=>Promise<void>, progress?:actionAPI.Context['onPointer']) {
  const prepare = require('./browser/pointer.cjs') as typeof import('./browser/pointer.cjs');
  type Reply={exceptionDetails?:unknown;result?:{objectId?:string;value?:unknown}};
  function reject(reason: unknown): never {
    const known=['missing','ambiguous','unavailable','selector','changed','outside','covered','pointer-unconfirmed'];
    throw Object.assign(Error('Pointer action not confirmed'),{code:'WEB_ACTION_REJECTED',
      actionReason:typeof reason==='string'&&known.includes(reason)?reason:'pointer-unconfirmed'});
  }
  const prepareReceiver = async()=> (typeof selector==='string' ? await client.send('Runtime.evaluate',{
    expression:'('+prepare.toString()+')('+JSON.stringify(selector)+')',returnByValue:false
  }) : await client.send('Runtime.callFunctionOn',{
    objectId:selector.objectId, functionDeclaration:'function(i){return ('+prepare.toString()+')(this.get(i))}',
    arguments:[{value:selector.index}],returnByValue:false
  })) as Reply;
  let raw=await prepareReceiver();
  if (typeof selector!=='string' && selector.reveal && !raw.exceptionDetails && raw.result?.value==='outside') {
    const current=await client.send('Runtime.callFunctionOn',{
      objectId:selector.objectId,arguments:[{value:selector.index}],returnByValue:false,
      functionDeclaration:'function(i){const r=this.get(i);return r.valid()?r.element:null}'
    }) as Reply;
    const node=current.result?.objectId;
    if(!node || current.exceptionDetails)reject('changed');
    try {
      await foreground();
      mark();
      progress?.('revealing');
      await client.send('DOM.scrollIntoViewIfNeeded',{objectId:node});
      progress?.('revealed');
    } finally { await client.send('Runtime.releaseObject',{objectId:node}); }
    // This is still the first pointer dispatch. Never repeat a click or
    // resolve a replacement by label, URL, index or CSS selector.
    raw=await prepareReceiver();
  }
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
    progress?.('hovered');
    const ready=await call('arm()');
    if(ready!==true)reject(ready);
    armed=true;
    await foreground();
    progress?.('pressing');
    await client.send('Input.dispatchMouseEvent',{type:'mousePressed',x,y,button:'left',buttons:1,clickCount:1});
    progress?.('pressed');
    progress?.('releasing');
    await client.send('Input.dispatchMouseEvent',{type:'mouseReleased',x,y,button:'left',buttons:0,clickCount:1});
    progress?.('released');
    const observed=await call('finish()');
    armed=false;
    if(observed!==true)reject('pointer-unconfirmed');
    progress?.('clicked');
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
    if(action.type==='web-click'){
      try {await pointerClick(client,action.selector??receivers.get(action)!,()=>ctx.markSideEffect?.(),assertForeground,ctx.onPointer)}
      catch(e){
        if((e as actionAPI.Failure)?.code==='WEB_ACTION_REJECTED')throw e;
        throw sanitized(e,'Pointer input failed');
      }
      return {status:'completed',...summary(action),execution:'cdp-mouse'};
    }
    let result:WebResult|null|undefined;
    try {
      ctx.markSideEffect?.();
      result = await client.evaluate(webExpression(action)) as WebResult|null|undefined;
    } catch (error) { throw sanitized(error, 'Web action failed'); }
    if (result?.ok !== true) {
      const error:actionAPI.Failure=new Error('Web target unavailable');
        error.code = 'WEB_ACTION_REJECTED';
        if (['missing','ambiguous','unavailable','unsupported-type','focus-unconfirmed'].includes(result?.reason as string)) error.actionReason = result!.reason as string;
      throw error;
    }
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
  const packageBlock = packageInfo.split(`Package [${options.package}]`)[1]?.split(/\n\s*Package \[/)[0];
  if (!packageBlock ||
      !(/\bversionCode=\d+\b/.test(packageBlock) || /\bversionName=[0-9A-Za-z._()+-]{1,64}\b/.test(packageBlock)) ||
      !(new RegExp(`^\\s*User ${userId}:[^\\r\\n]*\\binstalled=true\\b`, 'm')).test(packageBlock)) throw new Error('Package unavailable');

  const testApp = require('./test-app.cjs') as typeof import('./test-app.cjs');
  const selected = await testApp.verify(options, adb, options.testBuild);
  if (selected.userId !== userId) throw Object.assign(Error('Android user changed'), { code: 'TEST_APP_CHANGED' });
  if (action.type.startsWith('web-') && !options.targetId) throw Object.assign(Error('Choose a target'), { code: 'INVALID_TARGET' });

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

const actionAPI={heldClick,validate,summary,execute,executeWeb};
export = actionAPI;
