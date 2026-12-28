import type cdp from './cdp.cjs';
declare namespace shop {
 type Client=Pick<cdp.Client,'send'|'evaluate'>;
 type Request={type:'dol-shop';operation:'quantity-one'|'buy-one'|'return-menu';selector?:never}|{type:'dol-shop';operation:'browse';selector:string};
 type SourceFunction=(...args:unknown[])=>unknown;
}
type View=Record<string,unknown>;
interface RemoteView {exceptionDetails?:unknown;result?:{objectId?:unknown;type?:unknown;value?:unknown}}
const {reader}:{reader:shop.SourceFunction}=require('./browser-abi/shop-mapping.cjs');
const {createHash}:typeof import('node:crypto')=require('node:crypto');
// Reviewed original getClothingCost implementation in the selected 0.5.12.13 target.
// This fingerprint identifies the price reader, not the entire game or its business handlers.
const costSourceSha256='5424a6f34332b8a79c55cd740b1d6c40696352141908119c4690f511ac885710';
function validate(raw:unknown):shop.Request {
  const request=raw as View;
  if(!request || Array.isArray(request) || Object.keys(request).some(k=>!['type','operation','selector'].includes(k)) || request.type!=='dol-shop' ||
     !['quantity-one','buy-one','return-menu','browse'].includes(request.operation as string)||
     (request.operation==='browse'?typeof request.selector!=='string'||!request.selector||request.selector.length>256:request.selector!==undefined))throw Error('Unsupported shop request');
  return request as shop.Request;
}
async function checkPrice(client: shop.Client, objectId: unknown) {
  const fn = await client.send('Runtime.callFunctionOn', {
    objectId,
    functionDeclaration: 'function(){return Function.prototype.toString.call(this)}',
    returnByValue: true,
  }) as RemoteView;
  const source = fn.result?.value;
  if (fn.exceptionDetails || typeof source !== 'string' ||
      createHash('sha256').update(source).digest('hex') !== costSourceSha256) {
    throw Error('Price reader source unsupported');
  }
}

async function selection(client: shop.Client, objectId: unknown, goal: unknown) {
  const snapshot = await client.send('Runtime.callFunctionOn', {
    objectId,
    functionDeclaration: `function(goal){return (${reader.toString()})(goal,this)}`,
    arguments: [{value: goal}],
    returnByValue: true,
  }) as RemoteView;
  const current = (snapshot.exceptionDetails ? null : snapshot.result?.value) as View | null | undefined;
  if (current?.status !== 'available') throw Error('Shop preconditions unavailable');
  return current;
}

// Reading the quote only requires the reviewed price function. No item handles,
// debit macro, execution arguments or prepared action belong to this query.
async function inspect(client: shop.Client) {
  let price: unknown;
  try {
    const ref = await client.send('Runtime.evaluate', {
      expression: 'window.getClothingCost', returnByValue: false,
    }) as RemoteView;
    price = ref.result?.objectId;
    if (ref.exceptionDetails || !price) throw Error('Price reader unavailable');
    await checkPrice(client, price);
    const facts = await selection(client, price, null);
    return {
      ...facts, costSourceSha256, actions: false, bindingCleanup: 'completed',
      privacy: 'private selected item/currency/count only; no save body or full inventory',
    };
  } catch (cause) {
    throw Object.assign(Error('Reviewed shop observation unavailable', { cause }), { code: 'MAPPING_UNAVAILABLE' });
  } finally {
    if (price) {
      try {
        await client.send('Runtime.releaseObject', { objectId: price });
      } catch (cause) {
        throw Object.assign(Error('Shop observation cleanup failed', { cause }), { code: 'NATIVE_BINDING_CLEANUP_FAILED' });
      }
    }
  }
}
const shop={validate,reader,checkPrice,selection,costSourceSha256,inspect};
export = shop;
