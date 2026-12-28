import { parse, invalid, write, sessions, targetFlags } from './cli-common.cjs';
import pages = require('./bound-page.cjs');
import state = require('./state-diff.cjs');
import pc = require('./pc-session.cjs');
import * as brief from './play-summary.cjs';
import fs = require('node:fs');
import path = require('node:path');

interface StatusView {
  status: string;
}
function sessionSummary(s: ReturnType<typeof import('./game-goal.cjs').view>) {
  const lines = ['本地会话记录，未重新观察游戏。'];
  if (!('pendingEffects' in s))
    return [
      ...lines,
      '旧版只读记录，不自动迁移。',
      s.pending ? '存在未决操作，请保留原始证据，不重放。' : '不能据此判断当前游戏状态。',
    ].join('\n');
  lines.push(`本次任务：${s.status} · 动作预留 ${s.actions} 次 · 观察 ${s.observations} 次。`);
  if (s.status === 'completed')
    lines.push(
      s.actions === 0
        ? '零动作完成，状态已满足，不能证明本次执行过操作。'
        : '目标已满足。核对具体操作请看原尝试的结果证明。'
    );
  const pending = s.pendingEffects;
  if (pending.count) {
    const mine = pending.items.filter((e) => e.owner === 'current-session').length;
    const other = pending.items.filter((e) => e.owner === 'other-session').length;
    lines.push(
      `同一目标未决 ${pending.count} 项${pending.truncated ? '（仅列出前 32 项）' : ''}。已列出本会话 ${mine} 项、其他会话 ${other} 项、归属未知 ${pending.items.length - mine - other} 项。`
    );
    lines.push('用 JSON 核对所属会话和原始回执。未确认结果前不要重放。');
  } else if (s.status === 'active') {
    lines.push(
      s.phase === 'ready'
        ? '已有提案，核对当前目标与授权后再决定是否派发。'
        : s.phase === 'waitingDecision'
          ? '等候决策。原宿主查看当前请求，新宿主先接管再取新请求。'
          : '核对目标后获取新观察。'
    );
  } else if (s.status === 'paused' && s.reason === 'star-jump-unknown-inspect') {
    lines.push(
      '旧回场结果未知，不要重放。保留原任务和回场目录，先核对原现场与回执，租约到期后用 play resume 重新观察。'
    );
  } else if (s.status === 'paused' && s.reason === 'star-restored-observe-again') {
    lines.push('回场已核对，旧决策已失效。确认现场后用 play resume 重新观察。');
  } else if (s.status === 'paused' && s.reason === 'star-not-dispatched-observe-again') {
    lines.push('本次回场未派发，已预留动作预算。核对目标后用 play resume 重新观察。');
  } else if (s.status !== 'completed') lines.push('查看 JSON 中的原因与检查点，保留已有结果。');
  if (s.historicalPendingEffects.length)
    lines.push(`另有旧资源代次未决 ${s.historicalPendingEffects.length} 项，保留原记录。`);
  return lines.join('\n');
}
export async function run(sub: string | undefined, args: string[]) {
  if (sub === 'compare') {
    const replay = require('./play-compare.cjs') as typeof import('./play-compare.cjs');
    return replay.compare(parse(args, ['--before', '--after', '--out', '--format']));
  }
  if (sub === 'fixture') {
    const fixture = require('./fixture.cjs') as typeof import('./fixture.cjs');
    return fixture.run(args);
  }
  if (sub && sessions.includes(sub)) {
    const options = parse(args, ['--goal', '--file', '--test-environment', '--format']);
    options.operation = sub;
    if (
      options.format !== undefined &&
      (options.operation !== 'status' || !['text', 'json'].includes(options.format as string))
    )
      throw Object.assign(Error('Invalid Session format'), { code: 'INVALID_CLI_ARGUMENTS' });
    if (
      !options.goal ||
      (options['test-environment'] !== undefined && options['test-environment'] !== 'yes') ||
      ['propose', 'checkpoint'].includes(sub) !== !!options.file
    )
      throw invalid();
    options.testEnvironment = options['test-environment'] === 'yes';
    let result;
    try {
      result = await (require('./game-goal.cjs') as typeof import('./game-goal.cjs')).session(
        options.goal!,
        options.operation!,
        options as Parameters<typeof import('./game-goal.cjs').session>[2]
      );
    } catch (error) {
      if (error && typeof error === 'object')
        (error as { cliOperation?: unknown }).cliOperation = options.operation;
      throw error;
    }
    console.log(options.format === 'text' ? sessionSummary(result) : JSON.stringify(result, null, 2));
    if (['paused', 'exhausted', 'failed'].includes((result as StatusView).status)) process.exitCode = 1;
  } else if (sub === 'start' || sub === 'step') {
    const goal = require('./game-goal.cjs') as typeof import('./game-goal.cjs');
    let result;
    const options = parse(
      args,
      sub === 'start'
        ? ['--file', '--target', '--out', '--test-environment', '--target-id', '--webview-socket', '--store']
        : ['--goal', '--file', '--intent', '--test-environment', '--resume']
    );
    if (
      (options.host !== undefined && options.host !== 'chrome') ||
      (options.host === undefined && options['host-file'] !== undefined)
    )
      throw Object.assign(Error('Invalid host'), { code: 'PC_INPUT_INVALID' });
    if (options['test-environment'] !== 'yes') throw Error('Explicit test environment required');
    options.testEnvironment = true;
    if (sub === 'start') {
      if (!options.file || fs.statSync(options.file).size > 65536) throw Error('Provide bounded Goal request');
      options.targetId = options['target-id'];
      options.webviewSocket = options['webview-socket'];
      result = await goal.start(options, JSON.parse(fs.readFileSync(options.file, 'utf8')));
    } else {
      if (!options.goal) throw Error('Provide Goal directory');
      if (options.resume !== undefined && options.resume !== 'yes') throw Error('Invalid resume option');
      options.resume = options.resume === 'yes';
      result = await goal.advance(options.goal, options as Parameters<typeof goal.advance>[1]);
    }
    console.log(JSON.stringify(result, null, 2));
    if (['paused', 'exhausted', 'failed'].includes((result as StatusView).status)) process.exitCode = 1;
  } else if (sub === 'observe') {
    const options = parse(args, [...targetFlags, '--out', '--gameplay', '--shop', '--format', '--run', '--screenshot']);
    if (options.run !== undefined) {
      const fixture = require('./fixture.cjs') as typeof import('./fixture.cjs');
      return fixture.observe(options);
    }
    if (options.screenshot !== undefined) throw invalid();
    if (
      (options.host !== undefined && options.host !== 'chrome') ||
      (options.host === undefined && options['host-file'] !== undefined)
    )
      throw Object.assign(Error('Invalid host'), { code: 'PC_INPUT_INVALID' });
    options.targetId = options['target-id'];
    options.webviewSocket = options['webview-socket'];
    if (options.gameplay !== undefined && options.gameplay !== 'yes') throw Error('Invalid gameplay view');
    options.gameplay = options.gameplay === 'yes';
    options.inspectControls = true;
    if (options.format !== undefined && !['json', 'text'].includes(options.format as string)) throw invalid();
    if (options.format === 'text' && options.shop !== undefined && !options.gameplay) throw invalid();
    if (options.shop !== undefined && options.shop !== 'yes') throw Error('Invalid shop view');
    options.shop = options.shop === 'yes';
    const site = require('./game-dol-provider.cjs') as typeof import('./game-dol-provider.cjs');
    if (options.out !== undefined && !options.out.trim()) throw invalid('OUTPUT_REQUIRED');
    if (!options.out) {
      if (options.gameplay || options.shop) throw invalid('OUTPUT_REQUIRED');
      // Share the bound reader, without asking the persistent task provider
      // to create a directory or to collect private labels and story text.
      const observed = await pages.use(options, async page => site.project(await page.evaluate(site.expression(true))));
      console.log(options.format === 'text' ? brief.observe(observed) : JSON.stringify({
        saved: false, status: 'observed', domAgrees: observed.domAgrees,
        blockingSurface: observed.blockingSurface, originalStateReadable: observed.originalStateReadable,
        controls: observed.controls,
      }));
      return;
    }
    const report = (await site.observe(
      options as Parameters<typeof site.observe>[0],
      options.shop
        ? {
            probeCapabilities: (client: import('./execution-context.cjs').BoundClient) =>
              (require('./game-clothing-provider.cjs') as typeof import('./game-clothing-provider.cjs')).observe(
                client,
                { kind: 'purchase-one' }
              ),
          }
        : {}
    )) as { status: string; shop?: unknown; capabilities?: { shop?: unknown };
      observation?: {domAgrees?:unknown; blockingSurface?:unknown; originalStateReadable?:unknown; controls?:unknown};
      gameplay?: {controls?:unknown; passage?:string; choices?:{
        label:string;region:string;centerHit:{status:string;by?:string};inert?:boolean;
      }[];choicesTruncated?:boolean;narrativeTruncated?:boolean} };
    // Preserve the explicit domain CLI view while the shared collector uses a
    // generic provider hook instead of importing shop semantics itself.
    if (options.shop) {
      report.shop = report.capabilities?.shop;
      fs.writeFileSync(path.join(options.out!, 'semantic.json'), JSON.stringify(report, null, 2));
    }
    const flag = (value: unknown) => typeof value === 'boolean' ? value : null;
    if (options.format === 'text' && !options.gameplay) {
      if (report.status === 'observed' && report.observation) console.log(brief.observe(report.observation));
      else { console.log('观察未完成，请核对 semantic.json。'); process.exitCode = 1; }
      return;
    }
    if (options.format === 'text' && report.status === 'observed' && report.gameplay) {
      const clean = (s: string) => s.replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, ' ').trim();
      const scene = report.gameplay;
      console.log(`位置  ${clean(scene.passage || '未知')}  ·  中心命中仅供观察`);
      for (const c of scene.choices ?? []) {
        console.log([clean(c.label), c.region, c.centerHit.status, c.centerHit.by, c.inert && 'inert']
          .filter(Boolean).join('  '));
      }
      if (scene.choicesTruncated) console.log('仅列出部分控件。');
      return;
    }
    console.log(JSON.stringify({
      saved: true, status: report.status, domAgrees: flag(report.observation?.domAgrees),
      blockingSurface: flag(report.observation?.blockingSurface),
      originalStateReadable: flag(report.observation?.originalStateReadable),
      controls: report.gameplay?.controls ?? report.observation?.controls,
      ...(report.gameplay ? { choices: report.gameplay.choices?.length,
        choicesTruncated: flag(report.gameplay.choicesTruncated),
        narrativeTruncated: flag(report.gameplay.narrativeTruncated) } : {}),
      evidence: 'semantic.json',
    }));
    if (report.status !== 'observed') process.exitCode = 1;
  } else if (sub === 'matrix') {
    const options = parse(args, ['--file', '--out', '--plan', '--test-environment']);
    if (!options.file || (options['test-environment'] !== undefined && options['test-environment'] !== 'yes'))
      throw Error('Invalid matrix options');
    options.testEnvironment = options['test-environment'] === 'yes';
    const matrix = require('./matrix.cjs') as typeof import('./matrix.cjs');
    const result = await matrix.run(options as Parameters<typeof matrix.run>[0], matrix.read(options.file));
    console.log(`Selected matrix ${result.status}; labels do not prove configuration or device equivalence.`);
    if (!['complete', 'planned'].includes(result.status)) process.exitCode = 1;
  } else if (sub === 'record') {
    const options = parse(args, [...targetFlags, '--scope', '--milliseconds', '--out']);
    if (!options.out || fs.existsSync(options.out)) throw Error('Provide endpoint and new recorder output');
    const recorder = require('./recorder.cjs') as typeof import('./recorder.cjs'),
      duration = Number(options.milliseconds ?? 1000);
    const source = recorder.expression(options.scope as string, duration);
    const data = await pages.use(options, (c) => c.evaluate(source), { connectTimeoutMs: duration + 5000 });
    write(options.out, 'bounded WebView manual recorder; native actions and input content omitted', {
      recording: data,
      candidate: recorder.candidate(data, options.scope as string),
    });
    console.log('Review-required candidates saved; input placeholders cannot be executed as Journey steps.');
    if ((data as { cleanupConflicts: number }).cleanupConflicts > 0) process.exitCode = 1;
  } else if (sub === 'action' || sub === 'journey') {
    const options = parse(args, [
      '--file',
      '--target',
      '--probe',
      '--scope',
      '--out',
      '--plan',
      '--state-diff',
      '--observe-ms',
      '--format',
      '--paths',
      '--ignore',
      '--show-strings',
      '--authorization-file',
      '--store',
      '--test-environment',
      '--target-id',
      '--webview-socket',
    ]);
    if (
      (options.host !== undefined && options.host !== 'chrome') ||
      (options.host === undefined && options['host-file'] !== undefined)
    )
      throw Error('Invalid host options');
    if (!options.file || (options['test-environment'] !== undefined && options['test-environment'] !== 'yes'))
      throw Error('Invalid execution options');
    options.testEnvironment = options['test-environment'] === 'yes';
    options.targetId = options['target-id'];
    options.webviewSocket = options['webview-socket'];
    if (options['state-diff'] === 'yes') options.stateSelection = state.selection(options);
    else if (['state-diff', 'paths', 'ignore', 'show-strings'].some((key) => options[key] !== undefined))
      throw invalid();
    if (options.format !== undefined && options.format !== 'text') throw invalid();
    const text = options.format === 'text';
    if (options['observe-ms'] !== undefined && (options.host !== 'chrome' || sub !== 'action' || options.plan)) throw invalid();
    if (options.host === 'chrome' && sub === 'action' && !options.plan) {
      if (options['authorization-file'] || options.store || options.targetId || options.webviewSocket)
        throw invalid('INVALID_TARGET');
      // Resolve the reviewed action file from the caller's project, just like
      // Journey. The host still requires absolute, bounded inputs.
      const report = await pc.capture({ ...options, file: path.resolve(options.file) }, true,
        text ? partial => console.error(brief.action(partial)) : undefined);
      console.log(
        text ? brief.action(report) : JSON.stringify({
          status: report.status,
          input: report.input,
          businessOutcome: report.businessOutcome,
          automaticReplay: false,
          observation: report.observation,
          diff: report.diff,
          stateDiff: report.stateDiff,
        })
      );
      if ((report.stateDiff && !report.stateDiff.complete) ||
          (report.observation && report.observation.status !== 'observed')) process.exitCode = 2;
      return;
    }
    if (options.probe !== undefined || options.scope !== undefined) throw invalid();
    if (options['authorization-file']) {
      if (fs.statSync(options['authorization-file']).size > 8192) throw Error('Oversized authorization scope');
      options.authorization = JSON.parse(fs.readFileSync(options['authorization-file'], 'utf8'));
      if (!(require('./game-scope.cjs') as typeof import('./game-scope.cjs')).validate(options.authorization))
        throw Error('Invalid host-granted authorization scope');
    }
    const journey = require('./journey.cjs') as typeof import('./journey.cjs'),
      loaded = journey.read(options.file, sub === 'action');
    const report = await journey.run({ ...options, observeWebSteps: true }, loaded);
    const step = report.steps[0];
    if (text) console.log(brief.sequence(report));
    else if (sub === 'action' && step?.diff) {
      console.log(JSON.stringify({ status: report.status, diff: step.diff, stateDiff: step.stateDiff,
        businessOutcome: 'not-inferred', automaticReplay: false }));
    } else console.log(`Journey ${report.status}; inspect local manifest and checkpoints.`);
    if (!['planned', 'complete'].includes(report.status)) process.exitCode = 1;
  } else throw invalid();
}
