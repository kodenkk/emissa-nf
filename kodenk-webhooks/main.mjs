import { readFileSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { Inbox } from './store.mjs';
import { deliver, serve } from './server.mjs';
import { routes } from './routes.mjs';

const env = process.env;
const log = data => console.log(JSON.stringify(data));
const tokens = {
  emissa: env.EMISSA_TOKEN,
  locora: env.LOCORA_TOKEN,
  retrato: readFileSync('/run/secrets/retrato', 'utf8').trim(),
};
const secrets = [env.INGRESS_TOKEN, ...Object.values(tokens)];
if (secrets.some(s => !s || !/^[!-~]{16,255}$/.test(s)) || new Set(secrets).size !== secrets.length ||
    !/^[a-f0-9]{64}$/.test(env.STORAGE_KEY || '') || !['hold', 'live'].includes(env.MODE))
  throw Error('Check the router secrets and mode');
process.umask(0o077);
const store = new Inbox('/data/inbox.db', Buffer.from(env.STORAGE_KEY, 'hex'));
const server = serve(store, env.INGRESS_TOKEN, log);
let running = true;
server.listen(8080, '0.0.0.0', () => log({ event: 'started', mode: env.MODE }));
function report() {
  store.clean();
  log({ event: 'queues', counts: store.stats() });
}
report();
const timer = setInterval(report, 300000);
const jobs = Object.keys(routes).map(async product => {
  while (running && env.MODE === 'live') {
    try {
      const result = await deliver(store, product, tokens[product]);
      if (result) log(result);
      else await sleep(500);
    } catch {
      log({ event: 'worker_error', product });
      await sleep(5000);
    }
  }
});
async function stop() {
  if (!running) return;
  running = false;
  clearInterval(timer);
  await Promise.all([...jobs, new Promise(resolve => server.close(resolve))]);
  store.db.close();
}
process.on('SIGTERM', stop);
process.on('SIGINT', stop);
