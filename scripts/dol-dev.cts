import { invalid, parse } from './lib/cli-common.cjs';
import { capabilities, fixtureHelp, focusedHelp, summary, targetHelp, usage } from './lib/cli-help.cjs';
import { errorMessage } from './lib/cli-errors.cjs';
const { version } = require('../package.json');

async function main(args: string[] = process.argv.slice(2)) {
  const command = args.shift();
  if (!command || command === '--help') {
    if (args.length === 0) {
      console.log(summary);
      return;
    }
    if (args.length === 1 && args[0] === 'json') {
      console.log(JSON.stringify(capabilities()));
      return;
    }
    if (args.length === 1 && args[0] === 'all') {
      console.log([summary, ...Object.values(usage)].join('\n\n'));
      return;
    }
    throw invalid();
  }
  if (command === '--version' && !args.length) {
    console.log(version);
    return;
  }
  if (!Object.hasOwn(usage, command)) throw invalid();
  if (command === 'project') {
    const receipt = require('./lib/dev-receipt.cjs') as { run(args: string[]): Promise<void> };
    await receipt.run(args);
    return;
  }
  const sub =
    ['host', 'play', 'star', 'evidence'].includes(command) && args.length && !args[0].startsWith('-')
      ? args.shift()
      : undefined;
  if (command === 'play' && sub === 'act') throw invalid('PLAY_ACTION_NAME');
  if (command === 'host' && sub === 'stop') throw invalid('PC_HOST_STOP');
  if (command === 'play' && sub === 'fixture' && args.length === 2 &&
      (args[0] === 'save' || args[0] === 'load') && args[1] === '--help') {
    console.log(fixtureHelp(args[0]) + '\n' + targetHelp);
    return;
  }
  if (args.length === 1 && args[0] === '--help') {
    const body = usage[command as keyof typeof usage];
    const text = sub ? focusedHelp(command, body, sub) : body;
    console.log(text.includes('--target TARGET') ? text + '\n' + targetHelp : text);
    return;
  }
  // Load only the command family selected by the user.
  switch (command) {
    case 'host':
    case 'install':
    case 'source':
    case 'doctor':
      return (require('./lib/cli-host.cjs') as typeof import('./lib/cli-host.cjs')).run(command, sub, args);
    case 'snapshot':
    case 'evidence':
      return (require('./lib/cli-capture.cjs') as typeof import('./lib/cli-capture.cjs')).run(command, sub, args);
    case 'diff':
      return (require('./lib/cli-diff.cjs') as typeof import('./lib/cli-diff.cjs')).run(args);
    case 'play':
      return (require('./lib/cli-play.cjs') as typeof import('./lib/cli-play.cjs')).run(sub, args);
    case 'star':
    case 'inject':
    case 'audit':
      return (require('./lib/cli-audit.cjs') as typeof import('./lib/cli-audit.cjs')).run(command, sub, args);
    default:
      throw invalid();
  }
}

export = { main, parse };
if (require.main === module)
  main().catch((error) => {
    console.error(errorMessage(error));
    process.exitCode = 1;
  });
