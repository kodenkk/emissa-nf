import { randomUUID } from 'node:crypto';
import { BadRequestException, ConflictException } from '@nestjs/common';
import {
  validateEntry,
  type StoredEntry,
  type Entry,
} from './individual-record';

const stored = (details: Entry): StoredEntry => ({
  id: randomUUID(),
  version: 1,
  details,
});
const tenant = stored({ kind: 'contact', name: 'Ana' });
const home = stored({ kind: 'property', name: 'Sala' });
const lease = stored({
  kind: 'contract',
  name: 'Sala',
  amount: 230000,
  contactId: tenant.id,
  parentId: home.id,
  dueDay: 31,
  date: '2026-02-01',
  end: '2026-11-30',
});
const rent = stored({
  kind: 'income',
  name: 'Sala',
  parentId: lease.id,
  amount: 230000,
  date: '2026-02-28',
  period: '2026-02',
});
const rows = [tenant, home, lease, rent];

describe('individual record constraints', () => {
  it('checks profile and parent types', () => {
    expect(validateEntry('pfae_rental', lease.details, lease.id, rows)).toEqual(
      lease.details,
    );
    expect(() => validateEntry('prpf', lease.details, lease.id, rows)).toThrow(
      BadRequestException,
    );
    expect(() =>
      validateEntry('company', tenant.details, tenant.id, rows),
    ).toThrow();
    expect(() =>
      validateEntry(
        'pfae_rental',
        { ...lease.details, parentId: tenant.id },
        lease.id,
        rows,
      ),
    ).toThrow();
    expect(() =>
      validateEntry(
        'pfae_services',
        { kind: 'service', name: 'Consulta', reference: '12345' },
        randomUUID(),
        [],
      ),
    ).toThrow();
    expect(() =>
      validateEntry(
        'prpf',
        {
          kind: 'product',
          name: 'Arroz',
          reference: '12345678',
          parentId: home.id,
        },
        randomUUID(),
        rows,
      ),
    ).toThrow();
  });
  it('refuses duplicate months, invalid dates, missing references and invalid periods', () => {
    expect(() =>
      validateEntry('pfae_rental', rent.details, randomUUID(), rows),
    ).toThrow(ConflictException);
    for (const change of [
      { date: '2026-02-29' },
      { date: '01/03/2026' },
      { amount: 0 },
      { amount: 10.5 },
      { period: '2026-12' },
      { parentId: randomUUID() },
      { contactId: home.id },
      { other: true },
    ]) {
      expect(() =>
        validateEntry(
          'pfae_rental',
          { ...rent.details, ...change },
          rent.id,
          rows,
        ),
      ).toThrow(BadRequestException);
    }
    expect(() =>
      validateEntry(
        'pfae_rental',
        { ...lease.details, date: '2026-03-01' },
        lease.id,
        rows,
      ),
    ).toThrow(ConflictException);
  });
  it('can reconcile once, rejecting a second link or a substituted document', () => {
    const documentId = randomUUID();
    const linked = validateEntry(
      'pfae_rental',
      { ...rent.details, documentId },
      rent.id,
      rows,
    );
    const saved = [tenant, home, lease, { ...rent, details: linked }];
    expect(() =>
      validateEntry('pfae_rental', rent.details, rent.id, saved),
    ).toThrow(ConflictException);
    expect(() =>
      validateEntry(
        'pfae_rental',
        { ...linked, period: '2026-03', documentId: documentId.toUpperCase() },
        randomUUID(),
        saved,
      ),
    ).toThrow(ConflictException);
  });
  it('validates contact identifiers and the unit on rural sales', () => {
    expect(() =>
      validateEntry(
        'prpf',
        { ...tenant.details, reference: '00000000000' },
        tenant.id,
        rows,
      ),
    ).toThrow();
    const sale = {
      kind: 'income',
      name: 'Arroz',
      amount: 1234,
      date: '2026-06-14',
      quantity: '2.45',
    };
    expect(() => validateEntry('prpf', sale, randomUUID(), [])).toThrow();
    expect(
      validateEntry('prpf', { ...sale, unit: 'KG' }, randomUUID(), []),
    ).toMatchObject(sale);
    expect(() =>
      validateEntry('pfae_services', { ...sale, unit: 'KG' }, randomUUID(), []),
    ).toThrow();
  });
});
