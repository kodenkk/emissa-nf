import { Decimal } from '@/shared/types/money';

/** Prices exclude IBS/CBS. Tax on the invoice, before credits or settlement. */
export function individualTax(base: Decimal, year: number, reduction: number) {
  if (![2026, 2027].includes(year) || base.isNegative() || !base.isFinite())
    throw new RangeError('Base ou exercício fiscal não suportado');
  const component = (rate: string) => {
    const effective = new Decimal(rate).times(100 - reduction).div(100);
    return {
      base: base.toFixed(2),
      rate,
      reductionRate: String(reduction),
      effectiveRate: effective.toFixed(4),
      amount: base.times(effective).div(100).toFixed(2, Decimal.ROUND_HALF_UP),
    };
  };
  // LC 214/2025 arts. 343–348, Resolução do Senado 61/2026 art. 1.
  const ibsState = component(year === 2026 ? '0.10' : '0.05');
  const ibsCity = component(year === 2026 ? '0.00' : '0.05');
  const ibsTotal = {
    ...component('0.10'),
    amount: new Decimal(ibsState.amount).plus(ibsCity.amount).toFixed(2),
  };
  const cbs = component(year === 2026 ? '0.90' : '10.40');
  return { ibsState, ibsCity, ibsTotal, cbs };
}
