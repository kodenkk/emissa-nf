import { randomUUID } from 'node:crypto';
import {
  ConflictException,
  ForbiddenException,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { IndividualBookService } from './individual-book.service';
import type { AuthContext } from '@/modules/auth/auth-context';
const company = randomUUID(),
  id = randomUUID();
const auth = {
  activeTenantId: randomUUID(),
  permissions: [
    'nfse.companies.view',
    'nfse.companies.manage',
    'nfse.invoices.view',
  ],
  executionEnvironment: 'test',
} as AuthContext;
function setup(issuerKind = 'pfae_services') {
  const query = jest.fn().mockResolvedValue([]);
  const manager = { query };
  const getManager = () => ({
    transaction: (f: (m: typeof manager) => unknown) => f(manager),
    query,
  });
  const findById = jest.fn().mockResolvedValue({ issuerKind });
  const service = new IndividualBookService(
    { options: {}, driver: { escape: (s: string) => s } } as never,
    { getManager } as never,
    { findById } as never,
  );
  return { query, findById, service };
}
describe('individual book', () => {
  it('blocks duplicate keys across linked activities and skips a later cancellation', async () => {
    const { service, query } = setup();
    const linked = randomUUID(),
      second = randomUUID();
    const income = (documentId: string) => ({
      id: randomUUID(),
      version: 1,
      details: {
        kind: 'income',
        documentId,
        amount: 100,
        date: '2026-01-10',
        paidOn: '2026-01-10',
        payer: 'pf',
      },
    });
    const local = (id: string, cancelled = false) => ({
      id,
      key: 'same-key',
      amount: '1.00',
      date: '2026-01-10',
      cancelled,
    });
    query.mockImplementation((sql: string, args: string[]) => {
      if (sql.includes('individual_records'))
        return Promise.resolve(
          args[1] === company
            ? [
                income(id),
                { details: { kind: 'tax', period: '2026', links: [linked] } },
              ]
            : [income(second)],
        );
      if (sql.includes('FROM corvo.nfse_invoices d'))
        return Promise.resolve([local(args[1] === company ? id : second)]);
      return Promise.resolve([]);
    });
    await expect(service.assessment(company, auth, 2026)).rejects.toThrow(
      ConflictException,
    );
    query
      .mockReset()
      .mockResolvedValueOnce([income(id)])
      .mockResolvedValueOnce([local(id, true)])
      .mockResolvedValue([]);
    const result = await service.assessment(company, auth, 2026);
    expect(result.supported && result.months[0].service).toBe(0);
  });

  it('does not expose NF-e through the NFS-e permission or trust the direction and value from the browser', async () => {
    const { service, findById, query } = setup();
    findById.mockResolvedValue({
      issuerKind: 'pfae_services',
      taxId: '11222333000181',
    });
    const note = {
      key: 'valid',
      model: 'NF-e',
      date: '2026-01-02',
      cents: 4500,
      direction: 'received',
    };
    query.mockImplementation((sql: string) =>
      Promise.resolve(
        sql.includes('SELECT d.id,d.source,d.note')
          ? [{ id, note, source: 'sefaz', cancelled: false }]
          : [],
      ),
    );
    expect((await service.center(company, auth, 2026)).notes).toHaveLength(0);
    const both: AuthContext = {
      ...auth,
      permissions: [...auth.permissions, 'nfe.documents.view'],
    };
    expect((await service.center(company, both, 2026)).notes).toHaveLength(1);
    const details = {
      name: 'Compra',
      documentId: id,
      date: note.date,
      amount: 4500,
      kind: 'expense',
    };
    const save = (a: AuthContext, input: unknown) =>
      service.change(company, a, randomUUID(), 0, input);
    await expect(save(auth, details)).rejects.toThrow(BadRequestException);
    await expect(save(both, { ...details, kind: 'income' })).rejects.toThrow(
      BadRequestException,
    );
    await expect(save(both, { ...details, amount: 1 })).rejects.toThrow(
      BadRequestException,
    );
    await expect(save(both, details)).resolves.toMatchObject({ details });
  });
  it('checks tenant, environment and document permission for each linked profile', async () => {
    const { service, query, findById } = setup();
    query.mockResolvedValueOnce([
      {
        id: randomUUID(),
        details: { kind: 'tax', name: 'tax', period: '2026', links: [id] },
      },
    ]);
    findById
      .mockResolvedValueOnce({ issuerKind: 'pfae_rental' })
      .mockResolvedValueOnce({ issuerKind: 'prpf' });
    await expect(service.assessment(company, auth, 2026)).rejects.toThrow(
      ForbiddenException,
    );
    expect(findById).toHaveBeenLastCalledWith(id, auth.activeTenantId, 'test');
    expect(query).toHaveBeenCalledTimes(1);
  });
  it('restricts profile, environment, account and document access', async () => {
    const { service, query, findById } = setup();
    await service.read(company, auth, 2026);
    expect(findById).toHaveBeenCalledWith(company, auth.activeTenantId, 'test');
    expect(query).toHaveBeenCalledWith(
      expect.stringContaining("d.status='authorized'"),
      [auth.activeTenantId, company, 'test', 2026],
    );
    await expect(
      setup('prpf').service.read(company, auth, 2026),
    ).rejects.toThrow(ForbiddenException);
    await expect(
      setup('company').service.read(company, auth, 2026),
    ).rejects.toThrow(NotFoundException);
    await expect(
      service.change(
        company,
        { ...auth, permissions: ['nfse.companies.view', 'nfse.invoices.view'] },
        id,
        0,
        {},
      ),
    ).rejects.toThrow(ForbiddenException);
  });
  it('refuses to delete a linked item or overwrite a newer version', async () => {
    const { service, query } = setup();
    query.mockResolvedValue([
      { id, version: 1, details: { kind: 'service' } },
      { id: randomUUID(), version: 1, details: { parentId: id } },
    ]);
    await expect(service.change(company, auth, id, 1)).rejects.toThrow(
      ConflictException,
    );
    await expect(service.change(company, auth, id, 0, {})).rejects.toThrow(
      ConflictException,
    );
  });
  it('requires the full authorized amount from this company', async () => {
    const { service, query } = setup();
    query
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ amount: '2.00' }]);
    await expect(
      service.change(company, auth, id, 0, {
        kind: 'income',
        date: '2026-11-04',
        amount: 100,
        name: 'Venda',
        documentId: randomUUID(),
      }),
    ).rejects.toThrow(BadRequestException);
    expect(query).toHaveBeenCalledTimes(3);
  });
});
