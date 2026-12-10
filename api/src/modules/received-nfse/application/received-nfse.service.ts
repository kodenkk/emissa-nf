import { Injectable, NotFoundException } from '@nestjs/common';
import { Ambiente, parseNfseXml } from 'open-nfse';
import { CompanyService } from '@/modules/company/application/company.service';
import { renderInvoicePdf } from '@/modules/invoice/infra/danfse/danfse';
import { CANCEL_EVENT_TYPES } from '@/modules/portal-sync/application/portal-event';
import type { CursorPage, CursorQuery } from '@/shared/http/pagination';
import type { ExecutionEnvironment } from '@/shared/domain/execution-environment';
import {
  keyInscription,
  readReceivedNfse,
  receivedFileName,
  type ReceivedNfseDocument,
  type ReceivedNfseFilters,
  type ReceivedNfseView,
} from '../domain/received-nfse';
import {
  IReceivedNfseRepository,
  type ReceivedNfseScope,
} from '../domain/received-nfse.repository';

export interface ReceivedNfseFile {
  fileName: string;
  content: Buffer | string;
}

const notFound = () =>
  new NotFoundException({
    code: 'ERROR_RECEIVED_NFSE_NOT_FOUND',
    message: 'Received NFS-e not found',
  });

/**
 * NFS-e other people issued to a company (it is the taker or the intermediary), as the portal feed
 * brought them. Read only: the feed is filled by portal-sync in the worker (`PORTAL_SYNC_ENABLED`).
 */
@Injectable()
export class ReceivedNfseService {
  constructor(
    private readonly repository: IReceivedNfseRepository,
    private readonly companies: CompanyService,
  ) {}

  private async scope(
    tenantId: string,
    environment: ExecutionEnvironment,
    companyId: string,
  ): Promise<ReceivedNfseScope> {
    const company = await this.companies.findById(
      companyId,
      tenantId,
      environment,
    );
    return {
      tenantId,
      environment,
      companyId: company.id,
      companyInscription: keyInscription(company.taxId),
    };
  }

  async list(
    tenantId: string,
    environment: ExecutionEnvironment,
    companyId: string,
    filters: ReceivedNfseFilters,
    options: CursorQuery,
  ): Promise<CursorPage<ReceivedNfseView>> {
    const scope = await this.scope(tenantId, environment, companyId);
    const page = await this.repository.listPage(scope, filters, options);
    const cancelled = await this.repository.cancelledKeys(
      scope,
      page.data.map((document) => document.accessKey),
      CANCEL_EVENT_TYPES,
    );
    return page.map((document) => ({
      id: document.id,
      accessKey: document.accessKey,
      nsu: Number(document.nsu),
      generatedAt: document.generatedAt.toISOString(),
      cancelled: cancelled.has(document.accessKey),
      ...readReceivedNfse(document.xml, scope.companyInscription),
    }));
  }

  private async document(
    tenantId: string,
    environment: ExecutionEnvironment,
    companyId: string,
    documentId: string,
  ): Promise<ReceivedNfseDocument> {
    const scope = await this.scope(tenantId, environment, companyId);
    const document = await this.repository.findById(scope, documentId);
    if (!document) throw notFound();
    return document;
  }

  async xml(
    tenantId: string,
    environment: ExecutionEnvironment,
    companyId: string,
    documentId: string,
  ): Promise<ReceivedNfseFile> {
    const document = await this.document(
      tenantId,
      environment,
      companyId,
      documentId,
    );
    return {
      fileName: receivedFileName(document, 'xml'),
      content: document.xml,
    };
  }

  /** DANFSe of the received note, drawn from its XML (same layout as the notes the company issues). */
  async pdf(
    tenantId: string,
    environment: ExecutionEnvironment,
    companyId: string,
    documentId: string,
  ): Promise<ReceivedNfseFile> {
    const document = await this.document(
      tenantId,
      environment,
      companyId,
      documentId,
    );
    const nfse = parseNfseXml(document.xml);
    const restricted = String(nfse.infNFSe.DPS.infDPS.tpAmb) === '2';
    const content = await renderInvoicePdf(nfse, {
      ambiente: restricted ? Ambiente.ProducaoRestrita : Ambiente.Producao,
    });
    return { fileName: receivedFileName(document, 'pdf'), content };
  }
}
