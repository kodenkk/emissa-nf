import { individualTax } from '@/modules/fiscal-core/domain/individual-tax';
import { fiscalError, type FiscalError } from './fiscal-error';
import { moneyString, percentOf, toDecimal, Decimal } from './money';
import { err, ok, type Result } from './result';
import type { NormalizedInvoice } from './normalized-invoice';
import type { FiscalCalculationResult } from './fiscal-calculation-result';

export const isPfae = (invoice: NormalizedInvoice) =>
  invoice.company.issuerKind === 'pfae_services' ||
  invoice.company.issuerKind === 'pfae_rental';

const required = { status: 'REQUIRED' } as const;
const none = {
  status: 'NOT_APPLICABLE',
  reason: 'Operação declarada sem incidência ou retenção',
} as const;
const step = 'IndividualCalculation';
const rulesVersion = 'pf-2026.12.1';

export function individualCalculation(
  i: NormalizedInvoice,
): Result<FiscalCalculationResult, FiscalError> {
  const fail = (message: string) =>
    err(
      fiscalError({
        code: 'FISCAL_VALIDATION_FAILED',
        category: 'VALIDATION',
        step,
        message,
        details: { fields: ['service.fiscal'] },
        retryable: false,
      }),
    );
  const kind = i.company.issuerKind;
  const rental = kind === 'pfae_rental';
  const { code, fiscal: f, municipalityCode } = i.service;
  const year = Number(i.competenceDate.slice(0, 4));
  if (
    !isPfae(i) ||
    f?.regularIndividual !== true ||
    ![2026, 2027].includes(year)
  )
    return fail(
      'Confirme o regime regular de IBS/CBS sem retenções, com competência em 2026 ou 2027.',
    );
  if (
    !i.customer ||
    !i.customer.hasNationalAddress ||
    i.service.serviceProfileId ||
    i.deductionAmount
  )
    return fail(
      'Informe um tomador com CPF ou CNPJ e endereço nacional completo. Não use perfil empresarial ou dedução de ISS.',
    );
  if (!/^\d{7}$/.test(municipalityCode) || !/^\d{9}$/.test(f.nbsCode ?? ''))
    return fail(
      'Informe o município da operação e o código NBS de nove dígitos.',
    );
  const gross = toDecimal(i.grossAmount);
  const subtotal = gross.minus(i.discountAmount);
  if (!subtotal.gt(0)) return fail('O valor após descontos deve ser positivo.');
  let social = new Decimal(0);
  if (rental) {
    if (
      code !== '990301' ||
      !/^[0-9A-Z]{8}$/.test(f.propertyCib ?? '') ||
      !['110021000', '110022000'].includes(f.nbsCode!) ||
      f.issRate != null ||
      f.operationIndicator !== '020101' ||
      f.classCode !== '200027' ||
      f.cst !== '200'
    )
      return fail(
        'Locação comum exige 99.03.01, CIB, NBS residencial ou não residencial, indicador 020101 e classificação 200027, sem ISS.',
      );
    if (f.nbsCode === '110021000') {
      if (
        typeof f.socialDeduction !== 'number' ||
        !Number.isFinite(f.socialDeduction) ||
        f.socialDeduction < 0
      )
        return fail(
          'Informe o redutor social mensal disponível, atualizado e limitado ao valor legal do imóvel.',
        );
      social = Decimal.min(subtotal, f.socialDeduction);
    } else if (f.socialDeduction != null)
      return fail('O redutor social é exclusivo para locação residencial.');
  } else {
    if (
      !/^(0[1-9]|[1-3]\d|40)\d{4}$/.test(code) ||
      municipalityCode !== i.company.municipalityCode ||
      !/^[0-9]{6}$/.test(f.operationIndicator ?? '') ||
      !['000001', '200052', '200056'].includes(f.classCode ?? '') ||
      f.cst !== f.classCode?.slice(0, 3) ||
      f.propertyCib != null ||
      f.socialDeduction != null ||
      typeof f.issRate !== 'number' ||
      !(f.issRate >= 2 && f.issRate <= 5)
    )
      return fail(
        'Informe serviço local com ISS de 2% a 5%, NBS, indicador da operação e classe 000001, 200052 ou 200056. ISS fixo e retenções não são atendidos.',
      );
  }
  const iss = rental
    ? undefined
    : {
        base: moneyString(subtotal),
        rate: String(f.issRate),
        amount: moneyString(percentOf(subtotal, toDecimal(f.issRate!))),
      };
  const base = subtotal.minus(iss?.amount ?? 0).minus(social);
  const reduction = rental ? 70 : f.classCode === '000001' ? 0 : 30;
  const taxes = individualTax(base, year, reduction);
  const net =
    year === 2026
      ? subtotal
      : subtotal.plus(taxes.cbs.amount).plus(taxes.ibsTotal.amount);
  const legalReferences = [
    'LC 214/2025, arts. 12, 343 a 348',
    ...(year === 2027 ? ['Resolução SF 61/2026'] : []),
    ...(rental
      ? ['LC 214/2025, arts. 260 e 261']
      : ['LC 116/2003', ...(reduction ? ['LC 214/2025, art. 127'] : [])]),
  ];
  return ok({
    operationId: i.invoiceId,
    companyId: i.company.id,
    competenceDate: i.competenceDate,
    // For individual issuers the profile is the registration itself.
    taxRegime: 'OUTRO_REGIME',
    profileId: i.company.id,
    ...(rental
      ? {
          rental: {
            cib: f.propertyCib!,
            municipality: municipalityCode,
            socialDeduction: moneyString(social),
          },
        }
      : {}),
    classification: {
      serviceCode: code,
      municipalServiceCode: null,
      nbsCode: f.nbsCode!,
      cst: f.cst!,
      classCode: f.classCode!,
      operationIndicator: f.operationIndicator!,
      source: 'request_override',
      serviceProfileId: null,
      operationNature: 'SERVICE',
      iss: {
        taxation: rental ? null : 'NORMAL',
        rate: iss?.rate ?? null,
        withholdingDefault: false,
        incidenceMunicipalityCode: rental ? null : municipalityCode,
      },
      withholding: { policy: 'NONE_CONFIRMED', rates: {} },
      catalogVersions: {},
      catalogValidated: false,
      justification: 'Enquadramento informado pelo titular',
    },
    taxableAmounts: {
      gross: i.grossAmount,
      discount: i.discountAmount,
      ibsCbs: moneyString(base),
      ...(iss ? { iss: iss.base } : {}),
    },
    taxes: { ...taxes, ...(iss ? { iss } : {}) },
    withholdings: [],
    netReceivableAmount: moneyString(net),
    applicability: {
      strategy: kind!,
      customerRequired: true,
      iss: rental ? none : required,
      issWithheld: none,
      federalWithholding: none,
      cbs: required,
      ibs: required,
      specialTreatment: none,
      collectionWaived: year === 2026,
      rulesVersion,
      legalReferences,
    },
    collectionWaived: year === 2026,
    calculationSource: 'legacy+rtc',
    calculatorVersion: rulesVersion,
    catalogVersions: {},
    rulesVersion,
    legalReferences,
    warnings: [
      {
        step,
        code: 'PF_DECLARED',
        message:
          'Confira o enquadramento declarado. Valores da operação antes da apuração, sem IRPF ou contribuições previdenciárias.',
      },
    ],
    requiresReview: false,
    trace: [{ step, status: 'applied', durationMs: 0 }],
    calculationMemory: [
      { base: moneyString(base), reduction, social: moneyString(social) },
    ],
  });
}
