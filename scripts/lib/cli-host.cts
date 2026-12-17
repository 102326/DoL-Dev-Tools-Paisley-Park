import { parse, invalid, write } from './cli-common.cjs';
import fs = require('node:fs');
import pc = require('./pc-session.cjs');
import { createHash } from 'node:crypto';
const { doctor } = require('./doctor.cjs') as typeof import('./doctor.cjs');

interface TargetView {
  type?: unknown;
  id?: unknown;
  title?: unknown;
  webSocketDebuggerUrl?: unknown;
}
export async function run(command: string, sub: string | undefined, args: string[]) {
  if (command === 'host' && sub === 'android') {
    const o = parse(args, ['--serial', '--out', '--allow-helper']);
    if (!o.serial || !o.out || o['allow-helper'] !== 'yes') throw invalid();
    const { inspect } = require('../android-inspect.cjs') as typeof import('../android-inspect.cjs');
    const { complete } = inspect(o.serial, o.out);
    console.log(JSON.stringify({ complete }));
    if (!complete) process.exitCode = 1;
  } else if (command === 'host' && sub === 'start') {
    const options = parse(args, [
      '--file',
      '--chrome',
      '--port',
      '--mode',
      '--out',
      '--resources',
      '--resume-from',
      '--allow-resource-update',
    ]);
    let finish!: () => void;
    const ended = new Promise<void>((resolve) => {
      finish = resolve;
    });
    const signal = () => finish();
    process.once('SIGINT', signal);
    process.once('SIGTERM', signal);
    let instance;
    try {
      instance = await pc.start(options);
      instance.browser.once('close', signal);
      if (instance.isClosed() || instance.browser.exitCode !== null || instance.browser.signalCode !== null)
        signal();
      console.log(
        JSON.stringify({
          url: instance.url,
          hostFile: instance.hostFile,
          processId: instance.record.target.processId,
          mode: instance.record.mode,
          profileRetained: true,
        })
      );
      await ended;
    } finally {
      process.removeListener('SIGINT', signal);
      process.removeListener('SIGTERM', signal);
      if (instance) await instance.stop();
    }
  } else if (command === 'host' && sub === 'pages') {
    const options = parse(args, ['--target']);
    if (options.host !== 'chrome') throw invalid('INVALID_TARGET');
    console.log(JSON.stringify(await pc.pages(options['host-file']), null, 2));
  } else if (command === 'host' && sub === 'bind') {
    const options = parse(args, ['--target', '--target-id', '--url', '--out']);
    if (options.host !== 'chrome') throw invalid('INVALID_TARGET');
    await pc.bind(options['host-file'], options['target-id']!, options.url as string, options.out!);
    console.log('Fresh document binding saved; old effects unchanged.');
  } else if (command === 'host' && sub === 'inspect') {
    const options = parse(args, ['--endpoint', '--out']);
    if (!options.endpoint || !options.out || fs.existsSync(options.out))
      throw new Error('Provide endpoint and new output');
    const list = await (require('./cdp.cjs') as typeof import('./cdp.cjs')).targets(options.endpoint);
    write(options.out, 'caller-specified CDP target inventory; app association unverified', {
      targets: list
        .filter((t) => (t as TargetView | null)?.type === 'page')
        .map((raw) => {
          const t = raw as TargetView;
          return {
            id: typeof t.id === 'string' && /^[A-Za-z0-9._:-]{1,128}$/.test(t.id) ? t.id : null,
            standardDoLTitle: t.title === 'Degrees of Lewdity',
            titleHash: typeof t.title === 'string' ? createHash('sha256').update(t.title).digest('hex') : null,
            debuggerAvailable: typeof t.webSocketDebuggerUrl === 'string',
            titleAndUrl: 'omitted',
          };
        }),
    });
    console.log('Target inventory saved; select an explicit ID when the default game title is ambiguous.');
  } else if (command === 'doctor') {
    const options = parse(args, ['--out', '--target', '--endpoint', '--serial', '--package']);
    if (!options.out) throw new Error('Provide a new --out file');
    if (fs.existsSync(options.out)) throw Object.assign(Error('Output exists'), { code: 'OUTPUT_EXISTS' });
    if (options.host) throw invalid('INVALID_TARGET');
    const report = await doctor(options as Parameters<typeof doctor>[0]);
    write(options.out, 'environment checks', report);
    console.log(`Doctor ${report.status}; no environment repairs performed.`);
    const missing = report.checks.filter((c) => c.required && c.status !== 'available');
    if (missing.length)
      console.log('Required checks unavailable: ' + missing.map((c) => `${c.name} (${c.reason})`).join(', '));
    else if (report.status === 'partial')
      console.log(options.serial ? 'Selected device is not ready.' : 'ADB reported no ready device.');
    if (
      report.status === 'partial' &&
      !options.serial &&
      !options.endpoint &&
      missing.every((c) => c.name === 'adb' || c.name === 'devices')
    )
      console.log('PC Chrome works without ADB or an Android device. See host start --help.');
    if (report.status !== 'complete') process.exitCode = 1;
  } else if (command === 'source') {
    const options = parse(args, ['--root', '--file', '--out', '--revision']);
    const { result, cleanup } = await (
      require('./source-find-cli.cjs') as typeof import('./source-find-cli.cjs')
    ).run(options);
    console.log(
      `Source lookup ${result.outcome}; ${result.candidates.length} candidates. Output stays local and may contain private source.`
    );
    if (cleanup !== 'completed') console.log('Temporary cleanup unconfirmed; preserve unknown leftovers.');
    if (!result.complete) process.exitCode = 2;
  } else if (command === 'install') {
    const options = parse(args, ['--out']);
    const result = (require('./install-skill.cjs') as typeof import('./install-skill.cjs')).install(options.out);
    console.log(
      'Skill files installed at ' +
        result.skillDir +
        '. Host discovery is not verified; follow docs/SKILL_INSTALL.md and verify the resolved Tools location before use.'
    );
    if (result.stagingCleanup === 'retained-unknown')
      console.log(
        'Temporary staging cleanup could not be confirmed; unknown leftovers were preserved. See docs/SKILL_INSTALL.md.'
      );
  } else throw invalid();
}
