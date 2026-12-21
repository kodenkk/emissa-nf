import assert from 'node:assert/strict';
import { test } from 'node:test';
import { provision } from './provision-asaas-webhook.mjs';

const env = {
  ASAAS_ENVIRONMENT: 'sandbox',
  ASAAS_API_KEY: '$aact_hmlg_fixture',
  ASAAS_WEBHOOK_TOKEN: 'test-'.repeat(9),
  ASAAS_API_ORIGIN: 'https://api.emissa.example',
  ASAAS_WEBHOOK_EMAIL: 'financeiro@example.com',
};
const provider = 'https://api-sandbox.asaas.com/v3/webhooks';
const target = env.ASAAS_API_ORIGIN + '/v1/webhooks/asaas';

test('checks the receiver, registers just one new webhook and preserves Locora', async () => {
  const locora = {
    id: 'other',
    name: 'Locora',
    url: 'https://locora.example/webhooks',
  };
  const hooks = [locora];
  const fake = async (address, options) => {
    assert.equal(options.redirect, 'error');
    if (address === target) {
      assert.equal(options.headers.access_token, undefined);
      return options.headers['asaas-access-token'] === env.ASAAS_WEBHOOK_TOKEN
        ? Response.json({ received: true })
        : new Response(null, { status: 401 });
    }
    assert.equal(options.headers.access_token, env.ASAAS_API_KEY);
    if (address === provider + '?limit=100')
      return Response.json({ data: hooks, hasMore: false });
    if (address === provider + '/new') return Response.json(hooks[1]);
    assert.equal(address, provider);
    assert.equal(options.method, 'POST');
    const { authToken, ...hook } = JSON.parse(options.body);
    assert.equal(authToken, env.ASAAS_WEBHOOK_TOKEN);
    assert.equal(hook.url, target);
    assert.ok(hook.events.includes('PAYMENT_CONFIRMED'));
    hooks.push({ ...hook, id: 'new' });
    return Response.json({ id: 'new' });
  };
  await provision(env, false, fake);
  assert.equal(hooks.length, 1);
  await provision(env, true, fake);
  await provision(env, true, fake);
  assert.equal(hooks.length, 2);
  assert.equal(hooks[0], locora);
});

test('blocks the live key in sandbox before sending requests', async () => {
  await assert.rejects(
    provision({ ...env, ASAAS_API_KEY: '$aact_prod_fixture' }, true, () =>
      assert.fail(),
    ),
    /chave/,
  );
});

test('does not register a URL that returns 404 or accepts anonymous events', async () => {
  for (const status of [404, 200]) {
    let count = 0;
    await assert.rejects(
      provision(env, true, async (url, init) => {
        assert.equal(url, target);
        assert.equal(init.headers['asaas-access-token'], undefined);
        count++;
        return new Response(null, { status });
      }),
      /401/,
    );
    assert.equal(count, 1);
  }
});
