import { Decimal } from '@/shared/types/money';
import { FiscalValidationError } from '@/shared/fiscal/fiscal-validation-error';
import { individualTax } from '@/modules/fiscal-core/domain/individual-tax';
import type { NfeItemTaxInput } from './nfe-input';
import type { NfeDraft } from './nfe-draft';
import { centsToString, toCents, type NfeItemAmounts } from './totals';

function invalid(message: string): never {
  throw new FiscalValidationError([
    { field: 'items.tax', code: 'invalid_option', message },
  ]);
}

export function ruralTax(
  item: { cfop: string; tax?: NfeItemTaxInput },
  a: NfeItemAmounts,
  year: number,
) {
  const tax = item.tax;
  if (
    item.cfop !== '5101' ||
    !tax?.regularIndividual ||
    (tax.origin ?? 0) !== 0 ||
    Object.keys(tax).some(
      (k) =>
        !['regularIndividual', 'icmsRate', 'classCode', 'origin'].includes(k) &&
        tax[k as keyof NfeItemTaxInput] != null,
    ) ||
    !(year === 2026 || year === 2027) ||
    !['000001', '200036'].includes(tax.classCode ?? '') ||
    typeof tax.icmsRate !== 'number' ||
    !(tax.icmsRate > 0 && tax.icmsRate < 100)
  )
    invalid(
      'Informe CFOP 5101, produção nacional própria, ICMS integral (CST 00), classe 000001 ou 200036 e regime regular de 2026 ou 2027. Não informe CSOSN.',
    );
  const base = new Decimal(
    centsToString(a.vProd - a.vDesc + a.vFrete + a.vSeg + a.vOutro),
  );
  if (!base.gt(0)) invalid('A base de ICMS deve ser positiva.');
  const icms = {
    base: base.toFixed(2),
    rate: tax.icmsRate.toFixed(4),
    amount: base.times(tax.icmsRate).div(100).toFixed(2, Decimal.ROUND_HALF_UP),
  };
  const rtc = individualTax(
    base.minus(icms.amount),
    year,
    tax.classCode === '200036' ? 60 : 0,
  );
  const extra =
    year === 2026 ? 0 : toCents(rtc.ibsTotal.amount) + toCents(rtc.cbs.amount);
  return {
    year,
    icms,
    classCode: tax.classCode!,
    ...rtc,
    extra,
    vItem: centsToString(toCents(base) + extra),
  };
}
export type RuralTax = ReturnType<typeof ruralTax>;

export function ruralTotals(items: RuralTax[]) {
  const sum = (field: (item: RuralTax) => string) =>
    centsToString(items.reduce((v, i) => v + toCents(field(i)), 0));
  return {
    icmsBase: sum((i) => i.icms.base),
    icms: sum((i) => i.icms.amount),
    base: sum((i) => i.cbs.base),
    ibsState: sum((i) => i.ibsState.amount),
    ibsCity: sum((i) => i.ibsCity.amount),
    ibsTotal: sum((i) => i.ibsTotal.amount),
    cbs: sum((i) => i.cbs.amount),
    vNFTot: sum((i) => i.vItem),
  };
}

export function ruralDraft(
  draft: NfeDraft,
  input: { cfop: string; tax?: NfeItemTaxInput; vTotTrib?: number }[],
  year: number,
): NfeDraft {
  if (
    draft.model !== 55 ||
    draft.idDest !== 1 ||
    draft.issuer.crt !== 3 ||
    !draft.issuer.rural
  )
    invalid(
      'Emissão rural limitada à NF-e interna de produtor com CNPJ, IE e CRT 3.',
    );
  return {
    ...draft,
    items: draft.items.map((item, index) => {
      const source = input[index];
      const rural = ruralTax(source, item.amounts, year);
      return {
        ...item,
        tax: { origin: 0, csosn: '', pisCst: '08', cofinsCst: '08' },
        calc: {
          rural,
          approximateTaxes: null,
          vTotTrib: source.vTotTrib?.toFixed(2) ?? null,
          pCredSN: null,
          vCredICMSSN: null,
          icms500: null,
        },
      };
    }),
  };
}
