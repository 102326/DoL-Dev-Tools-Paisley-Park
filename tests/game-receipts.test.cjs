const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const receipts = require('../scripts/lib/game-receipts.cjs');
const attemptId = '123e4567-e89b-42d3-a456-426614174000';
function fixture() {
  const globals = { window: {} }, context = vm.createContext(globals);
  return { globals, client: { evaluate: async expression => vm.runInContext(expression, context) } };
}
test('context instrumentation is bounded and recovery never recreates missing or started receipts', async () => {
  const f = fixture();
  const nonce = await receipts.context(f.client);
  assert.equal(await receipts.context(f.client), nonce);
  const binding = { provider: 'soft-and-wet-native-head', contract: 'head-wear-v1', contextNonce: nonce, requestDigest: 'a'.repeat(64) };
  const effects = [{ id: attemptId, status: 'dispatching', executionBinding: binding }];
  assert.deepEqual(Array.from(await receipts.recover(f.client, effects)), []);
  f.globals.window[receipts.namespace].records[attemptId] = { ...binding, attemptId, status: 'started' };
  assert.deepEqual(Array.from(await receipts.recover(f.client, effects)), []);
  const restarted = fixture();
  assert.deepEqual(Array.from(await receipts.recover(restarted.client, effects)), []);
  assert.equal(Object.hasOwn(restarted.globals.window, receipts.namespace), false);
});
test('retired passage recovery leaves the original started record untouched', async () => {
  const f = fixture(), contextNonce = await receipts.context(f.client);
  const binding = { provider: 'native-dol', contract: 'native-passage-8128aafb01db', contextNonce, requestDigest: 'a'.repeat(64) };
  const effects = [{ id: attemptId, status: 'acknowledged', executionBinding: binding }];
  const records = f.globals.window[receipts.namespace].records;
  records[attemptId] = { ...binding, attemptId, status: 'started' };
  const before = JSON.stringify({effects, records});
  assert.equal((await receipts.recover(f.client, effects)).length, 0);
  assert.equal(JSON.stringify({effects, records}), before);
});

test('a matching durable terminal receipt survives a new host; identity, cost and status changes cannot settle it', async () => {
  const f = fixture(), nonce = await receipts.context(f.client);
  const binding = { provider: 'soft-and-wet-native-head', contract: 'head-wear-v1', contextNonce: nonce, requestDigest: 'a'.repeat(64) };
  const effects = [{ id: attemptId, status: 'acknowledged', executionBinding: binding }];
  const receipt = { ...binding, attemptId, status: 'terminal', outcome: 'occurred', remoteClosed: true, spent: 0 };
  const records = f.globals.window[receipts.namespace].records;
  records[attemptId] = receipt;
  assert.equal((await receipts.recover({ evaluate: f.client.evaluate }, effects))[0].attemptId, attemptId);
  for (const change of [{ requestDigest: 'b'.repeat(64) }, { contextNonce: attemptId }, { provider: 'other' }, { contract: 'other' }, { attemptId: 'other' }, { spent: -1 }, { remoteClosed: false }, { status: 'started' }]) {
    records[attemptId] = { ...receipt, ...change };
    assert.equal((await receipts.recover(f.client, effects)).length, 0);
  }
});

test('retirement selects only matching settled terminals; lost response can safely repeat deletion',async()=>{
 const f=fixture(),nonce=await receipts.context(f.client),binding={provider:'native-dol',contract:'reviewed-v1',contextNonce:nonce,requestDigest:'a'.repeat(64)},records=f.globals.window[receipts.namespace].records;
 const e={id:attemptId,status:'settled',executionBinding:binding,result:{outcome:'occurred',remoteClosed:true,spent:0,evidence:{kind:'fixture'}}};
 const terminal={...binding,attemptId,status:'terminal',outcome:'occurred',remoteClosed:true,spent:0,evidence:{kind:'fixture'}};
 for(const change of [{status:'started'},{requestDigest:'b'.repeat(64)},{evidence:{kind:'other'}}]){records[attemptId]={...terminal,...change};const result=await receipts.cleanup(f.client,[e]);assert.equal(result.retired.length,0);assert.equal(Object.hasOwn(records,attemptId),true)}
 await assert.rejects(receipts.cleanup(f.client,[{...e,status:'dispatching'}]),/requires recovery/);
 records[attemptId]=terminal;const lost={evaluate:async exp=>{await f.client.evaluate(exp);throw Error('acknowledgement lost')}};
 await assert.rejects(receipts.cleanup(lost,[e]));assert.equal(Object.hasOwn(records,attemptId),false);
 const retry=await receipts.cleanup(f.client,[e]);assert.deepEqual(Array.from(retry.retired),[attemptId]);assert.equal(retry.remaining,0);
});
test('serialized retirement keeps the validated binding instead of an inherited toJSON projection',async()=>{
 const f=fixture(),nonce=await receipts.context(f.client);
 const binding=Object.assign(Object.create({toJSON:()=>({})}),{provider:'native-dol',contract:'reviewed-v1',contextNonce:nonce,requestDigest:'a'.repeat(64)});
 const result={outcome:'occurred',remoteClosed:true,spent:0},effect={id:attemptId,status:'settled',executionBinding:binding,result};
 f.globals.window[receipts.namespace].records[attemptId]={...binding,attemptId,status:'terminal',...result};
 const retired=await receipts.cleanup(f.client,[effect]);
 assert.deepEqual(Array.from(retired.retired),[attemptId]);assert.equal(retired.remaining,0);assert.equal(Object.hasOwn(f.globals.window[receipts.namespace].records,attemptId),false);
});
test('receipt binding digests require primitive strings before any recovery query',async()=>{
 const binding={provider:'native-dol',contract:'reviewed-v1',contextNonce:attemptId,requestDigest:'a'.repeat(64)};
 for(const requestDigest of [[binding.requestDigest],new String(binding.requestDigest)])assert.throws(()=>receipts.validate({...binding,requestDigest}),/Invalid gameplay receipt binding/);
});
