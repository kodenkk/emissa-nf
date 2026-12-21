import Decimal from 'decimal.js';
import type { IssuerKind } from './company';
import type { Entry, StoredEntry } from './individual-record';
import type { FiscalFields } from './tax-settings';

type Profile = Exclude<IssuerKind, 'company'>;
export type Ledger = { kind: Profile; records: StoredEntry[] };
const positive = (v: number) => Math.max(0, v);
const part = (amount: number, rate: string) =>
  new Decimal(amount)
    .mul(rate)
    .toDecimalPlaces(0, Decimal.ROUND_HALF_UP)
    .toNumber();
const monthly = [
  [242880, 0],
  [282665, 18216],
  [375105, 39416],
  [466468, 67549],
  [Infinity, 90873],
];
const yearly = [
  [2914560, 0],
  [3391980, 218592],
  [4501260, 472991],
  [5597616, 810585],
  [Infinity, 1090466],
];
const rates = ['0', '0.075', '0.15', '0.225', '0.275'];
// Values are integer centavos. Reduction uses taxable income before personal deductions.
export function incomeTax2026(income: number, legal: number, annual = false) {
  const schedule = annual ? yearly : monthly;
  const simplified = annual ? Math.min(1764000, part(income, '0.2')) : 60720;
  const deduction = Math.min(income, Math.max(legal, simplified));
  const base = income - deduction;
  const tier = schedule.findIndex(([max]) => base <= max);
  const before = positive(part(base, rates[tier]) - schedule[tier][1]);
  const [threshold, end, full, offset] = annual
    ? [6000000, 8820000, 269415, 842973]
    : [500000, 735000, 31289, 97862];
  const relief =
    income <= threshold
      ? full
      : income >= end
        ? 0
        : positive(
            new Decimal(offset)
              .minus(new Decimal(income).mul(annual ? '0.095575' : '0.133145'))
              .toDecimalPlaces(0, Decimal.ROUND_HALF_UP)
              .toNumber(),
          );
  const reduction = Math.min(before, relief);
  return {
    income,
    base,
    legal,
    simplified,
    usesSimple: simplified > legal,
    deduction,
    before,
    reduction,
    tax: before - reduction,
  };
}
export function rural2026(
  base: number,
  period: string,
  regime: FiscalFields['regime'],
) {
  const updated = period >= '2026-04' && regime !== 'special';
  const cp =
    regime === 'payroll' ? 0 : part(base, updated ? '0.0132' : '0.012');
  const rat =
    regime === 'payroll' ? 0 : part(base, updated ? '0.0011' : '0.001');
  const senar = part(base, '0.002');
  return { base, cp, rat, senar, total: cp + rat + senar };
}
export function insurance2026(
  personal: number,
  corporate: number,
  other: number,
  simple: boolean,
) {
  const min = 162100,
    cap = 847555;
  const available = positive(cap - other);
  const companyBase = Math.min(available, corporate);
  const base = Math.min(available - companyBase, personal);
  const shortfall =
    personal + corporate ? positive(min - other - base - companyBase) : 0;
  const separate = simple && !!personal && !corporate && !other;
  const retained = part(companyBase, '0.11');
  const own = separate ? part(min, '0.11') : part(base, '0.20');
  const complement = separate ? 0 : part(shortfall, '0.20');
  return {
    base: separate ? min : base,
    companyBase,
    retained,
    own,
    complement,
    total: retained + own + complement,
  };
}
function monthBucket(period: string) {
  return {
    period,
    service: 0,
    rent: 0,
    rural: 0,
    cashExpenses: 0,
    ruralExpenses: 0,
    carne: 0,
    ownBase: 0,
    companyBase: 0,
    irrf: 0,
    retained: 0,
    ownSales: 0,
    buyerSales: 0,
    unclassified: 0,
    undated: 0,
    unknownBuyer: 0,
    excluded: 0,
  };
}
type Bucket = ReturnType<typeof monthBucket>;
function classify(d: Entry, details: Map<string, Entry>) {
  if (d.payer) return d.payer;
  const contact = d.contactId ?? details.get(d.parentId ?? '')?.contactId;
  const document = details.get(contact ?? '')?.reference;
  if (!document) return undefined;
  return document.length === 11
    ? 'pf'
    : document.length === 14
      ? 'pj'
      : undefined;
}
function sale(d: Entry, month: Bucket, source: Entry['payer'], gross: number) {
  const who =
    d.collector ??
    (source === 'pj' ? 'buyer' : source === 'pf' ? 'own' : undefined);
  if (!who) month.unknownBuyer++;
  else if (who === 'buyer') month.buyerSales += gross;
  else month.ownSales += gross;
}
function received(
  month: Bucket,
  kind: Profile,
  d: Entry,
  payer: Entry['payer'],
  gross: number,
) {
  month.irrf += d.irrf ?? 0;
  month.retained += d.retained ?? 0;
  if (kind === 'prpf') {
    month.rural += gross;
    return;
  }
  const net = gross - (d.rentExclusion ?? 0);
  if (kind === 'pfae_rental') month.rent += net;
  else month.service += net;
  if (!payer) month.unclassified++;
  else if (payer !== 'pj') month.carne += net;
}
function lookupMonth(byPeriod: Map<string, Bucket>, date?: string) {
  return date ? byPeriod.get(date.slice(0, 7)) : undefined;
}
function collectIncome(
  byPeriod: Map<string, Bucket>,
  kind: Profile,
  d: Entry,
  payer: Entry['payer'],
) {
  const paid = lookupMonth(byPeriod, d.paidOn);
  if (payer === 'excluded') {
    if (paid) paid.excluded++;
    return;
  }
  const gross = d.gross ?? d.amount!;
  if (paid) received(paid, kind, d, payer, gross);
  if (kind === 'pfae_rental') return;
  const event = lookupMonth(byPeriod, d.operationOn ?? d.paidOn);
  if (kind === 'prpf') {
    collectSale(byPeriod, event, d, payer, gross);
    return;
  }
  if (event) credit(event, paid, payer, gross);
}
function collectSale(
  byPeriod: Map<string, Bucket>,
  event: Bucket | undefined,
  d: Entry,
  payer: Entry['payer'],
  gross: number,
) {
  if (!event) {
    if (!d.operationOn && !d.paidOn) {
      const due = byPeriod.get(d.date!.slice(0, 7));
      if (due) due.undated++;
    }
    return;
  }
  if (!d.operationOn) event.undated++;
  sale(d, event, payer, gross);
}
function credit(
  event: Bucket,
  paid: Bucket | undefined,
  payer: Entry['payer'],
  gross: number,
) {
  if (payer === 'pj') event.companyBase += gross;
  else if (payer) event.ownBase += gross;
  else if (event !== paid) event.unclassified++;
}
function collect(byPeriod: Map<string, Bucket>, { kind, records }: Ledger) {
  const details = new Map(records.map((row) => [row.id, row.details]));
  for (const d of details.values()) {
    if (d.kind === 'income')
      collectIncome(byPeriod, kind, d, classify(d, details));
    if (d.kind !== 'expense' || !d.deductible || !d.paidOn) continue;
    const paid = byPeriod.get(d.paidOn.slice(0, 7));
    if (!paid) continue;
    if (kind === 'prpf') paid.ruralExpenses += d.amount!;
    if (kind === 'pfae_services') paid.cashExpenses += d.amount!;
  }
}
function contributions(m: Bucket, cfg: FiscalFields, adj: FiscalFields) {
  const individual = m.ownBase + (adj.ruralBase ?? 0);
  const simple = cfg.plan === 'simple';
  const incompatible =
    simple && !!(m.companyBase || adj.otherBase || adj.ruralBase);
  const inss = insurance2026(
    individual,
    m.companyBase,
    adj.otherBase ?? 0,
    simple,
  );
  const own = rural2026(m.ownSales, m.period, cfg.regime);
  const buyer = rural2026(m.buyerSales, m.period, cfg.regime);
  return { inss, incompatible, own, buyer };
}
function calculateMonths(
  buckets: Bucket[],
  cfg: FiscalFields,
  records: StoredEntry[],
) {
  let excess = 0,
    carry = cfg.carry ?? 0;
  return buckets.map((m) => {
    const adj: FiscalFields =
      records.find(
        (r) => r.details.kind === 'adjustment' && r.details.period === m.period,
      )?.details ?? {};
    const book = Math.min(m.service, m.cashExpenses + excess);
    excess += m.cashExpenses - book;
    const deductions = (adj.pension ?? 0) + (adj.alimony ?? 0);
    const cl = incomeTax2026(
      m.carne,
      book + deductions + (cfg.dependents ?? 0) * 18959,
    );
    const brought = carry;
    const payable = cl.tax + brought;
    carry = payable < 1000 ? payable : 0;
    const paid = adj.carnePaid ?? 0;
    const darf = payable - carry;
    return {
      ...m,
      plan: cfg.plan ?? 'standard',
      inssPaid: adj.inssPaid ?? 0,
      ruralBase: adj.ruralBase ?? 0,
      ruralPaid: adj.ruralPaid ?? 0,
      ...contributions(m, cfg, adj),
      cl,
      book,
      excess,
      deductions,
      brought,
      carry,
      darf,
      paid,
      outstanding: positive(darf - paid),
    };
  });
}
export function assess(year: number, ledgers: Ledger[]) {
  if (year !== 2026) return { supported: false as const, year };
  const records = ledgers[0].records;
  const settings = records.find(
    (r) => r.details.kind === 'tax' && r.details.period === String(year),
  );
  const cfg: FiscalFields = settings?.details ?? {};
  const buckets = Array.from({ length: 12 }, (_, i) =>
    monthBucket(year + '-' + String(i + 1).padStart(2, '0')),
  );
  const index = new Map(buckets.map((m) => [m.period, m]));
  for (const ledger of ledgers) collect(index, ledger);
  const months = calculateMonths(buckets, cfg, records);
  const profiles = ledgers.map((l) => l.kind);
  const annual = calculateAnnual(months, cfg);
  return {
    supported: true as const,
    year,
    configured: !!settings,
    profiles,
    months,
    annual,
  };
}
function calculateAnnual(
  months: ReturnType<typeof calculateMonths>,
  cfg: FiscalFields,
) {
  const sum = (key: keyof Bucket | 'book' | 'deductions' | 'paid') =>
    months.reduce((acc, m) => acc + Number(m[key]), 0);
  const ruralIncome = sum('rural');
  const actual = ruralIncome - sum('ruralExpenses');
  const ruralResult =
    cfg.method === 'limit'
      ? part(ruralIncome, '0.20')
      : positive(actual - (cfg.loss ?? 0));
  const income =
    sum('service') + sum('rent') + ruralResult + (cfg.otherIncome ?? 0);
  const legal =
    sum('book') +
    sum('deductions') +
    sum('retained') +
    (cfg.dependents ?? 0) * 227508 +
    (cfg.deductions ?? 0);
  const annual = incomeTax2026(income, legal, true);
  const credits = sum('irrf') + sum('paid') + (cfg.otherTax ?? 0);
  const balance = annual.tax - credits;
  return {
    ...annual,
    credits,
    balance,
    annualPaid: cfg.annualPaid ?? 0,
    highIncome: income > 60000000,
    actual,
    ruralResult,
    ruralIncome,
    book: sum('book'),
    irrf: sum('irrf'),
    carnePaid: sum('paid'),
    excluded: sum('excluded'),
    unclassified: sum('unclassified'),
  };
}
