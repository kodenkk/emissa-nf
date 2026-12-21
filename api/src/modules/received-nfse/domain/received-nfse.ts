import { isDate } from 'node:util/types';
import { parseNfseXml } from 'open-nfse';

/** How the company appears on a note someone else issued. */
export type ReceivedNfseRole = 'taker' | 'intermediary' | 'other';

/** One NFS-e of the national portal feed that the company did not issue itself. */
export interface ReceivedNfseView {
  /** Id of the stored feed document (used to download the XML and the DANFSe). */
  id: string;
  accessKey: string;
  nsu: number;
  /** When the national portal generated the note (the feed's date; the period filter uses it). */
  generatedAt: string;
  role: ReceivedNfseRole;
  /** True when the feed also brought a cancellation (or a substitution) of the note. */
  cancelled: boolean;
  /** Read from the XML; null when the XML could not be read. */
  number: string | null;
  issuedAt: string | null;
  competenceDate: string | null;
  issuer: { taxId: string | null; name: string | null };
  amount: number | null;
  netAmount: number | null;
  serviceCode: string | null;
  description: string | null;
}

export interface ReceivedNfseFilters {
  from?: Date;
  to?: Date;
}

/** The stored feed document, as the listing needs it. */
export interface ReceivedNfseDocument {
  id: string;
  accessKey: string;
  nsu: string | number;
  generatedAt: Date;
  xml: string;
}

/**
 * Inscription the access key carries for the provider: positions 10 to 23 (7 city digits,
 * the environment and the type of inscription come first). A CPF is left-padded with zeros.
 */
export function issuerInscriptionOf(accessKey: string): string {
  return accessKey.slice(9, 23);
}

/** The company's CNPJ/CPF the way the access key writes it: alphanumeric, upper case, 14 positions. */
export function keyInscription(taxId: string): string {
  return taxId
    .replace(/[^0-9A-Za-z]/g, '')
    .toUpperCase()
    .padStart(14, '0');
}

type LooseId = Record<string, unknown> | undefined;

interface LooseNfse {
  infNFSe?: {
    nNFSe?: unknown;
    dhProc?: unknown;
    xTribNac?: unknown;
    xTribMun?: unknown;
    emit?: { xNome?: unknown };
    valores?: { vLiq?: unknown };
    DPS?: {
      infDPS?: {
        dhEmi?: unknown;
        dCompet?: unknown;
        prest?: { identificador?: LooseId; xNome?: unknown };
        toma?: { identificador?: LooseId };
        interm?: { identificador?: LooseId };
        serv?: { cServ?: { cTribNac?: unknown; xDescServ?: unknown } };
        valores?: { vServPrest?: { vServ?: unknown } };
      };
    };
  };
}

function text(value: unknown): string | null {
  if (value === undefined || value === null) return null;
  const result = String(value).trim();
  return result === '' ? null : result;
}

function amount(value: unknown): number | null {
  if (value === undefined || value === null || value === '') return null;
  const result = Number(value);
  return Number.isFinite(result) ? result : null;
}

function isoDateTime(value: unknown): string | null {
  if (isDate(value))
    return Number.isNaN(value.getTime()) ? null : value.toISOString();
  return text(value);
}

function isoDate(value: unknown): string | null {
  if (isDate(value))
    return Number.isNaN(value.getTime())
      ? null
      : value.toISOString().slice(0, 10);
  return text(value);
}

function inscriptionOf(id: LooseId): string | null {
  if (!id) return null;
  return text(id.CNPJ) ?? text(id.CPF) ?? text(id.NIF);
}

const sameInscription = (id: LooseId, company: string) => {
  const found = inscriptionOf(id);
  return found !== null && keyInscription(found) === company;
};

export type ReceivedNfseDetails = Omit<
  ReceivedNfseView,
  'id' | 'accessKey' | 'nsu' | 'generatedAt' | 'cancelled'
>;

/** What the list shows of a received note, read from its XML. Never throws: an unreadable XML shows blanks. */
export function readReceivedNfse(
  xml: string,
  companyTaxId: string,
): ReceivedNfseDetails {
  const company = keyInscription(companyTaxId);
  let nfse: LooseNfse;
  try {
    nfse = parseNfseXml(xml) as unknown as LooseNfse;
  } catch {
    return {
      role: 'other',
      number: null,
      issuedAt: null,
      competenceDate: null,
      issuer: { taxId: null, name: null },
      amount: null,
      netAmount: null,
      serviceCode: null,
      description: null,
    };
  }
  const info = nfse?.infNFSe ?? {};
  const dps = info.DPS?.infDPS ?? {};
  const role: ReceivedNfseRole = sameInscription(
    dps.toma?.identificador,
    company,
  )
    ? 'taker'
    : sameInscription(dps.interm?.identificador, company)
      ? 'intermediary'
      : 'other';
  return {
    role,
    number: text(info.nNFSe),
    issuedAt: isoDateTime(dps.dhEmi) ?? isoDateTime(info.dhProc),
    competenceDate: isoDate(dps.dCompet),
    issuer: {
      taxId: inscriptionOf(dps.prest?.identificador),
      name: text(dps.prest?.xNome) ?? text(info.emit?.xNome),
    },
    amount: amount(dps.valores?.vServPrest?.vServ),
    netAmount: amount(info.valores?.vLiq),
    serviceCode: text(dps.serv?.cServ?.cTribNac),
    description:
      text(dps.serv?.cServ?.xDescServ) ??
      text(info.xTribMun) ??
      text(info.xTribNac),
  };
}

/** File name for a download: the note number when known, the access key otherwise. */
export function receivedFileName(
  document: { accessKey: string; xml: string },
  extension: 'xml' | 'pdf',
): string {
  const number = /<nNFSe>\s*([0-9A-Za-z]+)\s*<\/nNFSe>/.exec(document.xml)?.[1];
  return `nfse-recebida-${number ?? document.accessKey}.${extension}`;
}
