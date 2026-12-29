const fs:typeof import('node:fs')=require('node:fs');
const {connect}:typeof import('./lib/cdp.cjs')=require('./lib/cdp.cjs');

async function evaluate(endpoint:string, source:string, timeoutMs = 60000, targetId:unknown = null):Promise<unknown> {
  const client = await connect(endpoint, timeoutMs, undefined, targetId);
  try {
    return await client.evaluate(source);
  } finally { client.close(); }
}

async function main() {
  const [source, destination, ...flags] = process.argv.slice(2);
  if (!source || source === '--help') {
    console.log('Usage: node scripts/adb-evaluate.cjs reviewed.js NEW_JSON --target TARGET [--target-id ID --test-app FILE] (executes supplied JavaScript on an isolated test copy)');
    if (!source) process.exitCode = 1;
    return;
  }
  if (!destination || fs.existsSync(destination)) throw Object.assign(Error('Select new output'),{code:'OUTPUT_EXISTS'});
  const {parse,targetFlags} = require('./lib/cli-common.cjs') as typeof import('./lib/cli-common.cjs');
  const pages = require('./lib/bound-page.cjs') as typeof import('./lib/bound-page.cjs');
  const options = parse(flags,targetFlags);
  const expression = fs.readFileSync(source,'utf8');
  const value = await pages.use({...options,'test-environment':'yes'},page=>page.evaluate(expression));
  const output = JSON.stringify(value ?? null, null, 2);
  if (destination) fs.writeFileSync(destination, output, { flag: 'wx' });
  console.log('Local probe saved.');
}

const api={evaluate};
export = api;
if (require.main === module) main().catch(error => { console.error(require('./lib/cli-errors.cjs').errorMessage(error)); process.exitCode = 1; });
