import { randomUUID } from 'node:crypto';
import * as forge from 'node-forge';
import { assess, type Ledger } from '../domain/individual-assessment';
import { charges, nextMonth, selic } from './late-payment';
import { guidePdf, validNit } from './guide-pdf';
import { decodeData, IntegraContador, signDctf, pdf } from './integra-contador';
import { SettlementService, debts } from './settlement.service';
import type { AuthContext } from '@/modules/auth/auth-context';
import * as calendar from './fiscal-calendar';
import * as late from './late-payment';

const auth = {
  activeTenantId: randomUUID(),
  authUserId: randomUUID(),
  permissions: ['nfse.companies.manage'],
  executionEnvironment: 'live',
} as AuthContext;
const period = '2026-01';
const company = randomUUID();
const date = '2026-03-02';
function tax(
  kind: Ledger['kind'] = 'pfae_services',
  extras: object = {},
  annual: object = {},
) {
  const result = assess(2026, [
    {
      kind,
      records: [
        { kind: 'tax', period: '2026', name: 'tax', ...annual },
        {
          kind: 'income',
          payer: 'pf',
          paidOn: '2026-01-10',
          operationOn: '2026-01-10',
          amount: 1000000,
          collector: 'own',
          name: 'A',
        },
        {
          kind: 'adjustment',
          period,
          carnePaid: 2000,
          inssPaid: 3000,
          ruralPaid: 1000,
          name: 'adjustment',
          ...extras,
        },
      ].map((details, i) => ({
        id: String(i),
        details,
        version: 1,
      })) as Ledger['records'],
    },
  ]);
  if (!result.supported) throw Error();
  return result;
}
afterEach(() => jest.restoreAllMocks());
describe('payment charges', () => {
  it('uses calendar days from the next banking day for DARF, with a separate GPS start', () => {
    expect(charges(10000, '2026-02-27', date, new Map())).toMatchObject({
      days: 1,
      fine: 33,
      interest: 100,
      total: 10133,
    });
    expect(charges(10000, '2026-02-27', date, new Map(), true).days).toBe(3);
    expect(charges(10000, '2026-03-02', '2026-03-04', new Map())).toMatchObject(
      { days: 2, fine: 66, interest: 0 },
    );
    expect(charges(10000, date, date, new Map()).total).toBe(10000);
    expect(charges(10000, date, '2026-01-01', new Map()).total).toBe(10000);
    expect(() => charges(100, date, '2026-02-29', new Map())).toThrow();
  });
  it('caps fines, sums intervening rates once and never substitutes missing rates', () => {
    expect(nextMonth('2026-12')).toBe('2027-01');
    expect(
      charges(
        10000,
        '2026-01-15',
        '2026-04-06',
        new Map([
          ['2026-02', 1],
          ['2026-03', 1.21],
        ]),
      ),
    ).toMatchObject({ fine: 2000, interest: 321, total: 12321 });
    expect(charges(10000, '2026-01-15', '2026-04-06', new Map())).toMatchObject(
      { interest: null, total: null },
    );
  });
  it('omits the current month from SGS and caches the result', async () => {
    const fetch = jest.spyOn(global, 'fetch').mockResolvedValue(
      Response.json([
        { data: '01/01/2026', valor: '1.16' },
        { data: '01/02/2026', valor: '2.00' },
      ]),
    );
    const rates = await selic('2026-02-23');
    expect([...rates]).toEqual([['2026-01', 1.16]]);
    await selic('2026-02-23');
    expect(fetch).toHaveBeenCalledTimes(1);
  });
  it('excludes withheld and reported principal and chooses obligations by profile', () => {
    const service = tax();
    expect(debts(service, period)[0].principal).toBe(
      service.months[0].darf - 2000,
    );
    expect(debts(service, period)[1].principal).toBe(
      service.months[0].inss.own - 3000,
    );
    expect(debts(tax('pfae_rental'), period).map((d) => d.code)).toEqual([
      '0190',
      '0211',
    ]);
    const items = debts(tax('prpf', { ruralBase: 200000 }), period);
    expect(items.map((d) => d.code)).toEqual(['1287', 'DCTFWeb', '0211']);
    expect(items[1].principal).toBe(14000);
  });
  it('prints a manual GPS and rejects incorrect identifiers', async () => {
    const row = {
      period,
      code: '1007',
      date,
      due: date,
      kind: 'inss',
      ...charges(20000, date, date, new Map()),
    };
    expect(validNit('00000000000')).toBe(false);
    expect(() => guidePdf(row, {}, false)).toThrow();
    const file = await guidePdf(
      row,
      {
        identifier: '12345678900',
        name: 'Nome Fictício',
        phone: '6512345678',
        address: 'Rua Exemplo 12',
      },
      false,
    );
    expect(pdf(file)).toBe(file);
  });
});
function setup(kind: Ledger['kind'] = 'pfae_services', annual: object = {}) {
  const client = {
    quota: jest.fn().mockResolvedValue({ pdf: 'validated', total: 10000 }),
    carne: jest.fn(),
    xml: jest.fn().mockResolvedValue('reviewed'),
    sign: jest.fn().mockReturnValue('signed'),
    deliver: jest.fn().mockResolvedValue('0009988'),
    document: jest.fn(),
  };
  const api = {
    binding: jest
      .fn()
      .mockResolvedValue({ cpf: 'test', dctfUntil: '2099-12-31' }),
    connect: jest.fn().mockResolvedValue(client),
  };
  const query = jest.fn().mockResolvedValue([]);
  const service = new SettlementService(
    { assessment: async () => tax(kind, {}, annual) } as never,
    api as never,
    { query, options: {}, driver: { escape: (s: string) => s } } as never,
  );
  jest.spyOn(late, 'today').mockReturnValue(date);
  return { service, client, api, query };
}
describe('annual IRPF quota in the test environment', () => {
  const test = { ...auth, executionEnvironment: 'test' as const };
  // Synthetic date, deliberately not a published deadline.
  const due = '2027-05-20';
  const period = '2026-12';
  const kind = 'quota';
  it.each(['pfae_services', 'pfae_rental', 'prpf'] as const)(
    'generates the full 0211 sample for %s only with a balance and a date',
    async (profile) => {
      const settings = { otherIncome: 9000000 };
      const { service, api } = setup(profile, settings);
      api.binding.mockResolvedValue(null);
      jest.spyOn(late, 'selic').mockResolvedValue(new Map());
      const simulated = jest
        .spyOn(calendar, 'calendar')
        .mockImplementation(async (month) => ({
          partial: true,
          checkedAt: null,
          items:
            month === '2027-05'
              ? [
                  {
                    kind: 'quota' as const,
                    date: due,
                    official: false,
                    source: 'fixture',
                  },
                ]
              : calendar.forecasts(month),
        }));
      const row = async (day = due) =>
        (await service.preview(company, test, period, day)).items.find(
          (item) => item.kind === kind,
        )!;
      const input = { period, date: due, kind };
      const open = await row();
      expect(open).toMatchObject({ issue: 'open', due: null, result: null });
      expect(simulated).not.toHaveBeenCalledWith('2027-05');
      await expect(
        service.guide(company, test, {
          ...input,
          fingerprint: open.fingerprint,
        }),
      ).rejects.toThrow();
      jest.spyOn(late, 'today').mockReturnValue(due);
      const quota = await row();
      const principal = tax(profile, {}, settings).annual.balance;
      expect(principal).toBeGreaterThan(0);
      expect(quota).toMatchObject({
        code: '0211',
        period,
        principal,
        confirmed: false,
        issue: 'forecast',
        result: { total: principal },
      });
      const req = { ...input, fingerprint: quota.fingerprint };
      const result = await service.guide(company, test, req);
      expect(result.total).toBe(principal);
      expect(pdf(result.pdf)).toEqual(result.pdf);
      await expect(
        service.guide(company, test, { ...req, official: true }),
      ).rejects.toThrow();
      await expect(
        service.guide(company, test, { ...req, date: '2027-06-02' }),
      ).rejects.toThrow();
      const lateRow = await row('2027-06-02');
      expect(lateRow.result).toMatchObject({
        days: 13,
        fineRate: 4.29,
        interestRate: 1,
      });
      expect(api.connect).not.toHaveBeenCalled();
    },
  );
});
describe('issuance and submission', () => {
  const operator = {
    ...auth,
    executionEnvironment: 'test',
    contextType: 'tenant',
    principalType: 'tenant_member',
    sessionId: randomUUID(),
    role: 'admin',
  } as AuthContext;
  it.each(['prpf', 'pfae_rental', 'pfae_services'] as const)(
    'requires an explicit, current single-quota confirmation for %s',
    async (profile) => {
      const { service, api, client } = setup(profile, { otherIncome: 9000000 });
      const ctx = { ...operator, executionEnvironment: 'live' as const };
      const due = '2027-05-20',
        payment = '2027-06-02';
      jest.spyOn(late, 'today').mockReturnValue(payment);
      jest.spyOn(late, 'selic').mockResolvedValue(new Map());
      let confirmed = true;
      jest.spyOn(calendar, 'calendar').mockImplementation(async (month) => ({
        checkedAt: null,
        partial: false,
        items:
          month === '2027-05'
            ? [
                {
                  kind: 'quota' as const,
                  date: due,
                  official: true,
                  source: 'fixture',
                },
                {
                  kind: 'dirpf' as const,
                  date: due,
                  official: confirmed,
                  source: 'fixture',
                },
              ]
            : calendar.forecasts(month),
      }));
      const preview = async () =>
        service.preview(company, ctx, period, payment);
      const view = await preview();
      expect(view).not.toHaveProperty('binding');
      const row = view.items.find((i) => i.kind === 'quota')!;
      const req = {
        period,
        date: payment,
        kind: 'quota',
        fingerprint: row.fingerprint,
        official: true,
        singleQuota: true,
      };
      await expect(
        service.guide(company, ctx, { ...req, singleQuota: false }),
      ).rejects.toThrow();
      await expect(
        service.guide(company, { ...ctx, sessionId: '' }, req),
      ).rejects.toThrow();
      await expect(
        service.guide(company, ctx, { ...req, fingerprint: 'old' }),
      ).rejects.toThrow();
      confirmed = false;
      const unconfirmed = (await preview()).items.find(
        (i) => i.kind === 'quota',
      )!;
      await expect(
        service.guide(company, ctx, {
          ...req,
          fingerprint: unconfirmed.fingerprint,
        }),
      ).rejects.toThrow();
      confirmed = true;
      expect(api.connect).not.toHaveBeenCalled();
      client.quota.mockResolvedValue({
        pdf: 'validated',
        total: row.result!.total,
      });
      await expect(service.guide(company, ctx, req)).resolves.toEqual({
        pdf: 'validated',
        total: row.result!.total,
      });
      expect(client.quota).toHaveBeenCalledWith({
        year: '2026',
        date: payment,
        due,
        principal: row.principal,
        fine: row.result!.fine,
        interest: row.result!.interest,
        total: row.result!.total,
      });
      expect(client.carne).not.toHaveBeenCalled();
      expect(client.deliver).not.toHaveBeenCalled();
      api.binding.mockResolvedValue(null);
      const missing = (await preview()).items.find((i) => i.kind === 'quota')!;
      await expect(
        service.guide(company, ctx, {
          ...req,
          fingerprint: missing.fingerprint,
        }),
      ).rejects.toThrow();
      expect(api.connect).toHaveBeenCalledTimes(1);
    },
  );
  it.each(['prpf', 'pfae_services', 'pfae_rental'] as const)(
    'simulates both forms in isolation for %s',
    async (kind) => {
      const { service, query, api } = setup(kind);
      for (const form of ['DIRPF', 'DCTFWeb'] as const) {
        const input = { period, form, action: 'simulate-review' } as const;
        await expect(
          service.filing(
            company,
            { ...operator, executionEnvironment: 'live' },
            input,
          ),
        ).rejects.toThrow();
        await expect(
          service.filing(company, { ...operator, sessionId: undefined }, input),
        ).rejects.toThrow();
        const reviewed = await service.filing(company, operator, input);
        if (!('summary' in reviewed)) throw Error();
        expect(reviewed.summary).toContain(form);
        const send = {
          ...input,
          action: 'simulate-send',
          confirmation:
            'SIMULAR ' + form + ' ' + (form === 'DIRPF' ? '2026' : period),
          fingerprint: reviewed.fingerprint,
        } as const;
        await expect(
          service.filing(company, operator, { ...send, fingerprint: 'old' }),
        ).rejects.toThrow();
        await expect(
          service.filing(company, operator, { ...send, confirmation: '' }),
        ).rejects.toThrow();
        const saved = {
          receipt: 'TESTE-' + reviewed.fingerprint.slice(0, 20).toUpperCase(),
        };
        query
          .mockResolvedValueOnce([])
          .mockResolvedValueOnce([saved])
          .mockResolvedValueOnce([saved]);
        await expect(
          service.filing(company, operator, send),
        ).resolves.toMatchObject(saved);
        await expect(
          service.filing(company, operator, input),
        ).resolves.toMatchObject(saved);
      }
      expect(api.binding).not.toHaveBeenCalled();
      expect(api.connect).not.toHaveBeenCalled();
      expect(
        query.mock.calls.filter(([sql]) => sql.includes('INSERT')),
      ).toHaveLength(2);
    },
  );
  it('limits rural statements to simulation', async () => {
    const { service, api } = setup('prpf');
    api.binding.mockResolvedValue(null);
    jest.spyOn(calendar, 'calendar').mockResolvedValue({
      items: calendar.forecasts('2026-02'),
      checkedAt: null,
      partial: true,
    });
    for (const ctx of [operator, auth]) {
      const row = (
        await service.preview(company, ctx, period, date)
      ).items.find((i) => i.kind === 'rural')!;
      const request = service.guide(company, ctx, {
        period,
        date,
        kind: row.kind,
        fingerprint: row.fingerprint,
      });
      if (ctx === operator)
        expect((await request).pdf.startsWith('JVBER')).toBe(true);
      else await expect(request).rejects.toThrow();
    }
    expect(api.connect).not.toHaveBeenCalled();
  });
  it('recomputes a test guide and refuses obsolete totals or a test call to SERPRO', async () => {
    const { service, api } = setup();
    api.binding.mockResolvedValue(null);
    jest.spyOn(calendar, 'calendar').mockResolvedValue({
      items: calendar.forecasts('2026-02'),
      checkedAt: null,
      partial: true,
    });
    const test = { ...auth, executionEnvironment: 'test' as const };
    const row = (await service.preview(company, test, period, date)).items[0];
    const req = { period, date, kind: row.kind, fingerprint: row.fingerprint };
    expect(
      (await service.guide(company, test, req)).pdf.startsWith('JVBER'),
    ).toBe(true);
    await expect(
      service.guide(company, test, { ...req, date: '2026-03-03' }),
    ).rejects.toThrow();
    await expect(
      service.guide(company, test, { ...req, official: true }),
    ).rejects.toThrow();
    await expect(
      service.filing(company, test, { period, action: 'review' }),
    ).rejects.toThrow();
    expect(api.connect).not.toHaveBeenCalled();
  });
  it('requires the exact XML, typed consent and an atomic reservation before sending', async () => {
    const { service, query, client } = setup();
    const result = await service.filing(company, auth, {
      period,
      action: 'review',
    });
    const req = {
      period,
      action: 'send' as const,
      fingerprint: result.fingerprint,
      confirmation: 'TRANSMITIR ' + period,
    };
    await expect(
      service.filing(company, auth, { ...req, confirmation: 'no' }),
    ).rejects.toThrow();
    client.xml.mockResolvedValueOnce('changed');
    await expect(service.filing(company, auth, req)).rejects.toThrow();
    expect(client.sign).not.toHaveBeenCalled();
    await expect(service.filing(company, auth, req)).rejects.toThrow();
    expect(client.deliver).not.toHaveBeenCalled();
    query.mockResolvedValueOnce([]).mockResolvedValueOnce([{ period }]);
    expect(await service.filing(company, auth, req)).toEqual({
      receipt: '0009988',
    });
    expect(query.mock.calls.at(-1)?.[0]).toContain('UPDATE');
    expect(client.deliver).toHaveBeenCalledTimes(1);
  });
  it('leaves the lock in place on an uncertain response', async () => {
    const { service, query, client } = setup();
    const { fingerprint } = await service.filing(company, auth, {
      period,
      action: 'review',
    });
    query
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ period }])
      .mockResolvedValueOnce([{ receipt: null }]);
    client.deliver.mockRejectedValue(new Error('timeout'));
    const input = {
      action: 'send' as const,
      period,
      confirmation: 'TRANSMITIR ' + period,
      fingerprint,
    };
    await expect(service.filing(company, auth, input)).rejects.toThrow(
      'timeout',
    );
    await expect(service.filing(company, auth, input)).rejects.toThrow();
    expect(client.deliver).toHaveBeenCalledTimes(1);
    expect(query.mock.calls.some((call) => call[0].includes('UPDATE'))).toBe(
      false,
    );
  });
  it('fails closed for missing credentials and malformed documents', async () => {
    expect(
      await new IntegraContador({} as never).binding(company, auth),
    ).toBeNull();
    expect(() => pdf('xyz')).toThrow();
    expect(() =>
      decodeData({ status: 400, dados: '{}' }, 'CONSRECIBO32'),
    ).toThrow();
    expect(
      decodeData(
        { status: 200, dados: '{"NumeroRecibo":9876543210123456789}' },
        'TRANSDECLARACAO310',
      ).NumeroRecibo,
    ).toBe('9876543210123456789');
  });
  it('signs and verifies a single ConteudoDeclaracao with an ephemeral certificate', () => {
    const keys = forge.pki.rsa.generateKeyPair(2048);
    const leaf = forge.pki.createCertificate();
    leaf.publicKey = keys.publicKey;
    leaf.serialNumber = '01';
    leaf.sign(keys.privateKey, forge.md.sha256.create());
    const cert = {
      certPem: forge.pki.certificateToPem(leaf),
      keyPem: forge.pki.privateKeyToPem(keys.privateKey),
    } as never;
    const body =
      '<ConteudoDeclaracao Id="id_a"><Valor>40</Valor></ConteudoDeclaracao>';
    const signed = Buffer.from(
      signDctf('<DCTFWeb xmlns="urn:test">' + body + '</DCTFWeb>', cert),
      'base64',
    ).toString();
    expect(signed).toContain(body + '<Signature');
    const trial = body.replace('Id=', 'id=');
    const original = '<DCTFWeb>' + trial + '</DCTFWeb>';
    const local = Buffer.from(signDctf(original, cert), 'base64').toString();
    expect(local).toContain('#id_a');
    expect(local.replace(/<Signature\b[\s\S]*?<\/Signature>/, '')).toBe(
      original,
    );
    expect(() =>
      signDctf(original.replace('id=', 'Id="other" id='), cert),
    ).toThrow();
    expect(() => signDctf(original.replace('id=', 'value='), cert)).toThrow();
    expect(signed).toContain('#rsa-sha256');
    expect(() =>
      signDctf('<DCTFWeb>' + body + body + '</DCTFWeb>', cert),
    ).toThrow();
  });
});
