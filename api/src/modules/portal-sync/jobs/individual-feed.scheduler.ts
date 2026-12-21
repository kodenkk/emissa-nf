import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { ConfigService } from '@nestjs/config';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { isUUID } from 'class-validator';
import { StatusDistribuicao, TipoDocumento } from 'open-nfse';
import { runWithTenant } from '@/infra/persistence/typeorm/tenant-context.storage';
import { UF_TABLE } from '@/infra/external/nfe/sefaz/uf';
import type { Uf } from '@/modules/fiscal-core/domain/ports/authority.port';
import { OpenNfseProvider } from '@/infra/external/nfse/open-nfse.provider';
import { ICompanyRepository } from '@/modules/company/domain/company.repository';
import { CertificateResolver } from '@/modules/certificate/application/certificate-resolver';
import { CertificateParserService } from '@/modules/certificate/domain/certificate-parser.service';
import { isValidCpf } from '@/shared/fiscal/cpf';
import { adnNote, type Change } from '@/modules/company/domain/invoice-center';
import { CANCEL_EVENT_TYPES } from '../application/portal-event';
import { PortalSyncService } from '../application/portal-sync.service';
import {
  queryDistribution,
  type Batch,
  type Secret,
} from '../application/individual-distribution';

type Binding = {
  tenant: string;
  company: string;
  cnpj: string;
  cpf?: string;
  pfxFile?: string;
  passwordFile?: string;
};
type Source = 'adn' | 'sefaz';
@Injectable()
export class IndividualFeedScheduler {
  private readonly log = new Logger(IndividualFeedScheduler.name);
  constructor(
    @InjectDataSource() private db: DataSource,
    private config: ConfigService,
    private companies: ICompanyRepository,
    private certificates: CertificateResolver,
    private parser: CertificateParserService,
    private portal: PortalSyncService,
    private adn: OpenNfseProvider,
  ) {}
  // A private, operator-managed allowlist. Never accept an arbitrary identity from the browser.
  @Cron('2-59/5 * * * *', { waitForCompletion: true })
  async run() {
    const path = process.env.EMISSA_DISTRIBUTION_TEST_CONFIG;
    const nfse = this.config.get('NFSE_TEST_PROVIDER') === 'sefin';
    const nfe = this.config.get('NFE_TEST_PROVIDER') === 'sefaz';
    if (!path || (!nfse && !nfe)) return;
    let entries: Binding[];
    try {
      entries = JSON.parse(await readFile(path, 'utf8')) as Binding[];
      if (!Array.isArray(entries)) throw new Error();
    } catch {
      this.log.warn('Configuração de distribuição indisponível');
      return;
    }
    for (const b of entries) {
      try {
        if (!b || !isUUID(b.tenant) || !isUUID(b.company)) continue;
        await this.syncProfile(b, nfse, nfe);
      } catch {
        this.log.warn('Falha ao preparar a distribuição de teste');
      }
    }
  }
  private async syncProfile(b: Binding, nfse: boolean, nfe: boolean) {
    const c = await this.companies.findByIdAndTenantId(
      b.company,
      b.tenant,
      'test',
    );
    if (
      !c ||
      c.issuerKind === 'company' ||
      c.taxId !== b.cnpj ||
      c.environment !== 'test'
    )
      return;
    const uf = UF_TABLE[c.addressState as Uf]?.cUF;
    if (c.certificateId) await this.syncCnpj(b, nfse, nfe ? uf : undefined);
    if (b.cpf) await this.syncCpf(b, nfse, nfe ? uf : undefined);
  }
  private async syncCnpj(b: Binding, nfse: boolean, uf?: string) {
    try {
      const secret = await this.certificates.forCompany(
        b.company,
        b.tenant,
        'test',
        'nfse.distribution',
      );
      if (
        secret.source !== 'own' ||
        secret.holder.taxId !== b.cnpj ||
        secret.holder.kind !== 'cnpj'
      )
        return;
      if (uf)
        await this.poll(b, 'sefaz', b.cnpj, (nsu) =>
          queryDistribution(secret, b.cnpj, uf, nsu),
        );
      if (nfse && !this.config.get<boolean>('PORTAL_SYNC_ENABLED'))
        await this.portal.sync(b.tenant, {
          companyId: b.company,
          environment: 'test',
        });
    } catch {
      this.log.warn('Verifique o A1 do CNPJ na homologação');
    }
  }
  private async cpfSecret(
    b: Binding,
    cpf: string,
  ): Promise<Secret | undefined> {
    if (!isValidCpf(cpf) || !b.pfxFile || !b.passwordFile) return;
    const secret = {
      pfxBuffer: await readFile(b.pfxFile),
      password: (await readFile(b.passwordFile, 'utf8')).replace(/\r?\n$/, ''),
    };
    const parsed = this.parser.parseP12(secret.pfxBuffer, secret.password);
    if (
      parsed.holder.kind === 'cpf' &&
      parsed.holder.taxId === cpf &&
      parsed.validUntil > new Date()
    )
      return secret;
  }
  private async syncCpf(b: Binding, nfse: boolean, uf?: string) {
    const cpf = b.cpf;
    if (!cpf) return;
    const secret = await this.cpfSecret(b, cpf);
    if (!secret) return;
    if (nfse)
      await this.poll(b, 'adn', cpf, (nsu) => this.fetchAdn(secret, cpf, nsu));
    if (uf)
      await this.poll(b, 'sefaz', cpf, (nsu) =>
        queryDistribution(secret, cpf, uf, nsu),
      );
  }
  private async fetchAdn(
    secret: Secret,
    cpf: string,
    nsu: number,
  ): Promise<Batch> {
    const result = await this.adn.fetchPortalDocuments(
      { pfxBuffer: secret.pfxBuffer, p12Password: secret.password },
      'test',
      nsu,
    );
    if (
      result.status === StatusDistribuicao.Rejeicao ||
      !Number.isSafeInteger(result.ultimoNsu) ||
      result.ultimoNsu < nsu
    )
      throw new Error('Consulta recusada');
    const changes: Change[] = [];
    for (const d of result.documentos) {
      const key = d.chaveAcesso;
      if (d.tipoDocumento === TipoDocumento.Nfse) {
        const note = adnNote(d.xmlDocumento, key, cpf);
        if (note) changes.push({ key, note, cancelled: false });
      } else if (d.tipoEvento && CANCEL_EVENT_TYPES.includes(d.tipoEvento))
        changes.push({ key, cancelled: true });
    }
    return {
      changes,
      nsu: result.ultimoNsu,
      more:
        result.status !== StatusDistribuicao.NenhumDocumento &&
        result.ultimoNsu > nsu,
    };
  }
  private async poll(
    b: Binding,
    source: Source,
    identity: string,
    read: (nsu: number) => Promise<Batch>,
  ) {
    const opts = this.db.options;
    const schema = this.db.driver.escape(
      'schema' in opts ? (opts.schema ?? 'corvo') : 'corvo',
    );
    const cursor = schema + '.individual_feed_cursors';
    const hash = createHash('sha256')
      .update([b.tenant, b.company, identity].join('/'))
      .digest('hex');
    const args = [b.tenant, b.company, source, hash];
    const where =
      "tenant_id=$1 AND company_id=$2 AND environment='test' AND source=$3 AND identity_hash=$4";
    await runWithTenant(b.tenant, async () => {
      // Atomically reserve the next read across worker instances, including after timeouts.
      const [row] = await this.db.query<{ nsu: string }[]>(
        `
     INSERT INTO ${cursor} AS c (tenant_id,company_id,environment,source,identity_hash,next_run_at)
     VALUES ($1,$2,'test',$3,$4,now()+interval '65 minutes')
     ON CONFLICT (tenant_id,company_id,environment,source,identity_hash) DO UPDATE SET next_run_at=excluded.next_run_at
     WHERE c.next_run_at<=now() RETURNING nsu`,
        args,
      );
      if (!row) return;
      try {
        const batch = await read(Number(row.nsu));
        await this.db.transaction(async (m) => {
          for (const { key, note, cancelled } of batch.changes) {
            await m.query(
              `INSERT INTO ${schema}.individual_feed AS d
        (tenant_id,company_id,environment,source,identity_hash,access_key,issued_on,note,cancelled)
        VALUES ($1,$2,'test',$3,$4,$5,$6,$7,$8)
        ON CONFLICT (tenant_id,company_id,environment,source,access_key) DO UPDATE SET
        cancelled=d.cancelled OR excluded.cancelled,
        issued_on=COALESCE(d.issued_on,excluded.issued_on),
        note=CASE WHEN d.note IS NULL OR (excluded.note IS NOT NULL AND d.note->>'summary'='true') THEN excluded.note ELSE d.note END`,
              [
                ...args,
                key,
                note?.date ?? null,
                note ? JSON.stringify(note) : null,
                cancelled,
              ],
            );
          }
          await m.query(
            `UPDATE ${cursor} SET nsu=$5,failed=false,last_success=now(),
       next_run_at=now()+CASE WHEN $6 THEN interval '1 minute' ELSE interval '65 minutes' END WHERE ${where}`,
            [...args, batch.nsu, batch.more],
          );
        });
      } catch {
        await this.db.query(
          `UPDATE ${cursor} SET failed=true,next_run_at=now()+interval '65 minutes' WHERE ${where}`,
          args,
        );
        this.log.warn('Consulta de teste interrompida. NSU preservado.');
      }
    });
  }
}
