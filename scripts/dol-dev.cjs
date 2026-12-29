// Generated from dol-dev.cts by TypeScript 6.0.2; source-lf-sha256=c1481283854f3d59f24d980f5b1ef6f044646769d44d77cf36d95c039322f390
"use strict";
const cli_common_cjs_1 = require("./lib/cli-common.cjs");
const cli_help_cjs_1 = require("./lib/cli-help.cjs");
const cli_errors_cjs_1 = require("./lib/cli-errors.cjs");
const { version } = require('../package.json');
async function main(args = process.argv.slice(2)) {
    const command = args.shift();
    if (!command || command === '--help') {
        if (args.length === 0) {
            console.log(cli_help_cjs_1.summary);
            return;
        }
        if (args.length === 1 && args[0] === 'json') {
            console.log(JSON.stringify((0, cli_help_cjs_1.capabilities)()));
            return;
        }
        if (args.length === 1 && args[0] === 'all') {
            console.log([cli_help_cjs_1.summary, ...Object.values(cli_help_cjs_1.usage)].join('\n\n'));
            return;
        }
        throw (0, cli_common_cjs_1.invalid)();
    }
    if (command === '--version' && !args.length) {
        console.log(version);
        return;
    }
    if (!Object.hasOwn(cli_help_cjs_1.usage, command))
        throw (0, cli_common_cjs_1.invalid)();
    if (command === 'project') {
        const receipt = require('./lib/dev-receipt.cjs');
        await receipt.run(args);
        return;
    }
    const sub = ['host', 'play', 'star', 'evidence'].includes(command) && args.length && !args[0].startsWith('-')
        ? args.shift()
        : undefined;
    if (command === 'play' && sub === 'act')
        throw (0, cli_common_cjs_1.invalid)('PLAY_ACTION_NAME');
    if (command === 'host' && sub === 'stop')
        throw (0, cli_common_cjs_1.invalid)('PC_HOST_STOP');
    if (command === 'play' && sub === 'fixture' && args.length === 2 &&
        (args[0] === 'save' || args[0] === 'load') && args[1] === '--help') {
        console.log((0, cli_help_cjs_1.fixtureHelp)(args[0]) + '\n' + cli_help_cjs_1.targetHelp);
        return;
    }
    if (args.length === 1 && args[0] === '--help') {
        const body = cli_help_cjs_1.usage[command];
        const text = sub ? (0, cli_help_cjs_1.focusedHelp)(command, body, sub) : body;
        console.log(text.includes('--target TARGET') ? text + '\n' + cli_help_cjs_1.targetHelp : text);
        return;
    }
    // Load only the command family selected by the user.
    switch (command) {
        case 'host':
        case 'install':
        case 'source':
        case 'doctor':
            return require('./lib/cli-host.cjs').run(command, sub, args);
        case 'snapshot':
        case 'evidence':
            return require('./lib/cli-capture.cjs').run(command, sub, args);
        case 'diff':
            return require('./lib/cli-diff.cjs').run(args);
        case 'play':
            return require('./lib/cli-play.cjs').run(sub, args);
        case 'star':
        case 'inject':
        case 'audit':
            return require('./lib/cli-audit.cjs').run(command, sub, args);
        default:
            throw (0, cli_common_cjs_1.invalid)();
    }
}
if (require.main === module)
    main().catch((error) => {
        console.error((0, cli_errors_cjs_1.errorMessage)(error));
        process.exitCode = 1;
    });
module.exports = { main, parse: cli_common_cjs_1.parse };
