// Generated from adb-evaluate.cts by TypeScript 6.0.2; source-lf-sha256=0b70d28bca5a1f051644f6aa04a6f633745dd17f64a7eba5132b84bc4031c502
"use strict";
const fs = require('node:fs');
const { connect } = require('./lib/cdp.cjs');
async function evaluate(endpoint, source, timeoutMs = 60000, targetId = null) {
    const client = await connect(endpoint, timeoutMs, undefined, targetId);
    try {
        return await client.evaluate(source);
    }
    finally {
        client.close();
    }
}
async function main() {
    const [source, destination, ...flags] = process.argv.slice(2);
    if (!source || source === '--help') {
        console.log('Usage: node scripts/adb-evaluate.cjs reviewed.js NEW_JSON --target TARGET [--target-id ID --test-app FILE] (executes supplied JavaScript on an isolated test copy)');
        if (!source)
            process.exitCode = 1;
        return;
    }
    if (!destination || fs.existsSync(destination))
        throw Object.assign(Error('Select new output'), { code: 'OUTPUT_EXISTS' });
    const { parse, targetFlags } = require('./lib/cli-common.cjs');
    const pages = require('./lib/bound-page.cjs');
    const options = parse(flags, targetFlags);
    const expression = fs.readFileSync(source, 'utf8');
    const value = await pages.use({ ...options, 'test-environment': 'yes' }, page => page.evaluate(expression));
    const output = JSON.stringify(value ?? null, null, 2);
    if (destination)
        fs.writeFileSync(destination, output, { flag: 'wx' });
    console.log('Local probe saved.');
}
const api = { evaluate };
if (require.main === module)
    main().catch(error => { console.error(require('./lib/cli-errors.cjs').errorMessage(error)); process.exitCode = 1; });
module.exports = api;
