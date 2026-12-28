import type state from './state-diff.cjs';
import fs = require('node:fs');
import path = require('node:path');
import { randomUUID } from 'node:crypto';
const { redact } = require('./privacy.cjs') as typeof import('./privacy.cjs');

export interface Options {
  [key: string]: unknown;
  model?: string;
  passage?: string;
  rules?: string;
  property?: string;
  widget?: string;
  paths?: string;
  ignore?: string;
  'show-strings'?: string;
  stateSelection?: state.Selection;
  'target-id'?: string;
  'webview-socket'?: string;
  'integration-file'?: string;
  'authorization-file'?: string;
  'host-file'?: string;
  out?: string;
  file?: string;
  probe?: string;
  'test-environment'?: string;
  scope?: string;
  endpoint?: string;
  from?: string;
  before?: string;
  after?: string;
  goal?: string;
  operation?: string;
  host?: string;
  integration?: string;
  serial?: string;
  package?: string;
  input?: string;
  label?: string;
  snapshots?: string;
  mode?: string;
  region?: string;
  tolerance?: string;
  milliseconds?: string;
  seconds?: string;
  resume?: string | boolean;
  deep?: boolean;
  full?: boolean;
  plan?: boolean;
  sensitive?: string | boolean;
  inspectors?: string | string[];
  targetId?: string;
  webviewSocket?: string;
  testEnvironment?: boolean;
  exclusiveMetrics?: boolean;
  webPerformance?: boolean;
  windowMs?: number;
  profile?: string;
  samples?: number;
  intervalMs?: number;
  seriesWebview?: boolean;
  allowHelper?: boolean;
  timelineMs?: number;
  observerInstrumentation?: boolean;
  deepSeconds?: number;
  bugreport?: boolean;
  logcatSeconds?: number;
  recordSeconds?: number;
  authorization?: unknown;
}
export const invalid = (code = 'INVALID_CLI_ARGUMENTS') => Object.assign(Error('Invalid command input'), { code });
export const sessions = ['request', 'propose', 'dispatch', 'resume', 'reconcile', 'checkpoint', 'cancel', 'status'];
export const fixtureIntents = { save: 'save', load: 'load-save' } as const;
export const maxActionObserveMs = 5000;
export const targetFlags = ['--target', '--target-id', '--webview-socket'];
function selectTarget(options: Options) {
  if (options.target === undefined) return;
  if (['host', 'host-file', 'serial', 'package', 'endpoint'].some((k) => options[k] !== undefined))
    throw invalid('INVALID_TARGET');
  const value = options.target as string;
  const android = /^android:([\w.:-]{1,128})\/([A-Za-z][A-Za-z0-9_]*(?:\.[A-Za-z][A-Za-z0-9_]*)+)$/.exec(value);
  if (android) {
    options.serial = android[1];
    options.package = android[2];
  } else if (value.startsWith('chrome:') && value.slice(7).trim() && !options['webview-socket']) {
    options.host = 'chrome';
    options['host-file'] = path.resolve(value.slice(7));
  } else throw invalid('INVALID_TARGET');
  delete options.target;
}
export function selectList(input: unknown, allowed: string[]) {
  if (typeof input !== 'string') throw invalid('INVALID_SELECTION');
  const list = input.split(',');
  if (new Set(list).size !== list.length || list.some((k) => !allowed.includes(k)))
    throw invalid('INVALID_SELECTION');
  return list;
}
export function parse(args: string[], allowed: string[]) {
  const options: Options = Object.create(null);
  while (args.length) {
    const flag = args.shift()!;
    if (flag === '--seconds' && !allowed.includes(flag))
      throw Object.assign(Error('Option not applicable'), { code: 'CLI_OPTION_NOT_APPLICABLE' });
    if (
      ['--deep', '--full', '--plan'].includes(flag) &&
      allowed.includes(flag) &&
      !Object.hasOwn(options, flag.slice(2))
    ) {
      options[flag.slice(2)] = true;
      continue;
    }
    if (!allowed.includes(flag) || Object.hasOwn(options, flag.slice(2)) || !args.length)
      throw Object.assign(new Error('Unknown, duplicate or incomplete option'), { code: 'INVALID_CLI_ARGUMENTS' });
    if (args[0].startsWith('--')) throw invalid();
    options[flag.slice(2)] = args.shift();
  }
  selectTarget(options);
  return options;
}
export function write(out: string, source: string, data: unknown) {
  if (!out) throw new Error('Provide --out');
  fs.writeFileSync(
    out,
    JSON.stringify(
      {
        schemaVersion: 1,
        incidentId: randomUUID(),
        capturedAt: new Date().toISOString(),
        source,
        data: redact(data),
      },
      null,
      2
    ),
    { flag: 'wx' }
  );
}
