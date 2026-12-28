// Generated from cli-common.cts by TypeScript 6.0.2; source-lf-sha256=02e50bd09fcfae9d12bf99440d30f91df951e005d4479c7c992f64d8b80b4d34
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.targetFlags = exports.maxActionObserveMs = exports.fixtureIntents = exports.sessions = exports.invalid = void 0;
exports.selectList = selectList;
exports.parse = parse;
exports.write = write;
const fs = require("node:fs");
const path = require("node:path");
const node_crypto_1 = require("node:crypto");
const { redact } = require('./privacy.cjs');
const invalid = (code = 'INVALID_CLI_ARGUMENTS') => Object.assign(Error('Invalid command input'), { code });
exports.invalid = invalid;
exports.sessions = ['request', 'propose', 'dispatch', 'resume', 'reconcile', 'checkpoint', 'cancel', 'status'];
exports.fixtureIntents = { save: 'save', load: 'load-save' };
exports.maxActionObserveMs = 5000;
exports.targetFlags = ['--target', '--target-id', '--webview-socket'];
function selectTarget(options) {
    if (options.target === undefined)
        return;
    if (['host', 'host-file', 'serial', 'package', 'endpoint'].some((k) => options[k] !== undefined))
        throw (0, exports.invalid)('INVALID_TARGET');
    const value = options.target;
    const android = /^android:([\w.:-]{1,128})\/([A-Za-z][A-Za-z0-9_]*(?:\.[A-Za-z][A-Za-z0-9_]*)+)$/.exec(value);
    if (android) {
        options.serial = android[1];
        options.package = android[2];
    }
    else if (value.startsWith('chrome:') && value.slice(7).trim() && !options['webview-socket']) {
        options.host = 'chrome';
        options['host-file'] = path.resolve(value.slice(7));
    }
    else
        throw (0, exports.invalid)('INVALID_TARGET');
    delete options.target;
}
function selectList(input, allowed) {
    if (typeof input !== 'string')
        throw (0, exports.invalid)('INVALID_SELECTION');
    const list = input.split(',');
    if (new Set(list).size !== list.length || list.some((k) => !allowed.includes(k)))
        throw (0, exports.invalid)('INVALID_SELECTION');
    return list;
}
function parse(args, allowed) {
    const options = Object.create(null);
    while (args.length) {
        const flag = args.shift();
        if (flag === '--seconds' && !allowed.includes(flag))
            throw Object.assign(Error('Option not applicable'), { code: 'CLI_OPTION_NOT_APPLICABLE' });
        if (['--deep', '--full', '--plan'].includes(flag) &&
            allowed.includes(flag) &&
            !Object.hasOwn(options, flag.slice(2))) {
            options[flag.slice(2)] = true;
            continue;
        }
        if (!allowed.includes(flag) || Object.hasOwn(options, flag.slice(2)) || !args.length)
            throw Object.assign(new Error('Unknown, duplicate or incomplete option'), { code: 'INVALID_CLI_ARGUMENTS' });
        if (args[0].startsWith('--'))
            throw (0, exports.invalid)();
        options[flag.slice(2)] = args.shift();
    }
    selectTarget(options);
    return options;
}
function write(out, source, data) {
    if (!out)
        throw new Error('Provide --out');
    fs.writeFileSync(out, JSON.stringify({
        schemaVersion: 1,
        incidentId: (0, node_crypto_1.randomUUID)(),
        capturedAt: new Date().toISOString(),
        source,
        data: redact(data),
    }, null, 2), { flag: 'wx' });
}
