'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {createHash} = require('node:crypto');
const {reviewNavigation} = require('../scripts/lib/game-native-generic-landing.cjs');

test('the shared engine witness retains the reviewed 8.0 engine inputs without a route table', () => {
  // SHA-256 of the projection of a016978's serialized intro contract used by
  // environment.bind, generic landing, wardrobe, shop and radio.
  const engine = require('../scripts/lib/game-engine-contract.json');
  assert.equal(createHash('sha256').update(JSON.stringify(engine)).digest('hex'),
    '7f8e4140f7dababa30bf2dcbe1c325821674e40914329f5a1f7789c5dfa438d0');
  assert.equal(Object.hasOwn(engine, 'receiving'), false);
  assert.equal(engine.functions.length,165);
});

test('a link with an activity payload cannot become ordinary navigation', async () => {
  for (const payload of ['<<pass 1>>',' <<set $balance += 1>> ',null,undefined]) {
    let calls=0;
    const client={send(){calls++;throw Error('unexpected probe')}};
    await assert.rejects(reviewNavigation(client,{payload}), /activity payload/);
    assert.equal(calls,0);
  }
});

test('an empty link on an unseen route still requires a reviewed engine', async () => {
  const calls=[];
  const client={async send(name){calls.push(name);return {exceptionDetails:{}}}};
  await assert.rejects(reviewNavigation(client,{objectGroup:'test',before:{passage:'NewA'},destination:'NewB',payload:''}),
    /Native environment capture unavailable/);
  assert.deepEqual(calls,['Runtime.evaluate']);
});
