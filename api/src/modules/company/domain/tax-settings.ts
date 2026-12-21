import { BadRequestException, ConflictException } from '@nestjs/common';
import { isUUID, isISO8601 } from 'class-validator';
import type { Entry, StoredEntry } from './individual-record';
import type { IssuerKind } from './company';

export type FiscalFields = {
  payer?: 'pf' | 'pj' | 'foreign' | 'excluded';
  collector?: 'own' | 'buyer';
  gross?: number;
  irrf?: number;
  retained?: number;
  rentExclusion?: number;
  operationOn?: string;
  deductible?: boolean;
  links?: string[];
  plan?: 'standard' | 'simple';
  regime?: 'general' | 'special' | 'payroll';
  method?: 'actual' | 'limit';
  dependents?: number;
  loss?: number;
  deductions?: number;
  otherIncome?: number;
  annualPaid?: number;
  otherTax?: number;
  carry?: number;
  otherBase?: number;
  ruralBase?: number;
  pension?: number;
  alimony?: number;
  carnePaid?: number;
  inssPaid?: number;
  ruralPaid?: number;
};
const annual = [
  'links',
  'plan',
  'regime',
  'method',
  'dependents',
  'loss',
  'deductions',
  'otherIncome',
  'annualPaid',
  'otherTax',
  'carry',
];
const monthly = [
  'otherBase',
  'ruralBase',
  'pension',
  'alimony',
  'carnePaid',
  'inssPaid',
  'ruralPaid',
];
export const moneyFields = new Set([
  'gross',
  'irrf',
  'retained',
  'rentExclusion',
  'loss',
  'deductions',
  'otherIncome',
  'annualPaid',
  'otherTax',
  'carry',
  ...monthly,
]);
const invalid = (): never => {
  throw new BadRequestException('Dados tributários inválidos.');
};
const choice = (value: unknown, options: string[]) => {
  if (
    value !== undefined &&
    (typeof value !== 'string' || !options.includes(value))
  )
    invalid();
};
export function checkSettings(input: Entry, id: string, rows: StoredEntry[]) {
  const yearly = input.kind === 'tax';
  const allowed = yearly ? annual : monthly;
  if (
    input.name !== input.kind ||
    typeof input.period !== 'string' ||
    !(yearly ? /^20\d{2}$/ : /^20\d{2}-(0[1-9]|1[0-2])$/).test(input.period)
  )
    invalid();
  checkFields(input, allowed);
  checkChoices(input);
  checkLinks(input.links);
  checkExisting(input, id, rows);
  return input;
}
function checkFields(input: Entry, allowed: string[]) {
  for (const [key, value] of Object.entries(input)) {
    if (['kind', 'name', 'period'].includes(key)) continue;
    if (!allowed.includes(key)) invalid();
    if (moneyFields.has(key) || key === 'dependents') {
      checkNumber(key, value);
    } else if (key !== 'links' && typeof value !== 'string') invalid();
  }
}
function checkNumber(key: string, value: unknown) {
  const max =
    key === 'dependents' ? 100 : key === 'carry' ? 999 : 99999999999999;
  if (!Number.isSafeInteger(value) || Number(value) < 0 || Number(value) > max)
    invalid();
}
function checkChoices(input: Entry) {
  choice(input.plan, ['standard', 'simple']);
  choice(input.regime, ['general', 'special', 'payroll']);
  choice(input.method, ['actual', 'limit']);
}
function checkLinks(links: string[] | undefined) {
  if (
    links !== undefined &&
    (!Array.isArray(links) ||
      links.length > 12 ||
      links.some(
        (x) => typeof x !== 'string' || !isUUID(x) || x !== x.toLowerCase(),
      ) ||
      new Set(links).size !== links.length)
  )
    invalid();
}
function checkExisting(input: Entry, id: string, rows: StoredEntry[]) {
  if (
    rows.some((row) =>
      row.id === id
        ? row.details.kind !== input.kind || row.details.period !== input.period
        : row.details.kind === input.kind &&
          row.details.period === input.period,
    )
  )
    throw new ConflictException('Configuração já cadastrada neste período.');
}
export function checkPayment(input: Entry, issuer: IssuerKind) {
  if (
    input.deductible !== undefined &&
    (issuer === 'pfae_rental' || typeof input.deductible !== 'boolean')
  )
    invalid();
  if (input.kind !== 'income') return;
  choice(input.payer, ['pf', 'pj', 'foreign', 'excluded']);
  choice(input.collector, ['own', 'buyer']);
  checkAmounts(input);
  checkProfile(input, issuer);
  checkOperation(input, issuer);
}
function checkAmounts(input: Entry) {
  const gross = input.gross ?? input.amount!;
  if (
    gross < input.amount! ||
    (input.irrf ?? 0) + (input.retained ?? 0) + (input.rentExclusion ?? 0) >
      gross
  )
    invalid();
}
function checkProfile(input: Entry, issuer: IssuerKind) {
  if (
    (input.collector && issuer !== 'prpf') ||
    (input.retained && issuer !== 'pfae_services') ||
    (input.rentExclusion && issuer !== 'pfae_rental')
  )
    invalid();
}
function checkOperation(input: Entry, issuer: IssuerKind) {
  if (
    input.operationOn &&
    (issuer === 'pfae_rental' ||
      !/^20\d{2}-\d{2}-\d{2}$/.test(input.operationOn) ||
      !isISO8601(input.operationOn, { strict: true }))
  )
    invalid();
}
