export type DpsLayoutStatus =
  'published' | 'homologated' | 'in_production' | 'restricted_and_scheduled';

export interface DpsLayout {
  readonly id: 'rtc-v1.01' | 'nt009-r1';
  readonly status: DpsLayoutStatus;
}

/** XML layout of the open-nfse library (0.12+) that serializes and validates each DPS layout. */
export type XmlLayout = 'nt004' | 'nt009';
export const XML_LAYOUT: Record<DpsLayout['id'], XmlLayout> = {
  // Versão 1.01 (NT 004): endpoint atual da Sefin (/SefinNacional).
  'rtc-v1.01': 'nt004',
  // Versão 1.02 (NT 009 releases 1 a 3): em Produção só na Sefin nova (/v2), escolhida pela lib.
  'nt009-r1': 'nt009',
};

/**
 * Layouts eligible for assembly. Scheduled layouts additionally require
 * the environment and cutover policy enforced by the resolver and builder.
 */
export const ACTIVE_LAYOUTS: Record<string, DpsLayout> = {
  'rtc-v1.01': { id: 'rtc-v1.01', status: 'in_production' },
  // Produção desde 08/12/2026 na Sefin Nacional v2 (open-nfse 0.12.1 escolhe o endpoint).
  'nt009-r1': { id: 'nt009-r1', status: 'in_production' },
};

export const DEFAULT_NT009_CUTOVER_AT = '2026-12-07T00:00:00-03:00';
export type ConfiguredDpsLayout = DpsLayout['id'] | 'auto';
export interface DpsLayoutPolicy {
  readonly cutoverAt?: string;
}

/** Resolve for each emission, using its dhEmi rather than process startup time. */
export function resolveDpsLayout({
  configured,
  sefinEnvironment,
  cutoverAt = DEFAULT_NT009_CUTOVER_AT,
  at,
}: DpsLayoutPolicy & {
  configured: ConfiguredDpsLayout;
  sefinEnvironment: 'production' | 'restricted';
  at: Date;
}): DpsLayout['id'] {
  if (configured !== 'auto') return configured;
  if (sefinEnvironment === 'restricted') return 'nt009-r1';
  return at.getTime() >= new Date(cutoverAt).getTime()
    ? 'nt009-r1'
    : 'rtc-v1.01';
}
