import { randomBytes, randomUUID } from 'node:crypto';
import { EventEmitter } from 'node:events';
import { request } from 'node:https';
import * as forge from 'node-forge';
import { SecretsCipherService } from '@/infra/shared/secrets-cipher.service';
import type { AuthContext } from '@/modules/auth/auth-context';
import { IntegraSetupService } from './integra-setup.service';
import { IntegraStore, canFile, type Profile } from './integra-store';
import { IntegraContador, dctfExpiry } from './integra-contador';

jest.mock('node:https', () => ({
  ...jest.requireActual('node:https'),
  request: jest.fn(),
}));

const id = randomUUID();
const auth = {
  activeTenantId: randomUUID(),
  authUserId: randomUUID(),
  contextType: 'tenant',
  sessionId: randomUUID(),
  role: 'admin',
  principalType: 'tenant_member',
  executionEnvironment: 'test',
  permissions: [
    'nfse.companies.view',
    'nfse.companies.manage',
    'nfse.invoices.view',
    'nfe.documents.view',
  ],
} as AuthContext;
const live = { ...auth, executionEnvironment: 'live' as const };
const input = {
  cpf: '52998224725',
  contractor: '11222333000181',
  revision: 'new',
  consumerKey: 'synthetic-key',
  consumerSecret: 'synthetic-secret',
  passphrase: 'local-test-only',
  confirmLive: false,
  pfx: '',
};

beforeAll(() => {
  const keys = forge.pki.rsa.generateKeyPair(2048);
  const cert = forge.pki.createCertificate();
  cert.publicKey = keys.publicKey;
  cert.serialNumber = '01';
  cert.validity.notBefore = new Date(Date.now() - 3600000);
  cert.validity.notAfter = new Date(Date.now() + 86400000);
  cert.setSubject([{ name: 'commonName', value: 'TESTE:' + input.contractor }]);
  cert.setIssuer(cert.subject.attributes);
  cert.sign(keys.privateKey, forge.md.sha256.create());
  const pfx = forge.pkcs12.toPkcs12Asn1(
    keys.privateKey,
    cert,
    input.passphrase,
    { algorithm: '3des' },
  );
  input.pfx = forge.util.encode64(forge.asn1.toDer(pfx).getBytes());
});
function setup(issuerKind = 'pfae_services') {
  const findById = jest.fn().mockResolvedValue({ issuerKind });
  const grants = jest.fn().mockResolvedValue('2099-01-01');
  const connect = jest.fn().mockResolvedValue({ grants });
  const store = {
    legacy: jest.fn().mockResolvedValue(null),
    read: jest.fn().mockResolvedValue(null),
    save: jest.fn().mockImplementation(async (record) => ({
      ...record,
      revision: randomUUID(),
    })),
    remove: jest.fn(),
  };
  const setup = new IntegraSetupService(
    { findById } as never,
    store as never,
    { connect } as never,
  );
  return { setup, findById, store, connect, grants };
}
describe('Integra Contador setup', () => {
  it('routes the annual CPF guide only to Sicalc support and issuance after authentication', async () => {
    const calls: string[] = [];
    const pdf = Buffer.from('%PDF-1.4\nfixture\n%%EOF').toString('base64');
    const transport = request as unknown as jest.Mock;
    transport.mockImplementation((url: string, opts, receive) => {
      const req = new EventEmitter();
      return Object.assign(req, {
        end(body: string) {
          const res = Object.assign(new EventEmitter(), { statusCode: 200 });
          let reply;
          if (url.endsWith('/authenticate')) {
            calls.push('authenticate');
            expect(opts.key).toBeTruthy();
            expect(opts.cert).toBeTruthy();
            reply = { access_token: 'test', jwt_token: 'test-jwt' };
          } else {
            const sent = JSON.parse(body);
            expect(sent.contribuinte).toEqual({ numero: input.cpf, tipo: 1 });
            expect(sent.contratante).toEqual({
              numero: input.contractor,
              tipo: 2,
            });
            expect(opts.headers.jwt_token).toBe('test-jwt');
            const p = sent.pedidoDados;
            expect(p).toMatchObject({
              idSistema: 'SICALC',
              versaoSistema: '2.9',
            });
            calls.push(p.idServico);
            let data;
            if (p.idServico === 'CONSULTAAPOIORECEITAS52') {
              expect(url).toMatch(/\/Apoiar$/);
              expect(JSON.parse(p.dados)).toEqual({ codigoReceita: '0211' });
              data = {
                receita: {
                  codigoReceita: 211,
                  extensoes: [
                    {
                      obrigatorios: { vencimento: true, cota: false },
                      informacoes: {
                        pf: true,
                        calculado: true,
                        tipoPeriodoApuracao: 'AN',
                        codigoReceitaExtensao: 1,
                      },
                    },
                  ],
                },
              };
            } else {
              expect(url).toMatch(/\/Emitir$/);
              expect(JSON.parse(p.dados)).toEqual({
                codigoReceita: '0211',
                codigoReceitaExtensao: '01',
                tipoPA: 'AN',
                dataPA: '2026',
                valorImposto: '2960.98',
                vencimento: '2027-05-20T00:00:00',
                dataConsolidacao: '2027-05-20T00:00:00',
              });
              data = {
                darf: pdf,
                consolidado: {
                  valorPrincipalMoedaCorrente: '2960.98',
                  valorMultaMora: 0,
                  valorJuros: 0,
                  valorTotalConsolidado: 2960.98,
                  dataArrecadacaoConsolidacao: '2027-05-20T00:00:00',
                  dataValidadeCalculo: '2027-05-20T00:00:00',
                },
              };
            }
            reply = { ...sent, status: '200', dados: JSON.stringify(data) };
          }
          receive(res);
          res.emit('data', Buffer.from(JSON.stringify(reply)));
          res.emit('end');
        },
      });
    });
    try {
      const client = await new IntegraContador({} as never).connect({
        ...input,
        tenantId: auth.activeTenantId,
        operatorId: auth.authUserId,
      });
      const result = await client.quota({
        year: '2026',
        principal: 296098,
        fine: 0,
        interest: 0,
        total: 296098,
        due: '2027-05-20',
        date: '2027-05-20',
      });
      expect(result).toEqual({ pdf, total: 296098 });
      expect(calls).toEqual([
        'authenticate',
        'CONSULTAAPOIORECEITAS52',
        'CONSOLIDARGERARDARF51',
      ]);
    } finally {
      transport.mockReset();
    }
  });
  it.each(['prpf', 'pfae_services', 'pfae_rental'])(
    'validates the A1 locally without returning secrets for %s',
    async (kind) => {
      const { setup: service, connect, findById } = setup(kind);
      const result = await service.save(id, auth, input);
      expect(result).toMatchObject({
        state: 'saved',
        mine: true,
        cpfEnd: '4725',
        dctfEnabled: false,
        checkedAt: null,
      });
      expect(findById).toHaveBeenCalledWith(id, auth.activeTenantId, 'test');
      expect(connect).not.toHaveBeenCalled();
      for (const value of [
        input.pfx,
        input.cpf,
        input.consumerKey,
        input.consumerSecret,
        input.passphrase,
      ])
        expect(JSON.stringify(result)).not.toContain(value);
    },
  );
  it('blocks non-admin accounts, APIs, MCP, business profiles and missing sessions', async () => {
    const { setup: service, findById } = setup();
    for (const extra of [
      { principalType: 'api_key' as const },
      { sessionId: '' },
      { role: 'manager' as const },
      { mcpConnectionId: randomUUID() },
      { permissions: [] },
    ]) {
      await expect(service.get(id, { ...auth, ...extra })).rejects.toThrow();
    }
    expect(findById).not.toHaveBeenCalled();
    await expect(setup('company').setup.get(id, auth)).rejects.toThrow();
  });
  it('rejects bad CPF, password and mismatch with the contractor before authentication', async () => {
    const { setup: service, store, connect } = setup();
    for (const change of [
      { cpf: '11111111111' },
      { passphrase: 'bad' },
      { contractor: '04252011000110' },
      { pfx: 'not-a-pfx' },
    ])
      await expect(
        service.save(id, live, { ...input, ...change, confirmLive: true }),
      ).rejects.toThrow();
    expect(store.save).not.toHaveBeenCalled();
    expect(connect).not.toHaveBeenCalled();
  });
  it('requires consent and a successful login, and separates powers from login', async () => {
    const { setup: service, connect, store, grants } = setup();
    await expect(service.save(id, live, input)).rejects.toThrow();
    expect(connect).not.toHaveBeenCalled();
    const form = { ...input, confirmLive: true };
    connect.mockRejectedValueOnce(new Error('auth unsuccessful'));
    await expect(service.save(id, live, form)).rejects.toThrow();
    expect(store.save).not.toHaveBeenCalled();
    expect(await service.save(id, live, form)).toMatchObject({
      mine: true,
      dctfEnabled: true,
      grantChecked: true,
    });
    grants.mockRejectedValueOnce(new Error());
    expect(await service.save(id, live, form)).toMatchObject({
      dctfEnabled: false,
      grantChecked: false,
    });
    grants.mockResolvedValueOnce('2022-01-01');
    expect(await service.save(id, live, form)).toMatchObject({
      dctfEnabled: false,
      grantChecked: true,
    });
  });
  it('restricts the saved binding to its admin, environment and validity, refusing stale writes', async () => {
    const { store, setup: service } = setup();
    const client = new IntegraContador(store as never);
    const record = {
      operatorId: auth.authUserId,
      revision: randomUUID(),
      certificateUntil: '2099-01-01',
      env: 'live',
      dctfUntil: null,
    };
    store.read.mockResolvedValue(record);
    expect(await client.binding(id, auth)).toBeNull();
    expect(
      await client.binding(id, { ...live, authUserId: randomUUID() }),
    ).toBeNull();
    expect(await client.binding(id, live)).toBe(record);
    expect(canFile(record as Profile)).toBe(false);
    await expect(service.remove(id, live, randomUUID())).rejects.toThrow();
    store.read.mockResolvedValue({ ...record, certificateUntil: '2020-01-01' });
    expect(await client.binding(id, live)).toBeNull();
    store.legacy.mockResolvedValue(record);
    await expect(
      service.save(id, live, { ...input, confirmLive: true }),
    ).rejects.toThrow();
  });
  it('picks the latest valid 00103 expiry and ignores unrelated systems', () => {
    expect(
      dctfExpiry({
        status: 200,
        dados: JSON.stringify([
          { dtexpiracao: '20991231', sistemas: ['Meu Imposto de Renda'] },
          { dtexpiracao: '20270201', sistemas: ['Acessar o sistema DCTFWeb'] },
          {
            dtexpiracao: '20280229',
            sistemas: ['00103 - Acessar o sistema DCTFWeb'],
          },
        ]),
      }),
    ).toBe('2028-02-29');
    expect(dctfExpiry({ status: '200', dados: '[]' })).toBeNull();
    expect(() =>
      dctfExpiry({
        status: 200,
        dados: '[{"sistemas":["00103"],"dtexpiracao":"20260229"}]',
      }),
    ).toThrow();
  });
  it('encrypts every credential and rejects ciphertext copied to a different profile', async () => {
    const key = randomBytes(32).toString('base64');
    const cipher = new SecretsCipherService({
      getOrThrow: () => ({ secretsEncryptionKey: key }),
    } as never);
    const query = jest
      .fn()
      .mockImplementation(async (_, args) => [{ revision: args[3] }]);
    const store = new IntegraStore(
      { query, options: {}, driver: { escape: (s: string) => s } } as never,
      cipher,
    );
    const profile = await store.save(
      {
        ...input,
        company: id,
        tenantId: auth.activeTenantId,
        env: 'test',
        operatorId: auth.authUserId,
        certificateUntil: '2099-01-01',
        grantChecked: false,
        checkedAt: null,
        dctfUntil: null,
      },
      'new',
    );
    const encrypted = query.mock.calls[0][1][4];
    expect(encrypted).not.toContain(input.consumerSecret);
    query.mockResolvedValue([{ encrypted, revision: profile.revision }]);
    expect(await store.read(id, auth)).toEqual(profile);
    await expect(store.read(randomUUID(), auth)).rejects.toThrow();
    await expect(store.read(id, live)).rejects.toThrow();
  });
});
