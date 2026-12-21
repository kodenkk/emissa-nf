import type { EntityManager } from 'typeorm';
import { CANCEL_EVENT_TYPES } from '@/modules/portal-sync/application/portal-event';
import {
  adnNote,
  mergeNotes,
  simulatedNotes,
  type CenterNote,
  type Note,
} from '../domain/invoice-center';
import type { IssuerKind } from '../domain/company';

export type CenterScope = {
  tenant: string;
  company: string;
  env: string;
  rural: boolean;
  kind: IssuerKind;
  taxId: string;
  created?: Date;
  nfse: boolean;
  nfe: boolean;
};
export type FiscalRow = {
  id: string;
  number: string;
  date: string;
  name: string;
  amount: string;
  local: string | null;
  ibs: string | null;
  cbs: string | null;
  key: string | null;
  cancelled: boolean;
};
export function simulatedCenter(env: string) {
  return (
    env === 'test' &&
    process.env.NFSE_TEST_PROVIDER === 'fake' &&
    process.env.NFE_TEST_PROVIDER === 'fake'
  );
}
export async function collectNotes(
  m: EntityManager,
  schema: string,
  s: CenterScope,
  local: FiscalRow[],
  year: number | null,
  ids?: string[],
) {
  const args = [s.tenant, s.company, s.env, ids ?? year];
  const notes: CenterNote[] = local.map((d) => ({
    id: d.id,
    key: d.key ?? '',
    number: d.number ?? '',
    name: d.name ?? '',
    date: d.date,
    cents: Math.round(Number(d.amount) * 100),
    source: 'emissa',
    model: s.rural ? 'NF-e' : 'NFS-e',
    direction: 'issued',
    identity: 'cnpj',
    cancelled: d.cancelled,
  }));
  const period = (date: string) =>
    ids
      ? 'd.id=ANY($4::uuid[])'
      : date + ' >= make_date($4,1,1) AND ' + date + ' < make_date($4+1,1,1)';
  const scope = 'd.tenant_id=$1 AND d.company_id=$2 AND d.environment=$3';
  // Keep local ids stable so an invoice found again at the portal cannot be posted twice.
  if (s.nfse) {
    const portal = await m.query<
      { id: string; key: string; xml: string; cancelled: boolean }[]
    >(
      `
    SELECT DISTINCT ON(d.access_key) d.id,d.access_key AS key,d.xml,
     (EXISTS(SELECT 1 FROM ${schema}.portal_documents e WHERE e.company_id=$2 AND e.tenant_id=$1 AND e.environment=$3
       AND e.access_key=d.access_key AND e.document_type='EVENTO' AND e.event_type=ANY($5::text[]))
       OR EXISTS(SELECT 1 FROM ${schema}.individual_feed e WHERE e.tenant_id=$1 AND e.company_id=$2 AND e.environment=$3 AND e.access_key=d.access_key AND e.cancelled)) AS cancelled
    FROM ${schema}.portal_documents d WHERE ${scope} AND d.document_type='NFSE'
    AND ${ids ? 'd.id=ANY($4::uuid[])' : "COALESCE(substring(d.xml from '<(?:[a-zA-Z0-9_]+:)?dCompet>([0-9]{4})'),to_char(d.generated_at,'YYYY'))=$4::text"}
    AND NOT EXISTS(SELECT 1 FROM ${schema}.nfse_invoices l WHERE l.company_id=$2 AND l.tenant_id=$1
       AND l.environment=$3 AND l.access_key=d.access_key)
    AND NOT EXISTS(SELECT 1 FROM ${schema}.portal_documents older WHERE older.company_id=$2 AND older.tenant_id=$1
       AND older.environment=$3 AND older.access_key=d.access_key AND older.document_type='NFSE' AND older.nsu<d.nsu)
    ORDER BY d.access_key,d.nsu`,
      [...args, CANCEL_EVENT_TYPES],
    );
    for (const row of portal) {
      try {
        const note = adnNote(row.xml, row.key, s.taxId, row.cancelled);
        if (note) notes.push({ ...note, id: row.id, source: 'adn' });
      } catch {
        /* malformed XML remains in the portal inbox for reprocessing */
      }
    }
  }
  const feed = await m.query<
    { id: string; source: 'adn' | 'sefaz'; note: Note; cancelled: boolean }[]
  >(
    `
   SELECT d.id,d.source,d.note,d.cancelled FROM ${schema}.individual_feed d WHERE ${scope}
   AND d.note IS NOT NULL AND ${period('d.issued_on')}
   AND NOT EXISTS (SELECT 1 FROM ${schema}.nfe_documents l WHERE l.tenant_id=$1 AND l.company_id=$2 AND l.environment=$3 AND l.access_key=d.access_key)
   AND NOT EXISTS (SELECT 1 FROM ${schema}.nfse_invoices l WHERE l.tenant_id=$1 AND l.company_id=$2 AND l.environment=$3 AND l.access_key=d.access_key)
   AND NOT EXISTS (SELECT 1 FROM ${schema}.portal_documents p WHERE p.tenant_id=$1 AND p.company_id=$2 AND p.environment=$3 AND p.document_type='NFSE' AND p.access_key=d.access_key)`,
    args,
  );
  for (const d of feed)
    notes.push({
      ...d.note,
      id: d.id,
      source: d.source,
      cancelled: d.cancelled,
    });
  const demo = simulatedNotes(
    s.company,
    s.env,
    s.kind,
    s.taxId,
    s.created?.toISOString().slice(0, 7) ?? '',
    simulatedCenter(s.env),
  );
  notes.push(...demo);
  return mergeNotes(
    notes.filter(
      (n) =>
        (n.model === 'NF-e' ? s.nfe : s.nfse) &&
        (ids ? ids.includes(n.id) : n.date?.startsWith(year + '-')),
    ),
  );
}
