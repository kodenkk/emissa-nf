import type { CursorPage, CursorQuery } from '@/shared/http/pagination';
import type { ExecutionEnvironment } from '@/shared/domain/execution-environment';
import type {
  ReceivedNfseDocument,
  ReceivedNfseFilters,
} from './received-nfse';

export interface ReceivedNfseScope {
  tenantId: string;
  environment: ExecutionEnvironment;
  companyId: string;
  /** The company's inscription as the access key writes it (see `keyInscription`). */
  companyInscription: string;
}

/**
 * Reads the NFS-e the portal feed (ADN distribution, stored by portal-sync) handed to a company
 * that the company did not issue: notes where it is the taker or the intermediary.
 */
export abstract class IReceivedNfseRepository {
  abstract listPage(
    scope: ReceivedNfseScope,
    filters: ReceivedNfseFilters,
    options: CursorQuery,
  ): Promise<CursorPage<ReceivedNfseDocument>>;

  /** Access keys, among the given ones, that the feed also brought a cancelling event for. */
  abstract cancelledKeys(
    scope: ReceivedNfseScope,
    accessKeys: readonly string[],
    cancelEventTypes: readonly string[],
  ): Promise<Set<string>>;

  abstract findById(
    scope: ReceivedNfseScope,
    documentId: string,
  ): Promise<ReceivedNfseDocument | null>;
}
