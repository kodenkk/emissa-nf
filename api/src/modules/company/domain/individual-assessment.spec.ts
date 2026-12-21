import { randomUUID } from 'node:crypto';
import {
  assess,
  incomeTax2026,
  insurance2026,
  rural2026,
  type Ledger,
} from './individual-assessment';
import { validateEntry, type Entry } from './individual-record';

const stored = (details: Entry) => ({ id: randomUUID(), version: 1, details });
const receipt = (extra: Partial<Entry> = {}): Entry => ({
  kind: 'income',
  date: '2026-02-02',
  paidOn: '2026-03-10',
  payer: 'pf',
  amount: 600000,
  name: 'Venda',
  ...extra,
});
const tax = (extra: Partial<Entry> = {}): Entry => ({
  kind: 'tax',
  name: 'tax',
  period: '2026',
  ...extra,
});
const ledger = (kind: Ledger['kind'], ...items: Entry[]): Ledger => ({
  kind,
  records: items.map(stored),
});
function report(...ledgers: Ledger[]) {
  const value = assess(2026, ledgers);
  if (!value.supported) throw Error();
  return value;
}
describe('IRPF 2026', () => {
  it('matches Receita examples with legal or simplified deductions and gross-based reduction', () => {
    expect(incomeTax2026(500000, 0).tax).toBe(0);
    expect(incomeTax2026(600000, 64960)).toMatchObject({
      base: 535040,
      before: 56263,
      reduction: 17975,
      tax: 38288,
      usesSimple: false,
    });
    expect(incomeTax2026(760720, 0)).toMatchObject({
      base: 700000,
      reduction: 0,
      tax: 101627,
      usesSimple: true,
    });
    expect(incomeTax2026(6000000, 0, true).tax).toBe(0);
    expect(incomeTax2026(10000000, 0, true)).toMatchObject({
      deduction: 1764000,
      reduction: 0,
      tax: 1174434, // R$ 82.360,00 × 27,5% − R$ 10.904,66
    });
    expect(assess(2027, []).supported).toBe(false);
  });
  it('combines PF/foreign for monthly IR, PJ only in annual and counts actual credits', () => {
    const { months, annual } = report(
      ledger(
        'pfae_services',
        receipt({ amount: 300000 }),
        receipt({ payer: 'pj', amount: 500000, irrf: 10000, retained: 55000 }),
        receipt({ paidOn: undefined }),
        receipt({ payer: 'excluded' }),
        {
          kind: 'adjustment',
          name: 'adjustment',
          period: '2026-03',
          pension: 64960,
          carnePaid: 38288,
        },
      ),
      ledger(
        'pfae_rental',
        receipt({ payer: 'foreign', amount: 320000, rentExclusion: 20000 }),
      ),
    );
    expect(months[1].cl.income).toBe(0);
    expect(months[2]).toMatchObject({
      cl: { income: 600000, tax: 38288 },
      outstanding: 0,
      inss: { own: 60000, retained: 55000 },
    });
    expect(annual).toMatchObject({
      income: 1100000,
      credits: 48288,
      balance: -48288,
      excluded: 1,
    });
  });
  it('carries Livro Caixa only within the year and leaves ordinary expenses out', () => {
    const cost: Entry = {
      kind: 'expense',
      date: '2026-01-01',
      paidOn: '2026-01-01',
      amount: 80000,
      deductible: true,
      name: 'Custeio',
    };
    const r = report(
      ledger('pfae_services', cost, { ...cost, deductible: false }, receipt()),
    );
    expect(r.months[0].excess).toBe(80000);
    expect(r.months[2]).toMatchObject({
      book: 80000,
      excess: 0,
      cl: { base: 520000 },
    });
  });
  it('carries a DARF under ten reais into the following month', () => {
    const r = report(
      ledger(
        'pfae_rental',
        receipt({ amount: 501000 }),
        receipt({ amount: 510000, paidOn: '2026-04-01' }),
      ),
    );
    expect(r.months[2].carry).toBeGreaterThan(0);
    expect(r.months[2].darf).toBe(0);
    expect(r.months[3].darf).toBe(r.months[3].cl.tax + r.months[2].carry);
  });
  it('uses sale date for rural contributions and receipt date for annual cash result', () => {
    const r = report(
      ledger(
        'prpf',
        tax({ loss: 50000 }),
        receipt({
          operationOn: '2026-04-01',
          paidOn: '2026-05-01',
          payer: 'pj',
        }),
        receipt({ operationOn: '2026-04-02', paidOn: undefined }),
        {
          kind: 'expense',
          name: 'Custeio',
          date: '2026-05-02',
          paidOn: '2026-05-03',
          amount: 120000,
          deductible: true,
        },
      ),
    );
    expect(r.months[3]).toMatchObject({
      own: { total: 9780 },
      buyer: { total: 9780 },
      cl: { income: 0 },
    });
    expect(r.months[4]).toMatchObject({
      rural: 600000,
      inss: { total: 0 },
      cl: { income: 0 },
    });
    expect(r.annual).toMatchObject({ actual: 480000, ruralResult: 430000 });
    expect(
      report(ledger('prpf', tax({ loss: 50000, method: 'limit' }), receipt()))
        .annual.ruralResult,
    ).toBe(120000);
  });
  it('flags missing source and dates, prevents silent aggregation of distinct taxpayers', () => {
    expect(
      report(ledger('pfae_rental', receipt({ payer: undefined }))).months[2]
        .unclassified,
    ).toBe(1);
    expect(
      report(ledger('prpf', receipt({ payer: undefined }))).months[2],
    ).toMatchObject({ undated: 1, unknownBuyer: 1 });
    const id = randomUUID();
    for (const d of [
      tax({ links: [id, id] }),
      tax({ carry: 1000 }),
      tax({ dependents: -1 }),
      receipt({ gross: 1 }),
      receipt({ operationOn: '2026-02-30' }),
      receipt({ rentExclusion: 10 }),
    ]) {
      expect(() =>
        validateEntry('pfae_services', d, randomUUID(), []),
      ).toThrow();
    }
    expect(() =>
      validateEntry('pfae_services', tax(), randomUUID(), [stored(tax())]),
    ).toThrow();
  });
});
describe('Social contributions', () => {
  it('limits INSS to available ceiling and separates withholding and minimum adjustments', () => {
    expect(insurance2026(900000, 0, 0, false).own).toBe(169511);
    expect(insurance2026(900000, 200000, 500000, false)).toMatchObject({
      own: 29511,
      retained: 22000,
    });
    expect(insurance2026(100000, 0, 0, true)).toMatchObject({
      own: 17831,
      complement: 0,
    });
    expect(insurance2026(0, 100000, 0, false)).toMatchObject({
      retained: 11000,
      complement: 12420,
    });
    expect(insurance2026(0, 0, 0, false).total).toBe(0);
  });
  it('changes rate in April only for ordinary producers', () => {
    expect(rural2026(1000000, '2026-03', 'general').total).toBe(15000);
    expect(rural2026(1000000, '2026-04', 'general')).toMatchObject({
      total: 16300,
      cp: 13200,
      rat: 1100,
      senar: 2000,
    });
    expect(rural2026(1000000, '2026-04', 'special').total).toBe(15000);
    expect(rural2026(1000000, '2026-04', 'payroll').total).toBe(2000);
  });
});
