import type executionTypes from './execution-context.cjs';
type Options=executionTypes.Options & {out:string;timeoutMs?:number;inspectControls?:boolean};
interface ObserveReport {
  toolVersion:unknown;incidentId:string;operation:string;actions:boolean;status:string;observedAt:string;
  cleanup:executionTypes.CleanupResult[];host?:string;app?:unknown;requiresPrivateReview?:boolean;reason?:string;
  observation?:{source:unknown;passage:unknown;location:unknown;domAgrees:unknown;blockingSurface:boolean;originalStateReadable:unknown;controls?:unknown;availableActions:unknown[]};
  gameplay?:{source:string;location?:string;surface?:string;domAgrees:boolean;stateReadable:boolean;controls?:unknown;passage?:string;choices:{
    label:string;region:string;centerHit:{status:string;by?:string};inert?:boolean;
  }[];choicesTruncated?:boolean;narrativeTruncated?:boolean};
}
interface SemanticView {passage?:unknown;matches?:unknown;blocked?:unknown;location?:unknown;turns?:unknown;time?:unknown;controls?:unknown}
const fs:typeof import('node:fs') = require('node:fs');
const path:typeof import('node:path') = require('node:path');
const { createHash, randomUUID }:typeof import('node:crypto') = require('node:crypto');
const collectors = (require('./collectors.cjs') as typeof import('./collectors.cjs'));
const execution = (require('./execution-context.cjs') as typeof import('./execution-context.cjs'));
const { version } = require('../../package.json') as {version:unknown};
// Reviewed DoL reader: original SugarCube state, never a UI/Adapter inventory.
const {reader,gameplayReader}:typeof import('./browser/play-observe.cjs')=require('./browser/play-observe.cjs');

const expression = (controls = false) => controls
  ? `({ ...(${reader.toString()})(), controls: (${gameplayReader.toString()})(true, true) })`
  : `(${reader.toString()})()`;
// Explicit local gameplay view. Labels are private decision inputs, not Generic Evidence.

function project(raw:unknown) {
  const value=raw as SemanticView;
  if (!value || !['present', 'unknown'].includes(value.passage as string) || typeof value.matches !== 'boolean' ||
    typeof value.blocked !== 'boolean' ||
    !['present', 'unknown'].includes(value.location as string) ||
    value.turns !== null && !Number.isSafeInteger(value.turns) || value.time !== null && !Number.isFinite(value.time)) throw Error('Invalid semantic observation');
  return { source: 'original SugarCube state and passage DOM', passage: value.passage, location: value.location,
    domAgrees: value.matches, blockingSurface: value.blocked,
    originalStateReadable: value.turns !== null && value.time !== null,
    ...(value.controls ? {controls: value.controls} : {}), availableActions: [] };
}
function validateTarget(options:Options) {
  if(options.host==='chrome'){(require('./host-options.cjs') as typeof import('./host-options.cjs')).chrome(options);if(!options.out)throw Error('Explicit output required');return}
  if (!/^[\w.:-]{1,128}$/.test(options.serial || '') || !/^[A-Za-z][A-Za-z0-9_]*(?:\.[A-Za-z][A-Za-z0-9_]*)+$/.test(options.package || '') ||
    !options.out || options.targetId !== undefined && !/^[A-Za-z0-9._:-]{1,128}$/.test(options.targetId as string) ||
    options.webviewSocket !== undefined && !/^(?:browser_)?webview_devtools_remote_[0-9]+$/.test(options.webviewSocket as string)) throw Error('Explicit semantic target/output required');
}
function save(out:string, report:unknown) { fs.writeFileSync(path.join(out, 'semantic.json'), JSON.stringify(report, null, 2), { flag: 'wx' }); }
async function observe(options:Options, overrides:executionTypes.Overrides = {}) {
  validateTarget(options);
  fs.mkdirSync(options.out);
  const ctx = execution.create(options, overrides, { connectTimeoutMs: 5000,...(options.timeoutMs===undefined?{}:{timeoutMs:options.timeoutMs}) });
  const report:ObserveReport = { toolVersion: version, incidentId: randomUUID(), operation: 'observe',
    actions: false, status: 'failed', observedAt: new Date().toISOString(), cleanup: [] };
  try {
    if (options.expectedUserId !== undefined && (await ctx.adb('shell','am','get-current-user')).toString().trim() !== options.expectedUserId) throw Error('Android user changed');
    if(options.host==='chrome')report.host='chrome';else report.app = await collectors.app(ctx);
    const client = await ctx.ensureWebview();
    if (options.gameplay === true) {
      const scene = await client.evaluate(`(${gameplayReader.toString()})(${options.inspectControls===true})`) as ObserveReport['gameplay'] | null;
      if (!scene || !Array.isArray(scene.choices) || scene.choices.length > 64 || typeof scene.domAgrees !== 'boolean') throw Error('Invalid gameplay observation');
      report.gameplay = scene; report.requiresPrivateReview = true;
      report.observation={source:scene.source,passage:scene.passage??'unknown',location:scene.location??'unknown',domAgrees:scene.domAgrees,
        blockingSurface:scene.surface!=='passage',originalStateReadable:scene.stateReadable,availableActions:[]};
    }else report.observation = project(await client.evaluate(expression(options.inspectControls === true)));
    if (options.expectedUserId !== undefined && (await ctx.adb('shell','am','get-current-user')).toString().trim() !== options.expectedUserId) throw Error('Android user changed');
    report.status = 'observed';
  } catch { report.reason = 'observation-unavailable'; }
  finally {
    report.cleanup.push(...await ctx.finish());
    if (report.cleanup.some(item => item.status === 'failed')) report.status = 'failed';
    save(options.out, report);
  }
  return report;
}

export = { reader, gameplayReader, expression, project, observe };
