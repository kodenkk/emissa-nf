import { BadRequestException, ConflictException } from '@nestjs/common';
import { isISO8601, isUUID } from 'class-validator';
import type { IssuerKind } from './company';
import { parseCustomerTaxId } from '@/shared/tax-id';
import {
  checkSettings,
  checkPayment,
  moneyFields,
  type FiscalFields,
} from './tax-settings';

export const types = [
  'contact',
  'service',
  'property',
  'contract',
  'farm',
  'product',
  'income',
  'expense',
  'task',
  'tax',
  'adjustment',
] as const;
type Kind = (typeof types)[number];
export type Entry = FiscalFields & {
  kind: Kind;
  name: string;
  note?: string;
  reference?: string;
  amount?: number;
  date?: string;
  end?: string;
  paidOn?: string;
  dueDay?: number;
  parentId?: string;
  contactId?: string;
  documentId?: string;
  period?: string;
  done?: boolean;
  quantity?: string;
  unit?: string;
};
export type StoredEntry = { id: string; version: number; details: Entry };

const specific: Record<Exclude<IssuerKind, 'company'>, Kind[]> = {
  pfae_services: ['service'],
  pfae_rental: ['property', 'contract'],
  prpf: ['farm', 'product'],
};
const fields: Record<Kind, string[]> = {
  tax: [],
  adjustment: [],
  contact: ['reference'],
  service: ['reference', 'amount'],
  property: ['reference'],
  contract: ['amount', 'date', 'end', 'dueDay', 'parentId', 'contactId'],
  farm: ['reference'],
  product: ['reference', 'unit', 'amount', 'parentId'],
  income: [
    'payer',
    'collector',
    'operationOn',
    'gross',
    'irrf',
    'retained',
    'rentExclusion',
    'date',
    'paidOn',
    'amount',
    'contactId',
    'parentId',
    'documentId',
    'period',
    'quantity',
    'unit',
  ],
  expense: [
    'documentId',
    'date',
    'paidOn',
    'amount',
    'contactId',
    'parentId',
    'reference',
    'deductible',
  ],
  task: ['date', 'done', 'amount'],
};
const invalid = (message: string): never => {
  throw new BadRequestException(message);
};
const conflict = (message: string): never => {
  throw new ConflictException(message);
};

export function validateEntry(
  issuer: IssuerKind,
  raw: unknown,
  id: string,
  rows: StoredEntry[],
): Entry {
  if (
    !raw ||
    typeof raw !== 'object' ||
    Array.isArray(raw) ||
    issuer === 'company'
  )
    return invalid('Cadastro incompatível.');
  const input = { ...raw } as Entry;
  const k = input.kind;
  if (k === 'tax' || k === 'adjustment') return checkSettings(input, id, rows);
  if (
    !types.includes(k) ||
    !['contact', 'income', 'expense', 'task', ...specific[issuer]].includes(k)
  )
    return invalid('Tipo incompatível com a atividade.');
  if (typeof input.documentId === 'string')
    input.documentId = input.documentId.toLowerCase();
  validateFields(input);
  checkPayment(input, issuer);
  validateDates(input);
  validateReference(input);
  validateUnits(input, issuer);
  validateRelations(input, id, rows, issuer);
  validateConflicts(input, id, rows);
  return input;
}
function validateRelations(
  input: Entry,
  id: string,
  rows: StoredEntry[],
  issuer: Exclude<IssuerKind, 'company'>,
) {
  const k = input.kind;
  for (const field of [input.parentId, input.contactId, input.documentId]) {
    if (field !== undefined && !isUUID(field)) invalid('Vínculo inválido.');
  }
  const parent = rows.find((row) => row.id === input.parentId);
  validateParent(input, issuer, parent?.details);
  validateContacts(input, rows);
  if (input.period || (k === 'income' && parent?.details.kind === 'contract'))
    validateRent(input, id, rows, parent?.details);
}
function validateIdentity(input: Entry, id: string, rows: StoredEntry[]) {
  const k = input.kind;
  const previous = rows.find((row) => row.id === id)?.details;
  if (
    previous &&
    (previous.kind !== k ||
      (previous.documentId && previous.documentId !== input.documentId))
  )
    return conflict('Tipo ou vínculo fiscal não pode ser alterado.');
}
function validateFields(input: Entry) {
  const k = input.kind;
  for (const [key, value] of Object.entries(input)) {
    if (!['kind', 'name', 'note', ...fields[k]].includes(key))
      return invalid('Campo inesperado.');
    validateValue(key, value);
  }
  if (!input.name) invalid('Informe o nome ou a descrição.');
  if (['income', 'expense', 'contract'].includes(k) && !input.amount)
    invalid('Informe o valor em centavos.');
  if (['income', 'expense', 'contract', 'task'].includes(k) && !input.date)
    invalid('Informe a data.');
}
function validateValue(key: string, value: unknown) {
  if (['amount', 'dueDay'].includes(key) || moneyFields.has(key)) {
    if (
      !Number.isSafeInteger(value) ||
      Number(value) < 1 ||
      Number(value) > (key === 'dueDay' ? 31 : 99999999999999)
    )
      invalid('Valor ou dia inválido.');
  } else if (['done', 'deductible'].includes(key)) {
    if (typeof value !== 'boolean') invalid('Situação inválida.');
  } else validateText(key, value);
}
function validateText(key: string, value: unknown) {
  if (
    typeof value !== 'string' ||
    !value.trim() ||
    value !== value.trim() ||
    value.length > (key === 'note' ? 500 : 140) ||
    Array.from(value).some((c) => c.charCodeAt(0) < 32)
  ) {
    invalid('Texto inválido.');
  }
}
function validateDates(input: Entry) {
  for (const date of [input.date, input.paidOn, input.end]) {
    if (
      date !== undefined &&
      (!/^20\d\d-\d{2}-\d{2}$/.test(date) || !isISO8601(date, { strict: true }))
    )
      invalid('Data inválida.');
  }
  if (
    input.paidOn &&
    input.paidOn >
      new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' })
  )
    invalid('Data de pagamento futura.');
  if (input.end && input.date && input.end < input.date)
    invalid('A data de encerramento antecede o início.');
}
function validateReference(input: Entry) {
  const k = input.kind;
  if (!input.reference) return;
  if (k === 'contact') {
    const taxId = parseCustomerTaxId(input.reference);
    if (!taxId) return invalid('CPF ou CNPJ inválido.');
    input.reference = taxId.value;
  }
  if (k === 'property' && !/^[A-Z0-9]{8}$/.test(input.reference))
    invalid('Confira o CIB.');
  if (k === 'service' && !/^\d{6}$/.test(input.reference))
    invalid('Confira o código nacional.');
  if (k === 'product' && !/^\d{8}$/.test(input.reference))
    invalid('Confira o NCM.');
}
function validateUnits(input: Entry, issuer: IssuerKind) {
  if (input.unit && (issuer !== 'prpf' || input.unit.length > 6))
    invalid('Unidade inválida.');
  if (
    input.quantity &&
    (issuer !== 'prpf' ||
      !/^\d{1,10}(\.\d{1,4})?$/.test(input.quantity) ||
      Number(input.quantity) <= 0 ||
      !input.unit)
  )
    invalid('Quantidade ou unidade inválida.');
}
function validateParent(
  input: Entry,
  issuer: Exclude<IssuerKind, 'company'>,
  parent?: Entry,
) {
  const k = input.kind;
  if (
    input.parentId &&
    (!parent ||
      !specific[issuer].includes(parent.kind) ||
      (k === 'product' && parent.kind !== 'farm') ||
      (k === 'contract' && parent.kind !== 'property'))
  )
    invalid('Vínculo incompatível.');
}
function validateContacts(input: Entry, rows: StoredEntry[]) {
  const k = input.kind;
  if (
    input.contactId &&
    !rows.some(
      (row) => row.id === input.contactId && row.details.kind === 'contact',
    )
  )
    invalid('Contato inválido.');
  if (
    k === 'contract' &&
    (!input.parentId || !input.contactId || !input.dueDay)
  )
    invalid('Informe imóvel, locatário e vencimento.');
}
function validateRent(
  input: Entry,
  id: string,
  rows: StoredEntry[],
  parent?: Entry,
) {
  if (
    !input.period ||
    !/^20\d\d-(0[1-9]|1[0-2])$/.test(input.period) ||
    parent?.kind !== 'contract' ||
    input.period < parent.date!.slice(0, 7) ||
    (parent.end && input.period > parent.end.slice(0, 7))
  )
    return invalid('Competência fora do contrato.');
  if (
    rows.some(
      (r) =>
        r.id !== id &&
        r.details.parentId === input.parentId &&
        r.details.period === input.period,
    )
  )
    conflict('O aluguel desta competência já foi lançado.');
}
function validateConflicts(input: Entry, id: string, rows: StoredEntry[]) {
  validateIdentity(input, id, rows);
  const k = input.kind;
  if (
    k === 'contract' &&
    rows.some(
      (r) =>
        r.details.parentId === id &&
        r.details.period &&
        (r.details.period < input.date!.slice(0, 7) ||
          (input.end && r.details.period > input.end.slice(0, 7))),
    )
  )
    conflict('Há aluguéis fora das novas datas.');
  if (
    input.documentId &&
    rows.some((r) => r.id !== id && r.details.documentId === input.documentId)
  )
    conflict('Esta nota já está vinculada a um lançamento.');
  if (
    k === 'contact' &&
    input.reference &&
    rows.some(
      (r) =>
        r.id !== id &&
        r.details.kind === 'contact' &&
        r.details.reference === input.reference,
    )
  )
    conflict('Documento já cadastrado.');
}
