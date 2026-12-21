import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';
import { Inbox } from './store.mjs';
import { routes, union } from './routes.mjs';
import { serve, deliver } from './server.mjs';

const key = randomBytes(32);
const db = () => new Inbox(':memory:', key);
const emissa = 'emissa:' + randomUUID();
const locora = 'locora:' + randomUUID().replaceAll('-', '');
const event = (type, data, id = randomUUID()) => Buffer.from(JSON.stringify({
  id, event: type, [type.split('_')[0].toLowerCase()]: data,
}));
const payment = (ref, fields = {}) => event('PAYMENT_RECEIVED',
  { id: randomUUID(), externalReference: ref, ...fields });

test('scope of the three original webhooks', () => {
  assert.deepEqual(Object.values(routes).map(x => x.events.length), [10,8,42]);
  assert.equal(union.length, 42);
  for (const [product, ref] of Object.entries({emissa, locora, retrato: randomUUID()})) {
    const store = db();
    for (const type of union) {
      const body = event(type, {id: randomUUID(), externalReference: ref,
        ...(product === 'retrato' ? {description:'Retrato Natalino'} : {})});
      assert.equal(store.receive(body), routes[product].events.includes(type) ? 'ready' : 'filtered');
    }
    assert.ok(store.stats().every(row => row.product === product));
    store.db.close();
  }
});

test('foreign, ambiguous, reused customer, conflicting reference and untrusted destination', async () => {
  const s = db();
  assert.equal(s.receive(payment(undefined, {customer:'same'})), 'unknown');
  assert.equal(s.receive(payment(randomUUID())), 'unknown');
  assert.equal(s.receive(payment('emissa:wrong')), 'conflict');
  assert.equal(s.receive(payment(locora, {subscription:'sub1',customer:'same'})), 'ready');
  assert.equal(s.receive(payment(emissa, {subscription:'sub1'})), 'conflict');
  assert.equal(s.receive(payment(undefined, {description:'Retrato Natalino'})), 'unknown');
  assert.equal(s.receive(payment(emissa, {description:'Retrato Natalino'})), 'conflict');
  assert.equal(s.receive(payment(undefined, {subscription:'sub1',url:'https://attacker.invalid'})), 'ready');
  assert.equal(s.next('emissa', 1), null);
  assert.equal(s.next('retrato', 1), null);
  assert.equal(s.stats().find(x => x.product === 'locora').total, 2);
  s.db.close();
});

test('RetratoX legacy Pix, checkout and refund without reference', () => {
  const s = db();
  const ref = randomUUID();
  assert.equal(s.receive(payment(ref, {id:'pix',description:'Retrato Natalino'})), 'ready');
  assert.equal(s.receive(event('PAYMENT_REFUNDED',{id:'pix'})), 'ready');
  assert.equal(s.receive(event('CHECKOUT_CREATED',{id:'cart',externalReference:ref,
    items:[{name:'Retrato Natalino'}]})), 'filtered');
  assert.equal(s.receive(event('CHECKOUT_PAID',{id:'cart'})), 'ready');
  assert.equal(s.receive(payment(undefined,{checkoutSession:'cart'})), 'ready');
  assert.equal(s.stats().find(x=>x.status==='ready').total,4);
  assert.ok(s.stats().every(x=>x.product==='retrato'));
  s.db.close();
});

test('Asaas Pix message on both original and refunded Retrato orders', () => {
  const s = db();
  const description = 'Cobrança gerada automaticamente a partir de Pix recebido. Mensagem: Retrato Natalino';
  const fields = { billingType: 'PIX', description };
  for (const pixQrCodeId of [null, 'pix123']) {
    const order = { ...fields, pixQrCodeId, id: randomUUID(), externalReference: randomUUID() };
    assert.equal(s.receive(event('PAYMENT_CREATED', order)), 'filtered');
    assert.equal(s.receive(event('PAYMENT_RECEIVED', order)), 'ready');
    assert.equal(s.receive(event('PAYMENT_REFUNDED', order)), 'ready');
  }
  assert.equal(s.receive(payment(randomUUID(), { ...fields, description: description + ' outro' })), 'unknown');
  assert.equal(s.receive(payment(randomUUID(), { ...fields, billingType:'BOLETO' })), 'unknown');
  assert.equal(s.receive(payment(undefined, fields)), 'unknown');
  assert.equal(s.receive(payment(locora, fields)), 'conflict');
  assert.equal(s.next('locora',0), null);
  assert.equal(s.next('emissa',0), null);
  assert.equal(s.stats().find(x=>x.status==='ready' && x.product==='retrato').total,4);
  s.db.close();
});

test('out-of-order correlation, recurring charges and cancellation', () => {
  const s = db();
  assert.equal(s.receive(payment(null,{subscription:'sub'})), 'unknown');
  assert.equal(s.receive(payment(null,{checkoutSession:'session',subscription:'sub'})), 'unknown');
  assert.equal(s.receive(event('CHECKOUT_CREATED',{id:'session',externalReference:emissa})), 'ready');
  assert.equal(s.receive(event('SUBSCRIPTION_DELETED',{id:'sub'})), 'ready');
  assert.deepEqual(s.stats().map(x=>[x.product,x.status,x.total]), [['emissa','ready',4]]);
  s.db.close();
});

test('a verified legacy subscription unlocks only its own events and cannot be reassigned', () => {
  const s = db();
  s.receive(payment(null,{subscription:'old'}));
  s.receive(payment(null,{subscription:'another'}));
  assert.equal(s.bind('subscription/old','locora'),1);
  assert.throws(()=>s.bind('subscription/old','emissa'));
  assert.equal(s.next('emissa',0),null);
  assert.ok(s.next('locora',0));
  assert.equal(s.stats().find(x=>x.status==='unknown').total,1);
  s.db.close();
});

test('malformed payment, failed destination, retention and redelivery', async () => {
  const s=db();
  assert.equal(s.receive(Buffer.from('not json')), 'invalid');
  assert.equal(s.receive(event('PAYMENT_RECEIVED',{})), 'invalid');
  const raw=payment(locora);
  s.receive(raw,0);
  for (let n=0;n<30;n++) {
    const r=await deliver(s,'locora','token',async()=>{throw Error('offline')},n*3600000);
    assert.equal(r.state,n===29?'failed':'ready');
  }
  assert.equal(s.next('locora',31*3600000),null);
  s.clean(31*86400000);
  assert.equal(s.stats()[0].status,'expired');
  assert.equal(s.receive(raw),'duplicate');
  s.clean(91*86400000);
  assert.equal(s.db.prepare('SELECT count(*) as n FROM links').get().n,0);
  s.db.close();
});

test('persists across restarts, deduplicates and isolates retries per product', async t => {
  const dir = mkdtempSync(join(tmpdir(),'router-test-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const path=join(dir,'test.db');
  const raw=payment(emissa);
  let s=new Inbox(path,key);
  s.receive(raw);
  s.receive(payment(emissa));
  s.receive(payment(locora));
  assert.equal(Buffer.from(s.next('emissa',0).body).includes('emissa:'),false);
  s.db.close();
  assert.throws(()=>new Inbox(path,randomBytes(32)));
  s=new Inbox(path,key);
  assert.equal(s.receive(raw),'duplicate');
  const calls=[];
  const mock=async (url,options)=>{
    calls.push({url,...options});
    return {status:calls.length===1?502:200};
  };
  const send=(name,now)=>deliver(s,name,name+'-secret',mock,now);
  await send('emissa',1);
  assert.equal(await send('emissa',2),undefined);
  await send('locora',2);
  await send('emissa',5001);
  assert.equal(calls[1].headers['asaas-access-token'],'locora-secret');
  assert.equal(calls[1].url,routes.locora.url);
  assert.equal(calls[0].redirect,'error');
  assert.deepEqual(calls[2].body,raw);
  assert.equal(s.receive(raw),'duplicate');
  assert.equal(s.db.prepare("SELECT count(*) AS n FROM inbox WHERE status='sent' AND body IS NOT NULL").get().n,0);
  s.db.close();
});

test('HTTP authentication, invalid bodies, size, deduplication and closed store', async t => {
  const s=db();
  const server=serve(s,'ingress',()=>{}).listen(0,'127.0.0.1');
  await once(server,'listening');
  t.after(()=>server.close());
  const url='http://127.0.0.1:'+server.address().port+'/v1/asaas';
  const post=async(body,token='ingress')=>(await fetch(url,{method:'POST',
    headers:{'content-type':'application/json','asaas-access-token':token},body})).status;
  const raw=payment(emissa);
  assert.equal(await post(raw,'wrong'),401);
  assert.equal(await post('{}'),400);
  assert.equal(await post('x'.repeat(262145)),413);
  assert.equal(await post(raw),200);
  assert.equal(await post(raw),200);
  assert.equal(s.stats()[0].total,1);
  s.db.close();
  assert.equal(await post(raw),503);
});
