import { parse, invalid, write, targetFlags } from './cli-common.cjs';
import pages = require('./bound-page.cjs');
import state = require('./state-diff.cjs');
import pc = require('./pc-session.cjs');
import * as brief from './play-summary.cjs';
import fs = require('node:fs');
import path = require('node:path');

export async function run(sub: string | undefined, args: string[]) {
  if (sub === 'session') {
    const live = require('./play-session.cjs') as typeof import('./play-session.cjs');
    return live.run(parse(args,[...targetFlags,'--test-environment','--task','--round','--delivery']));
  }
  if (sub === 'history') {
    const tasks = require('./play-task.cjs') as typeof import('./play-task.cjs');
    return tasks.print(parse(args,['--task','--segment','--format','--current','--paths','--summary','--also',...targetFlags]));
  }
  if (sub === 'compare') {
    const replay = require('./play-compare.cjs') as typeof import('./play-compare.cjs');
    return replay.compare(parse(args, ['--before', '--after', '--out', '--format']));
  }
  if (sub === 'fixture') {
    const fixture = require('./fixture.cjs') as typeof import('./fixture.cjs');
    return fixture.run(args);
  }
  if (sub === 'observe') {
    const options = parse(args, [...targetFlags, '--out', '--gameplay', '--format', '--run', '--screenshot']);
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
    const site = require('./play-observe.cjs') as typeof import('./play-observe.cjs');
    if (options.out !== undefined && !options.out.trim()) throw invalid('OUTPUT_REQUIRED');
    if (!options.out) {
      if (options.gameplay) throw invalid('OUTPUT_REQUIRED');
      const observed = await pages.use(options, async page => site.project(await page.evaluate(site.expression(true))));
      console.log(options.format === 'text' ? brief.observe(observed) : JSON.stringify({
        saved: false, status: 'observed', domAgrees: observed.domAgrees,
        blockingSurface: observed.blockingSurface, originalStateReadable: observed.originalStateReadable,
        controls: observed.controls,
      }));
      return;
    }
    const report = await site.observe(options as Parameters<typeof site.observe>[0]);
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
    const data = await pages.use({...options, recording: true}, (c) => c.evaluate(source), { connectTimeoutMs: duration + 5000 });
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
      '--task', '--round', '--delivery',
      '--observe-ms',
      '--format',
      '--paths',
      '--ignore',
      '--show-strings',
      '--test-app',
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
    const tasks = require('./play-task.cjs') as typeof import('./play-task.cjs');
    if (options.task===undefined && (options.round!==undefined||options.delivery!==undefined) ||
        options.task!==undefined && (options.out!==undefined || options.plan || !options.testEnvironment ||
        options.probe!==undefined || options.scope!==undefined || options['observe-ms']!==undefined)) throw invalid('PLAY_TASK_OPTIONS');
    if (options.task!==undefined && !options.host && !options.serial)tasks.fromTask(options);
    if (options.host === 'chrome' && sub === 'action' && !options.plan && options.task===undefined) {
      if (options.targetId || options.webviewSocket)
        throw invalid('INVALID_TARGET');
      // Resolve the reviewed action file from the caller's project, just like
      // Journey. The host still requires absolute, bounded inputs.
      const report = await tasks.exclusive(options,()=>pc.capture({ ...options, file: path.resolve(options.file!) }, true,
        text ? partial => console.error(brief.action(partial)) : undefined));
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
    const journey = require('./journey.cjs') as typeof import('./journey.cjs'),
      loaded = journey.read(options.file, sub === 'action');
    const report = await tasks.exclusive(options,async()=>{
      if(options.task===undefined)return journey.run({ ...options, observeWebSteps:true },loaded);
      const plan=journey.validate(loaded.plan);
      if(options.host!=='chrome'&&plan.steps.some(s=>s.type!=='wait'&&s.type!=='checkpoint')){
        (require('./test-app.cjs') as typeof import('./test-app.cjs')).declaration(options);
      }
      const taskLog=await tasks.begin(options,plan.steps.length);
      try{return await journey.run({...options,observeWebSteps:true,out:taskLog.out,taskLog},loaded)}
      finally{taskLog.close()}
    });
    if (report.targetError) throw invalid(String(report.targetError));
    const step = report.steps[0];
    if (text) console.log((report.segment?'片段 '+report.segment+' · 起始步骤 '+report.firstStep+'\n':'')+brief.sequence(report));
    else if (report.segment) console.log(JSON.stringify({status:report.status,segment:report.segment,firstStep:report.firstStep,
      steps:report.steps.length,completed:report.steps.filter(s=>s.status==='completed').length,
      last:report.steps.at(-1)?.dispatch,page:report.steps.at(-1)?.page,diagnostic:report.steps.at(-1)?.diagnostic,
      automaticReplay:false,businessResult:'not-inferred'}));
    else if (sub === 'action' && step?.diff) {
      console.log(JSON.stringify({ status: report.status, diff: step.diff, stateDiff: step.stateDiff,
        businessOutcome: 'not-inferred', automaticReplay: false }));
    } else console.log(`Journey ${report.status}; inspect local manifest and checkpoints.`);
    if (!['planned', 'complete'].includes(report.status)) process.exitCode = 1;
  } else throw invalid();
}
