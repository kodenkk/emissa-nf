import {
  Injectable,
  ConflictException,
  ForbiddenException,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { DataSource, type EntityManager } from 'typeorm';
import { InjectDataSource } from '@nestjs/typeorm';
import { runWithTenant } from '@/infra/persistence/typeorm/tenant-context.storage';
import { TypeOrmTransactionContext } from '@/infra/persistence/typeorm/typeorm-transaction-context';
import type { AuthContext } from '@/modules/auth/auth-context';
import { executionEnvironment } from '@/modules/auth/execution-environment.guard';
import { CompanyService } from './company.service';
import { assess, type Ledger } from '../domain/individual-assessment';
import { calendar } from './fiscal-calendar';
import { validateEntry, type StoredEntry } from '../domain/individual-record';

import {
  collectNotes,
  simulatedCenter,
  type CenterScope as Scope,
  type FiscalRow,
} from './invoice-center';
import { CANCEL_EVENT_TYPES } from '@/modules/portal-sync/application/portal-event';

import type { CenterNote } from '../domain/invoice-center';

function matchesEntry(
  n: CenterNote | undefined,
  kind: string,
  amount?: number,
): n is CenterNote {
  return (
    !!n &&
    !n.summary &&
    !n.cancelled &&
    n.cents === amount &&
    kind === (n.direction === 'issued' ? 'income' : 'expense')
  );
}
@Injectable()
export class IndividualBookService {
  constructor(
    @InjectDataSource() private readonly db: DataSource,
    private readonly context: TypeOrmTransactionContext,
    private readonly companies: CompanyService,
  ) {}

  private get schema() {
    const options = this.db.options;
    return this.db.driver.escape(
      'schema' in options ? (options.schema ?? 'corvo') : 'corvo',
    );
  }
  private async resolve(company: string, auth: AuthContext) {
    company = company.toLowerCase();
    const tenant = auth.activeTenantId;
    const env = executionEnvironment(auth);
    const issuer = await this.companies.findById(company, tenant, env);
    if (issuer.issuerKind === 'company') throw new NotFoundException();
    const rural = issuer.issuerKind === 'prpf';
    if (
      !auth.permissions.includes('nfse.companies.view') ||
      !auth.permissions.includes(
        rural ? 'nfe.documents.view' : 'nfse.invoices.view',
      )
    )
      throw new ForbiddenException();
    return {
      tenant,
      company,
      env,
      rural,
      kind: issuer.issuerKind,
      taxId: issuer.taxId,
      created: issuer.createdAt,
      nfse: auth.permissions.includes('nfse.invoices.view'),
      nfe: auth.permissions.includes('nfe.documents.view'),
    };
  }
  private records(manager: EntityManager, s: Scope): Promise<StoredEntry[]> {
    return manager.query(
      `SELECT id,version,details FROM ${this.schema}.individual_records
       WHERE tenant_id=$1 AND company_id=$2 AND environment=$3 ORDER BY updated_at DESC,id`,
      [s.tenant, s.company, s.env],
    );
  }
  private documents(
    manager: EntityManager,
    s: Scope,
    year: number | null,
    id?: string | string[],
    center = false,
  ): Promise<FiscalRow[]> {
    const schema = this.schema;
    const feedCancelled = `EXISTS (SELECT 1 FROM ${schema}.individual_feed e WHERE e.company_id=$2 AND e.tenant_id=$1 AND e.environment=$3 AND e.access_key=d.access_key AND e.cancelled)`;
    const cancellation = s.rural
      ? feedCancelled
      : `(${feedCancelled} OR EXISTS (SELECT 1 FROM ${schema}.portal_documents e WHERE e.company_id=$2 AND e.tenant_id=$1 AND e.environment=$3 AND e.access_key=d.access_key AND e.document_type='EVENTO' AND e.event_type IN (${CANCEL_EVENT_TYPES.map((t) => "'" + t + "'").join(',')})))`;
    const scope =
      'd.tenant_id=$1 AND d.company_id=$2 AND d.environment=$3 AND ' +
      (center
        ? "(d.status='authorized' OR (d.status='cancelled' AND d.access_key IS NOT NULL))"
        : "d.status='authorized' AND NOT " + cancellation);
    const extra = `d.access_key AS key,(d.status='cancelled' OR ${cancellation}) AS cancelled,`;
    const date = s.rural
      ? "(d.issued_at AT TIME ZONE 'America/Sao_Paulo')::date"
      : 'd.competence_date';
    const filter = id
      ? Array.isArray(id)
        ? 'd.id=ANY($4::uuid[])'
        : 'd.id=$4'
      : date + ' >= make_date($4,1,1) AND ' + date + ' < make_date($4+1,1,1)';
    const sql = s.rural
      ? `
      SELECT d.id,${extra}d.number::text, ${date}::text AS date,d.recipient->>'name' AS name,
        COALESCE(t.amount,d.totals->>'vNF') AS amount,t.local,t.ibs,t.cbs
      FROM ${schema}.nfe_documents d
      LEFT JOIN LATERAL (
        SELECT sum((i.fiscal_calc#>>'{rural,vItem}')::numeric)::text AS amount,
          sum((i.fiscal_calc#>>'{rural,icms,amount}')::numeric)::text AS local,
          sum((i.fiscal_calc#>>'{rural,ibsTotal,amount}')::numeric)::text AS ibs,
          sum((i.fiscal_calc#>>'{rural,cbs,amount}')::numeric)::text AS cbs
        FROM ${schema}.nfe_document_items i WHERE i.document_id=d.id AND i.tenant_id=d.tenant_id
      ) t ON true WHERE ${scope} AND d.model=55 AND ${filter}`
      : `
      SELECT d.id,${extra}d.nfse_number::text, ${date}::text AS date,d.customer_snapshot->>'name' AS name,
        COALESCE(t.net_receivable_amount,d.amount)::text AS amount,t.iss_amount::text AS local,
        t.ibs_total_amount::text AS ibs,t.cbs_amount::text AS cbs
      FROM ${schema}.nfse_invoices d
      LEFT JOIN LATERAL (
        SELECT net_receivable_amount,iss_amount,ibs_total_amount,cbs_amount FROM ${schema}.invoice_fiscal_snapshots
        WHERE invoice_id=d.id AND tenant_id=d.tenant_id AND company_id=d.company_id ORDER BY attempt DESC LIMIT 1
      ) t ON true WHERE ${scope} AND ${filter}`;
    return manager.query(sql + ' ORDER BY date DESC,d.id', [
      s.tenant,
      s.company,
      s.env,
      id ?? year,
    ]);
  }
  async read(company: string, auth: AuthContext, year: number) {
    if (!Number.isInteger(year) || year < 2000 || year > 2099)
      throw new BadRequestException('Ano inválido.');
    const s = await this.resolve(company, auth);
    return runWithTenant(s.tenant, async () => {
      const m = this.context.getManager() ?? this.db.manager;
      return {
        records: await this.records(m, s),
        documents: await this.documents(m, s, year),
      };
    });
  }
  async center(company: string, auth: AuthContext, year: number) {
    if (!Number.isInteger(year) || year < 2000 || year > 2099)
      throw new BadRequestException();
    const s = await this.resolve(company, auth);
    return runWithTenant(s.tenant, async () => {
      const m = this.context.getManager() ?? this.db.manager;
      const notes = await collectNotes(
        m,
        this.schema,
        s,
        await this.documents(m, s, year, undefined, true),
        year,
      );
      const status = await m.query<
        { source: string; last: Date | null; failed: boolean }[]
      >(
        `
      SELECT source,last_success AS last,failed FROM ${this.schema}.individual_feed_cursors WHERE tenant_id=$1 AND company_id=$2 AND environment=$3
      UNION ALL SELECT 'adn',CASE WHEN failures=0 THEN last_run_at END,failures>0 FROM ${this.schema}.portal_sync_cursors WHERE tenant_id=$1 AND company_id=$2 AND environment=$3`,
        [s.tenant, s.company, s.env],
      );
      return {
        notes,
        status: status.filter((x) => (x.source === 'adn' ? s.nfse : s.nfe)),
        simulated: simulatedCenter(s.env),
      };
    });
  }
  private async assessedRecords(
    m: EntityManager,
    s: Scope,
    linkedKeys: Set<string>,
  ) {
    const rows = await this.records(m, s);
    const ids = rows.flatMap((r) =>
      r.details.documentId ? [r.details.documentId] : [],
    );
    if (!ids.length) return rows;
    const notes = await collectNotes(
      m,
      this.schema,
      s,
      await this.documents(m, s, null, ids, true),
      null,
      ids,
    );
    const byId = new Map(notes.map((n) => [n.id, n]));
    return rows.filter(({ details: d }) => {
      if (!d.documentId) return true;
      const n = byId.get(d.documentId);
      if (n?.cancelled) return false;
      if (!matchesEntry(n, d.kind, d.amount)) {
        throw new ConflictException(
          'Confira o acesso e os valores das notas vinculadas antes de apurar.',
        );
      }
      // A single CPF can appear on multiple profiles in one annual assessment.
      const key = n.model + ':' + (n.key || n.id);
      if (linkedKeys.has(key))
        throw new ConflictException(
          'Nota repetida entre perfis. Revise os lançamentos antes de apurar.',
        );
      linkedKeys.add(key);
      return true;
    });
  }
  async deadlines(company: string, auth: AuthContext, period: string) {
    await this.resolve(company, auth);
    return calendar(period);
  }
  async assessment(company: string, auth: AuthContext, year: number) {
    if (!Number.isInteger(year) || year < 2000 || year > 2099)
      throw new BadRequestException();
    const s = await this.resolve(company, auth);
    return runWithTenant(s.tenant, async () => {
      const m = this.context.getManager() ?? this.db.manager;
      const linkedKeys = new Set<string>();
      const records = await this.assessedRecords(m, s, linkedKeys);
      const ledgers: Ledger[] = [{ kind: s.kind, records }];
      const settings = records.find(
        (r) => r.details.kind === 'tax' && r.details.period === String(year),
      );
      for (const id of settings?.details.links ?? []) {
        if (id === s.company) throw new BadRequestException();
        const scope = await this.resolve(id, auth);
        ledgers.push({
          kind: scope.kind,
          records: await this.assessedRecords(m, scope, linkedKeys),
        });
      }
      return assess(year, ledgers);
    });
  }
  private async checkInvoice(
    manager: EntityManager,
    scope: Scope,
    id: string,
    kind: string,
    amount?: number,
  ) {
    const [document] = await this.documents(manager, scope, null, id);
    if (
      document &&
      kind === 'income' &&
      Math.round(Number(document.amount) * 100) === amount
    )
      return;
    const note = document
      ? undefined
      : (await collectNotes(manager, this.schema, scope, [], null, [id]))[0];
    if (!matchesEntry(note, kind, amount))
      throw new BadRequestException(
        'Use o valor integral da nota autorizada deste perfil.',
      );
  }
  private async checkLinks(links: string[] = [], s: Scope, auth: AuthContext) {
    for (const id of links) {
      if (id === s.company) throw new BadRequestException();
      await this.resolve(id, auth);
    }
  }
  async change(
    company: string,
    auth: AuthContext,
    id: string,
    version: number,
    details?: unknown,
  ) {
    const s = await this.resolve(company, auth);
    company = s.company;
    id = id.toLowerCase();
    if (!auth.permissions.includes('nfse.companies.manage'))
      throw new ForbiddenException();
    if (!Number.isSafeInteger(version) || version < 0)
      throw new BadRequestException();
    return runWithTenant(s.tenant, async () => {
      const manager = this.context.getManager() ?? this.db.manager;
      return manager.transaction(async (m) => {
        // Serialise references, rent periods and invoice links within this profile only.
        await m.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))', [
          company,
        ]);
        const rows = await this.records(m, s);
        const existing = rows.find((row) => row.id === id);
        if ((existing?.version ?? 0) !== version)
          throw new ConflictException('Registro alterado. Atualize a página.');
        const params = [s.tenant, company, s.env, id];
        const table = this.schema + '.individual_records';
        const where =
          'tenant_id=$1 AND company_id=$2 AND environment=$3 AND id=$4';
        if (details === undefined) {
          if (!existing) throw new NotFoundException();
          if (
            rows.some(
              (r) => r.details.parentId === id || r.details.contactId === id,
            )
          )
            throw new ConflictException(
              'O registro tem vínculos. Revise os lançamentos associados.',
            );
          await m.query('DELETE FROM ' + table + ' WHERE ' + where, params);
          return { id };
        }
        const clean = validateEntry(s.kind, details, id, rows);
        await this.checkLinks(clean.links, s, auth);
        if (clean.documentId)
          await this.checkInvoice(
            m,
            s,
            clean.documentId,
            clean.kind,
            clean.amount,
          );
        await m.query(
          existing
            ? 'UPDATE ' +
                table +
                ' SET version=version+1,updated_at=now(),details=$5 WHERE ' +
                where
            : 'INSERT INTO ' +
                table +
                ' (tenant_id,company_id,environment,id,details) VALUES ($1,$2,$3,$4,$5)',
          [...params, JSON.stringify(clean)],
        );
        return { id, version: version + 1, details: clean };
      });
    });
  }
}
