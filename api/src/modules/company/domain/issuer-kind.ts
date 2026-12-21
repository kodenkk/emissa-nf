import { FiscalValidationError } from '@/shared/fiscal/fiscal-validation-error';
import type { IssuerKind } from './company';

export function assertIssuerMatchesRegistry(
  kind: IssuerKind,
  code?: string,
): void {
  if (!code) return;
  const matches =
    code === '4138'
      ? kind === 'pfae_services' || kind === 'pfae_rental'
      : code === '4120'
        ? kind === 'prpf'
        : kind === 'company';
  if (!matches)
    throw new FiscalValidationError([
      {
        field: 'issuerKind',
        code: 'issuer_kind_mismatch',
        message:
          'Check the issuer type against the registered legal nature of the CNPJ',
      },
    ]);
}

export function assertIssuanceAvailable(
  issuer: { issuerKind?: IssuerKind },
  document?: 'nfse' | 'nfe' | 'nfce',
  environment?: 'live' | 'test',
): void {
  const kind = issuer.issuerKind ?? 'company';
  if (kind === 'company') return;
  const supported = kind === 'prpf' ? 'nfe' : 'nfse';
  if (
    document !== supported ||
    (environment === 'live' && process.env.INDIVIDUAL_ISSUANCE_LIVE !== 'true')
  )
    throw new FiscalValidationError([
      {
        field: 'companyId',
        code: 'individual_issuance_unavailable',
        message:
          document !== supported
            ? 'Documento incompatível com a atividade do titular.'
            : 'Emissão de pessoa física em produção ainda não liberada. Use o ambiente de testes.',
      },
    ]);
}
