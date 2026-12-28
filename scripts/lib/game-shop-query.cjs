// Generated from game-shop-query.cts by TypeScript 6.0.2; source-lf-sha256=21e578b633ca67ef2b7183dac812fe798dabcc09e62b08fa1010c22ab8c3bfac
"use strict";
const { reader } = require('./browser-abi/shop-mapping.cjs');
const { createHash } = require('node:crypto');
// Reviewed original getClothingCost implementation in the selected 0.5.12.13 target.
// This fingerprint identifies the price reader, not the entire game or its business handlers.
const costSourceSha256 = '5424a6f34332b8a79c55cd740b1d6c40696352141908119c4690f511ac885710';
function validate(raw) {
    const request = raw;
    if (!request || Array.isArray(request) || Object.keys(request).some(k => !['type', 'operation', 'selector'].includes(k)) || request.type !== 'dol-shop' ||
        !['quantity-one', 'buy-one', 'return-menu', 'browse'].includes(request.operation) ||
        (request.operation === 'browse' ? typeof request.selector !== 'string' || !request.selector || request.selector.length > 256 : request.selector !== undefined))
        throw Error('Unsupported shop request');
    return request;
}
async function checkPrice(client, objectId) {
    const fn = await client.send('Runtime.callFunctionOn', {
        objectId,
        functionDeclaration: 'function(){return Function.prototype.toString.call(this)}',
        returnByValue: true,
    });
    const source = fn.result?.value;
    if (fn.exceptionDetails || typeof source !== 'string' ||
        createHash('sha256').update(source).digest('hex') !== costSourceSha256) {
        throw Error('Price reader source unsupported');
    }
}
async function selection(client, objectId, goal) {
    const snapshot = await client.send('Runtime.callFunctionOn', {
        objectId,
        functionDeclaration: `function(goal){return (${reader.toString()})(goal,this)}`,
        arguments: [{ value: goal }],
        returnByValue: true,
    });
    const current = (snapshot.exceptionDetails ? null : snapshot.result?.value);
    if (current?.status !== 'available')
        throw Error('Shop preconditions unavailable');
    return current;
}
// Reading the quote only requires the reviewed price function. No item handles,
// debit macro, execution arguments or prepared action belong to this query.
async function inspect(client) {
    let price;
    try {
        const ref = await client.send('Runtime.evaluate', {
            expression: 'window.getClothingCost', returnByValue: false,
        });
        price = ref.result?.objectId;
        if (ref.exceptionDetails || !price)
            throw Error('Price reader unavailable');
        await checkPrice(client, price);
        const facts = await selection(client, price, null);
        return {
            ...facts, costSourceSha256, actions: false, bindingCleanup: 'completed',
            privacy: 'private selected item/currency/count only; no save body or full inventory',
        };
    }
    catch (cause) {
        throw Object.assign(Error('Reviewed shop observation unavailable', { cause }), { code: 'MAPPING_UNAVAILABLE' });
    }
    finally {
        if (price) {
            try {
                await client.send('Runtime.releaseObject', { objectId: price });
            }
            catch (cause) {
                throw Object.assign(Error('Shop observation cleanup failed', { cause }), { code: 'NATIVE_BINDING_CLEANUP_FAILED' });
            }
        }
    }
}
const shop = { validate, reader, checkPrice, selection, costSourceSha256, inspect };
module.exports = shop;
