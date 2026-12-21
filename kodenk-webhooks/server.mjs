import { createServer } from 'node:http';
import { createHash, timingSafeEqual } from 'node:crypto';
import { routes } from './routes.mjs';

const hash = v => createHash('sha256').update(v).digest();
export function serve(store, token, log = console.log) {
  const secret = hash(token);
  return createServer({ requestTimeout: 15000, headersTimeout: 10000 }, async (req, res) => {
    function reply(status) {
      res.writeHead(status, { 'cache-control': 'no-store', 'content-type': 'application/json' });
      res.end(status === 200 ? '{"ok":true}' : '{}');
    }
    try {
      if (req.method === 'GET' && req.url === '/health') {
        store.db.prepare('SELECT seq FROM inbox LIMIT 1').get();
        return reply(200);
      }
      if (req.method !== 'POST' || req.url !== '/v1/asaas') return reply(404);
      if (!timingSafeEqual(secret, hash(req.headers['asaas-access-token'] || ''))) return reply(401);
      if (req.headers['content-type']?.split(';')[0].trim().toLowerCase() !== 'application/json')
        return reply(415);
      const chunks = [];
      let bytes = 0;
      for await (const part of req) {
        bytes += part.length;
        if (bytes > 262144) return reply(413);
        chunks.push(part);
      }
      const state = store.receive(Buffer.concat(chunks));
      log({ event: 'ingress', state });
      reply(state === 'invalid' ? 400 : 200);
    } catch {
      log({ event: 'storage_error' });
      reply(503);
    }
  });
}

export async function deliver(store, product, token, request = fetch, now = Date.now()) {
  const row = store.next(product, now);
  if (!row) return;
  const body = store.open(row);
  let code = 0;
  try {
    const response = await request(routes[product].url, {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(15000),
      headers: { 'content-type': 'application/json', 'asaas-access-token': token,
        'user-agent': 'Kodenk-Webhooks/1.0' },
      body,
    });
    code = response.status;
    await response.body?.cancel().catch(() => {});
  } catch { /* Network failures stay queued. Never log a provider response. */ }
  return { event: 'delivery', product, type: row.type, code, state: store.finish(row, code, now) };
}
