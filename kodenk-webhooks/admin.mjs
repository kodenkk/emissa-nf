// Run inside the router container. No administrative endpoints are exposed.
import { readFileSync } from 'node:fs';
import { Inbox } from './store.mjs';
import { routes } from './routes.mjs';

const [, , action, identifier, target] = process.argv;
const env = process.env;
if (action === 'check') {
  // Empty objects cannot represent a payment. Both strict receivers reject
  // these after authenticating, while NotaPF acknowledges irrelevant payloads.
  const cases = [
    ['locora', env.LOCORA_TOKEN, 401, 400],
    ['retrato', readFileSync('/run/secrets/retrato','utf8').trim(), 403, 400],
    ['emissa', env.EMISSA_TOKEN, 401, 200],
  ];
  for (const [name, token, denied, accepted] of cases) {
    for (const [secret, expected] of [['invalid',denied],[token,accepted]]) {
      const response = await fetch(routes[name].url, {
        method:'POST', redirect:'error', signal:AbortSignal.timeout(20000),
        headers:{'content-type':'application/json','asaas-access-token':secret},
        body:'{}',
      });
      console.log(name, response.status, 'expected', expected);
      if (response.status !== expected) process.exitCode=1;
      await response.body?.cancel();
    }
  }
} else {
  const store = new Inbox('/data/inbox.db', Buffer.from(env.STORAGE_KEY, 'hex'));
  if (action === 'status') {
    console.table(store.stats());
    console.table(store.db.prepare(`SELECT seq,id,type,product,status,attempts,code
      FROM inbox WHERE status IN ('unknown','conflict','failed','ready')
      ORDER BY seq LIMIT 100`).all());
  } else if (action === 'retry' && /^[0-9a-f]{64}$/.test(identifier)) {
    const result = store.db.prepare(`UPDATE inbox SET status='ready', attempts=0, due=0
      WHERE id=? AND status='failed' AND body IS NOT NULL`).run(identifier);
    console.log('Requeued:',result.changes);
  } else if (action === 'bind' && Object.hasOwn(routes,target) &&
      /^(checkout|payment|subscription|pix)\/[A-Za-z0-9_&-]{1,200}$/.test(identifier)) {
    console.log('Reconciled:',store.bind(identifier,target));
  } else throw Error('Use status, check, retry <event hash> or bind <kind/id> <product>');
  store.db.close();
}
