import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { runWithTenant } from '@/infra/persistence/typeorm/tenant-context.storage';
import { queryCursorPage } from '@/shared/http/keyset-pagination';
import type { CursorPage, CursorQuery } from '@/shared/http/pagination';
import { PortalDocumentOrmEntity } from '@/modules/portal-sync/infra/portal-document.orm-entity';
import type {
  ReceivedNfseDocument,
  ReceivedNfseFilters,
} from '../domain/received-nfse';
import {
  IReceivedNfseRepository,
  type ReceivedNfseScope,
} from '../domain/received-nfse.repository';

function toDocument(row: PortalDocumentOrmEntity): ReceivedNfseDocument {
  return {
    id: row.id,
    accessKey: row.accessKey,
    nsu: row.nsu,
    generatedAt: row.generatedAt,
    xml: row.xml,
  };
}

@Injectable()
export class TypeOrmReceivedNfseRepository extends IReceivedNfseRepository {
  constructor(@InjectDataSource() private readonly database: DataSource) {
    super();
  }

  private documents() {
    return this.database.getRepository(PortalDocumentOrmEntity);
  }

  /** NFS-e of the company's feed whose provider (positions 10-23 of the access key) is someone else. */
  private received(scope: ReceivedNfseScope) {
    return this.documents()
      .createQueryBuilder('doc')
      .where('doc.tenantId = :tenantId', { tenantId: scope.tenantId })
      .andWhere('doc.companyId = :companyId', { companyId: scope.companyId })
      .andWhere('doc.environment = :environment', {
        environment: scope.environment,
      })
      .andWhere("doc.documentType = 'NFSE'")
      .andWhere('upper(substring(doc.accessKey from 10 for 14)) <> :company', {
        company: scope.companyInscription,
      });
  }

  listPage(
    scope: ReceivedNfseScope,
    filters: ReceivedNfseFilters,
    options: CursorQuery,
  ): Promise<CursorPage<ReceivedNfseDocument>> {
    return runWithTenant(scope.tenantId, () => {
      const query = this.received(scope);
      if (filters.from)
        query.andWhere('doc.generatedAt >= :from', { from: filters.from });
      if (filters.to)
        query.andWhere('doc.generatedAt <= :to', { to: filters.to });
      return queryCursorPage(
        query,
        options,
        [
          'received-nfse',
          scope.tenantId,
          scope.environment,
          scope.companyId,
          filters.from?.toISOString() ?? null,
          filters.to?.toISOString() ?? null,
        ],
        toDocument,
        { column: 'generatedAt' },
      );
    });
  }

  async cancelledKeys(
    scope: ReceivedNfseScope,
    accessKeys: readonly string[],
    cancelEventTypes: readonly string[],
  ): Promise<Set<string>> {
    if (accessKeys.length === 0 || cancelEventTypes.length === 0)
      return new Set();
    const rows = await runWithTenant(scope.tenantId, () =>
      this.documents()
        .createQueryBuilder('doc')
        .select('DISTINCT doc.access_key', 'accessKey')
        .where('doc.tenantId = :tenantId', { tenantId: scope.tenantId })
        .andWhere('doc.companyId = :companyId', { companyId: scope.companyId })
        .andWhere('doc.environment = :environment', {
          environment: scope.environment,
        })
        .andWhere("doc.documentType = 'EVENTO'")
        .andWhere('doc.accessKey IN (:...accessKeys)', {
          accessKeys: [...accessKeys],
        })
        .andWhere('doc.eventType IN (:...eventTypes)', {
          eventTypes: [...cancelEventTypes],
        })
        .getRawMany<{ accessKey: string }>(),
    );
    return new Set(rows.map((row) => row.accessKey));
  }

  async findById(
    scope: ReceivedNfseScope,
    documentId: string,
  ): Promise<ReceivedNfseDocument | null> {
    const row = await runWithTenant(scope.tenantId, () =>
      this.received(scope)
        .andWhere('doc.id = :documentId', { documentId })
        .getOne(),
    );
    return row ? toDocument(row) : null;
  }
}
