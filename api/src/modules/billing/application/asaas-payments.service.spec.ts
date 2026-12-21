import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { parseEnvConfig } from '@/infra/config/env.schema';
import { AsaasClient } from '../infra/asaas.client';
import { AsaasPaymentsService } from './asaas-payments.service';
import { AsaasWebhookController } from '../http/asaas.controller';
import { MemoryPaymentIntentStore } from './memory-payment-intent-store.testing';
import { PaymentFulfillmentService } from './payment-fulfillment.service';
import type {
  PixCheckout,
  PaymentIntentStatus,
} from '../domain/payment-intent';

const token = 'secret-'.repeat(6);
const env = {
  NODE_ENV: 'test',
  PAYMENT_ALLOWED_PROVIDERS: 'asaas',
  PAYMENT_DEFAULT_PROVIDER: 'asaas',
  ASAAS_API_KEY: 'fixture',
  ASAAS_WEBHOOK_TOKEN: token,
  ASAAS_WEB_ORIGIN: 'https://emissa.example',
};

function setup() {
  const config = new ConfigService({
    asaas: {
      enabled: true,
      environment: 'sandbox',
      apiKey: 'fixture',
      webhookToken: token,
      webOrigin: env.ASAAS_WEB_ORIGIN,
    },
    payments: { allowedProviders: ['asaas'] },
  });
  const client = new AsaasClient(config);
  const intents = new MemoryPaymentIntentStore();
  const contracts = {
    current: async (tenant: string) =>
      intents.rows.find(
        (i) =>
          i.tenantId === tenant && ['pending', 'authorized'].includes(i.status),
      ),
    find: async (filter: Partial<PixCheckout>) =>
      intents.rows.find(
        (i) =>
          i.checkout &&
          Object.entries(filter).every(([k, v]) => i.checkout?.[k] === v),
      ),
    update: async (
      id: string,
      checkout: PixCheckout,
      status: PaymentIntentStatus,
    ) =>
      Object.assign(
        intents.rows.find((i) => i.id === id)!,
        { checkout, status },
      ),
  };
  const repo = {
    locked: (_tenant: string, work: () => Promise<void>) =>
      intents.transaction(work),
    current: async () => ({ plan: { slug: 'emissao' } }),
    billing: async () => null,
    plan: async () => ({
      active: true,
      slug: 'emissao',
      id: 'plan',
      monthlyCreditAllowance: 20,
    }),
    saveBilling: jest.fn(),
    setPlan: jest.fn(),
  };
  const fulfillment = new PaymentFulfillmentService(
    {} as never,
    repo as never,
    {} as never,
    { record: jest.fn() } as never,
  );
  const billing = { hasLiveEntitlement: jest.fn().mockResolvedValue(false) };
  const ops = { notify: jest.fn() };
  const service = new AsaasPaymentsService(
    client,
    contracts as never,
    intents,
    repo as never,
    billing as never,
    fulfillment,
    ops,
    config,
  );
  const hook = new AsaasWebhookController(client, service);
  const fetchMock = jest.spyOn(globalThis, 'fetch');
  const respond = (o: unknown) =>
    fetchMock.mockResolvedValueOnce(Response.json(o));
  const payment = {
    id: 'pay_1',
    value: 19.9,
    customer: 'cus_1',
    subscription: 'sub_1',
    checkoutSession: 'session',
    status: 'CONFIRMED',
    billingType: 'CREDIT_CARD',
    dueDate: '2026-01-31',
  };
  const deliver = async (extra: Record<string, unknown> = {}) => {
    const row = { ...payment, ...extra };
    respond(row);
    await hook.receive(token, {
      event: 'PAYMENT_CONFIRMED',
      payment: {
        id: row.id,
        subscription: row.subscription,
        checkoutSession: row.checkoutSession,
      },
    });
  };
  const start = async () => {
    respond({ id: 'session', link: 'https://evil.example/' });
    return service.start('tenant', 'abc');
  };
  return {
    client,
    fetchMock,
    respond,
    hook,
    start,
    service,
    intents,
    repo,
    deliver,
    billing,
    ops,
  };
}

afterEach(() => {
  jest.restoreAllMocks();
});

it('refuses production checkout and cancellation from the test dashboard', async () => {
  const { client, service, fetchMock } = setup();
  client.options.environment = 'production';
  await expect(service.start('tenant', 'abc', 'test')).rejects.toThrow(
    'produção',
  );
  await expect(service.cancel('tenant')).rejects.toThrow('produção');
  expect(fetchMock).not.toHaveBeenCalled();
});

it('receives shared account events without allowing checkout or cancellation', async () => {
  const { client, service, hook, fetchMock } = setup();
  client.options.enabled = false;
  client.options.webhookOnly = true;
  const mode = {
    ...env,
    DEPLOYMENT_MODE: 'self_hosted',
    PAYMENT_ALLOWED_PROVIDERS: '',
    ASAAS_WEBHOOK_ONLY: 'true',
  };
  expect(parseEnvConfig(mode).ASAAS_WEBHOOK_ONLY).toBe('true');
  expect(() => parseEnvConfig({ ...mode, DEPLOYMENT_MODE: 'cloud' })).toThrow();
  await expect(service.start('tenant', 'abc', 'live')).rejects.toThrow();
  await expect(client.cancel('sub_test')).rejects.toThrow();
  await expect(client.create('emissa:test', 1990)).rejects.toThrow();
  await hook.receive(token, {
    event: 'PAYMENT_CONFIRMED',
    payment: { id: 'pay_other', subscription: 'sub_other' },
  });
  expect(fetchMock).not.toHaveBeenCalled();
});

it('allows Asaas alone and rejects insecure configuration', () => {
  expect(parseEnvConfig(env).ASAAS_ENVIRONMENT).toBe('sandbox');
  for (const patch of [
    { ASAAS_API_KEY: '' },
    { ASAAS_WEBHOOK_TOKEN: 'short' },
    { ASAAS_WEB_ORIGIN: 'http://local' },
    { DEPLOYMENT_MODE: 'self_hosted' },
  ])
    expect(() => parseEnvConfig({ ...env, ...patch })).toThrow();
});

it('uses a fixed monthly hosted checkout, replays it, and never activates on return', async () => {
  const { start, service, fetchMock, repo, hook } = setup();
  const link = await start();
  expect(link.url).toBe(
    'https://sandbox.asaas.com/checkoutSession/show?id=session',
  );
  expect(fetchMock.mock.calls[0][0]).toBe(
    'https://api-sandbox.asaas.com/v3/checkouts',
  );
  expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toMatchObject({
    billingTypes: ['CREDIT_CARD'],
    chargeTypes: ['RECURRENT'],
    items: [{ value: 19.9, quantity: 1 }],
    subscription: { cycle: 'MONTHLY' },
    callback: {
      successUrl: 'https://emissa.example/app/billing?asaas=sucesso',
    },
  });
  expect(await service.start('tenant', 'other')).toEqual(link);
  await expect(
    hook.receive('wrong', {
      event: 'PAYMENT_CONFIRMED',
      payment: { id: 'pay_1' },
    }),
  ).rejects.toThrow();
  await hook.receive(token, {
    event: 'CHECKOUT_PAID',
    checkout: { id: 'session' },
  });
  expect(repo.setPlan).not.toHaveBeenCalled();
  expect(fetchMock).toHaveBeenCalledTimes(1);
});

it('authenticates HTTP deliveries and ignores Locora events in a shared account', async () => {
  const { client, service, fetchMock, start, repo } = setup();
  const module = await Test.createTestingModule({
    controllers: [AsaasWebhookController],
    providers: [
      { provide: AsaasClient, useValue: client },
      { provide: AsaasPaymentsService, useValue: service },
    ],
  }).compile();
  const app = module.createNestApplication();
  app.setGlobalPrefix('v1');
  await app.init();
  try {
    const post = () => request(app.getHttpServer()).post('/v1/webhooks/asaas');
    const payment = {
      event: 'PAYMENT_CONFIRMED',
      payment: { id: 'pay_1', externalReference: 'locora:other' },
    };
    await post().send(payment).expect(401);
    await post()
      .set('asaas-access-token', 'locora-secret')
      .send(payment)
      .expect(401);
    await post()
      .set('asaas-access-token', token)
      .send(payment)
      .expect(200, { received: true });
    expect(fetchMock).not.toHaveBeenCalled();
    await start();
    await post()
      .set('asaas-access-token', token)
      .send({ event: 'CHECKOUT_EXPIRED', checkout: { id: 'session' } })
      .expect(200);
    expect((await service.status('tenant')).status).toBe('available');
    expect(repo.setPlan).not.toHaveBeenCalled();
  } finally {
    await app.close();
  }
});

it('settles once, renews by subscription, ignores older periods and preserves paid time on cancellation', async () => {
  const { start, deliver, repo, respond, service, intents, fetchMock } =
    setup();
  await start();
  await deliver();
  await deliver({ status: 'RECEIVED' });
  expect(repo.setPlan).toHaveBeenCalledTimes(1);
  expect(repo.saveBilling).toHaveBeenCalledWith(
    'tenant',
    expect.objectContaining({ paidUntil: new Date('2026-02-28T03:00:00Z') }),
  );
  await deliver({
    id: 'pay_2',
    dueDate: '2026-02-28',
    checkoutSession: undefined,
  });
  await deliver({ id: 'pay_old', dueDate: '2025-12-31' });
  expect(repo.setPlan).toHaveBeenCalledTimes(2);
  expect(await intents.listPaid('tenant', 10)).toHaveLength(3);
  await expect(service.cancel('other')).rejects.toThrow();
  respond({ deleted: true, id: 'sub_1' });
  await service.cancel('tenant');
  expect(fetchMock).toHaveBeenLastCalledWith(
    'https://api-sandbox.asaas.com/v3/subscriptions/sub_1',
    expect.objectContaining({ method: 'DELETE' }),
  );
  expect(repo.saveBilling).toHaveBeenLastCalledWith('tenant', {
    cancelAtPeriodEnd: true,
    pendingPlanSlug: 'free',
  });
});

it('does not deliver an unlinked, pending or mismatched payment and flags reversals', async () => {
  const { start, repo, deliver, ops, intents, hook, fetchMock } = setup();
  await start();
  await hook.receive(token, {
    event: 'PAYMENT_CONFIRMED',
    payment: { id: 'pay_1', checkoutSession: 'wrong' },
  });
  expect(fetchMock).toHaveBeenCalledTimes(1);
  await deliver({ status: 'PENDING' });
  await deliver({ value: 1 });
  expect(repo.setPlan).not.toHaveBeenCalled();
  await deliver();
  await deliver({ id: 'pay_2', customer: 'other' });
  expect(repo.setPlan).toHaveBeenCalledTimes(1);
  await deliver({ status: 'REFUNDED' });
  expect(ops.notify).toHaveBeenCalledTimes(2);
  expect(await intents.listPaid('tenant', 10)).toHaveLength(0);
});

it('does not repeat an ambiguous checkout request or charge over an existing entitlement', async () => {
  const { billing, service, fetchMock, hook, intents } = setup();
  billing.hasLiveEntitlement.mockResolvedValueOnce(true);
  await expect(service.start('tenant', 'abc')).rejects.toThrow();
  fetchMock.mockRejectedValueOnce(new Error('timeout'));
  await expect(service.start('tenant', 'abc')).rejects.toThrow();
  await expect(service.start('tenant', 'abc')).rejects.toThrow();
  expect(fetchMock).toHaveBeenCalledTimes(1);
  await hook.receive(token, {
    event: 'CHECKOUT_CREATED',
    checkout: {
      id: 'recovered',
      externalReference: intents.rows[0].providerRef,
    },
  });
  expect((await service.start('tenant', 'abc')).url).toContain('id=recovered');
  await hook.receive(token, {
    event: 'CHECKOUT_EXPIRED',
    checkout: { id: 'recovered' },
  });
  expect((await service.status('tenant')).status).toBe('available');
});
