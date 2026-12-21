import { BadRequestException } from '@nestjs/common';
import { isISO8601 } from 'class-validator';
import Decimal from 'decimal.js';
import { bankDay } from './fiscal-calendar';

export const today = () =>
  new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });
export function validatePeriod(period: string) {
  if (typeof period !== 'string' || !/^2026-(0[1-9]|1[0-2])$/.test(period))
    throw new BadRequestException('Competência fora da apuração disponível.');
}
export function validateDate(date: string) {
  if (
    typeof date !== 'string' ||
    !/^20\d\d-\d\d-\d\d$/.test(date) ||
    !isISO8601(date, { strict: true })
  )
    throw new BadRequestException('Data inválida.');
}
export function nextMonth(period: string) {
  return new Date(Date.UTC(+period.slice(0, 4), +period.slice(5), 1))
    .toISOString()
    .slice(0, 7);
}
type Rates = Map<string, number>;
let cache: { asOf: string; until: number; value: Promise<Rates> } | undefined;

// SGS 4390 is monthly, in percent. Never include the incomplete current month.
export function selic(asOf: string): Promise<Rates> {
  if (cache && cache.asOf === asOf && cache.until > Date.now())
    return cache.value;
  const end = new Date(asOf.slice(0, 7) + '-01');
  end.setUTCDate(0);
  const url =
    'https://api.bcb.gov.br/dados/serie/bcdata.sgs.4390/dados?formato=json&dataInicial=01/01/2026&dataFinal=' +
    end.toISOString().slice(0, 10).split('-').reverse().join('/');
  const value = fetch(url, {
    signal: AbortSignal.timeout(5500),
    redirect: 'error',
  })
    .then(async (response) => {
      if (!response.ok) throw Error();
      const result: Rates = new Map();
      const data: unknown = await response.json();
      if (!Array.isArray(data)) throw Error();
      for (const item of data) {
        const parsed = /^\d{2}\/(0[1-9]|1[0-2])\/(20\d{2})$/.exec(item.data);
        if (!parsed || !/^\d{1,2}(\.\d+)?$/.test(item.valor)) continue;
        const key = parsed[2] + '-' + parsed[1];
        if (key < asOf.slice(0, 7)) result.set(key, Number(item.valor));
      }
      return result;
    })
    .catch(() => new Map<string, number>());
  cache = { value, asOf, until: Date.now() + 900000 };
  return value;
}
export function charges(
  principal: number,
  due: string,
  date: string,
  rates: Rates,
  gps = false,
) {
  validateDate(due);
  validateDate(date);
  if (!Number.isSafeInteger(principal) || principal < 0)
    throw new BadRequestException();
  const start = new Date(due);
  do {
    start.setUTCDate(start.getUTCDate() + 1);
  } while (!gps && !bankDay(start));
  const days = Math.max(0, 1 + (Date.parse(date) - start.getTime()) / 86400000);
  const fineRate = Math.min(2000, days * 33) / 100;
  const cents = (pct: number) =>
    new Decimal(principal)
      .mul(pct)
      .div(100)
      .toDecimalPlaces(0, Decimal.ROUND_HALF_UP)
      .toNumber();
  const fine = cents(fineRate);
  const series: { month: string; rate: number | null }[] = [];
  const month = date.slice(0, 7);
  let interestRate = new Decimal(month > due.slice(0, 7) ? 1 : 0);
  for (
    let key = nextMonth(due.slice(0, 7));
    key < month;
    key = nextMonth(key)
  ) {
    const rate = rates.get(key) ?? null;
    series.push({ month: key, rate });
    if (rate !== null) interestRate = interestRate.plus(rate);
  }
  const missing = principal > 0 && series.some((x) => x.rate === null);
  const interest = missing ? null : cents(interestRate.toNumber());
  return {
    principal,
    days,
    fineRate,
    fine,
    series,
    interestRate: missing ? null : interestRate.toNumber(),
    interest,
    total: interest === null ? null : principal + fine + interest,
  };
}
