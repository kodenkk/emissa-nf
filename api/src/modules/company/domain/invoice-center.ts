import { createHash } from 'node:crypto';
import { XMLParser } from 'fast-xml-parser';
import { isISO8601 } from 'class-validator';
import type { IssuerKind } from './company';

export type Note = {
  key: string;
  model: 'NF-e' | 'NFS-e';
  date: string;
  number: string;
  name: string;
  cents: number;
  identity: 'cpf' | 'cnpj';
  direction: 'issued' | 'received';
  cancelled: boolean;
  payer?: 'pf' | 'pj';
  summary?: boolean;
};
export type CenterNote = Note & {
  id: string;
  source: 'emissa' | 'adn' | 'sefaz' | 'simulation';
};
export type Change = { key: string; cancelled: boolean; note?: Note };
type Party = { CPF?: string; CNPJ?: string; xNome?: string };
type NfseXml = {
  NFSe?: {
    infNFSe?: {
      nNFSe: string;
      emit?: Party;
      DPS?: {
        infDPS?: {
          dCompet: string;
          prest?: Party;
          toma?: Party;
          valores?: { vServPrest?: { vServ: string } };
        };
      };
    };
  };
};
type NfeXml = {
  nfeProc?: {
    NFe?: {
      infNFe?: {
        ide: { nNF: string; dhEmi: string; mod: string; tpAmb: string };
        emit: Party;
        dest?: Party;
        total: { ICMSTot: { vNF: string } };
      };
    };
    protNFe?: { infProt?: { chNFe: string; cStat: string; tpAmb: string } };
  };
  resNFe?: Party & {
    chNFe: string;
    dhEmi: string;
    vNF: string;
    cSitNFe: string;
  };
  procEventoNFe?: {
    retEvento?: {
      infEvento?: {
        tpEvento: string;
        chNFe: string;
        cStat: string;
        tpAmb: string;
      };
    };
  };
  resEvento?: { tpEvento: string; chNFe: string };
};
const parser = new XMLParser({
  removeNSPrefix: true,
  parseTagValue: false,
  processEntities: false,
});
export function parseXml<T>(xml: string): T {
  if (/<!DOCTYPE|<!ENTITY/i.test(xml)) throw new Error('XML inválido');
  return parser.parse(xml) as T;
}
const tax = (p?: Party) => (p?.CNPJ || p?.CPF || '').toUpperCase();
const identity = (id: string) =>
  id.length === 11 ? ('cpf' as const) : ('cnpj' as const);
function matches(own: string, from?: Party, to?: Party) {
  const issuer = tax(from),
    recipient = tax(to);
  return (
    !!own &&
    !!issuer &&
    (issuer === own || recipient === own) &&
    issuer !== recipient
  );
}
function validTotal(cents: number, date: string) {
  return (
    Number.isSafeInteger(cents) &&
    cents > 0 &&
    /^20\d\d-\d\d-\d\d$/.test(date) &&
    isISO8601(date, { strict: true })
  );
}
function build(
  model: Note['model'],
  key: string,
  own: string,
  from: Party | undefined,
  to: Party | undefined,
  number: string,
  date: string,
  amount: string,
  cancelled = false,
): Note | undefined {
  if (!matches(own, from, to)) return;
  const issued = tax(from) === own;
  const counter = issued ? to : from;
  const cents = Math.round(Number(amount) * 100);
  if (!validTotal(cents, date)) return;
  return {
    model,
    key,
    date,
    number: String(number || ''),
    cents,
    cancelled,
    name: String(counter?.xNome || '').slice(0, 140),
    identity: identity(own),
    direction: issued ? 'issued' : 'received',
    ...(issued && tax(to)
      ? { payer: tax(to).length === 11 ? 'pf' : 'pj' }
      : {}),
  };
}
export function adnNote(
  xml: string,
  key: string,
  own: string,
  cancelled = false,
) {
  const info = parseXml<NfseXml>(xml).NFSe?.infNFSe;
  const d = info?.DPS?.infDPS;
  if (!d || !info || !d.valores?.vServPrest) return;
  return build(
    'NFS-e',
    key,
    own,
    d.prest ?? info.emit,
    d.toma,
    info.nNFSe,
    d.dCompet,
    d.valores.vServPrest.vServ,
    cancelled,
  );
}
function cancelKey(data: NfeXml) {
  const e = data.procEventoNFe?.retEvento?.infEvento;
  if (
    e?.tpAmb === '2' &&
    e.tpEvento === '110111' &&
    ['135', '155'].includes(e.cStat)
  )
    return e.chNFe;
  if (data.resEvento?.tpEvento === '110111') return data.resEvento.chNFe;
}
function model55(key?: string): key is string {
  return !!key && /^\d{44}$/.test(key) && key.slice(20, 22) === '55';
}
function authorized(data: NfeXml, own: string) {
  const p = data.nfeProc?.protNFe?.infProt;
  const n = data.nfeProc?.NFe?.infNFe;
  if (!p || !n || !model55(p.chNFe)) return;
  return readInvoice(p, n, own);
}
type Processed = NonNullable<NfeXml['nfeProc']>;
function readInvoice(
  p: NonNullable<NonNullable<Processed['protNFe']>['infProt']>,
  n: NonNullable<NonNullable<Processed['NFe']>['infNFe']>,
  own: string,
) {
  const key = p.chNFe;
  let note: Note | undefined;
  if (
    p.tpAmb === '2' &&
    n.ide.tpAmb === '2' &&
    n.ide.mod === '55' &&
    ['100', '150'].includes(p.cStat)
  ) {
    note = build(
      'NF-e',
      key,
      own,
      n.emit,
      n.dest,
      n.ide.nNF,
      n.ide.dhEmi.slice(0, 10),
      n.total.ICMSTot.vNF,
    );
  }
  return note;
}
function summary(r: NfeXml['resNFe'], own: string) {
  if (!r || !model55(r.chNFe)) return;
  const key = r.chNFe;
  let note: Note | undefined;
  if (['1', '3'].includes(r.cSitNFe) && tax(r) !== own) {
    // The summary has no recipient. Only display it, never post it to the ledger.
    note = build(
      'NF-e',
      key,
      own,
      r,
      { CNPJ: own },
      String(Number(key.slice(25, 34))),
      r.dhEmi.slice(0, 10),
      r.vNF,
      r.cSitNFe === '3',
    );
    if (note) note.summary = true;
  }
  return note;
}
export function sefazChange(xml: string, own: string): Change | undefined {
  const data = parseXml<NfeXml>(xml);
  const key = cancelKey(data);
  if (model55(key)) return { key, cancelled: true };
  const note = authorized(data, own) ?? summary(data.resNFe, own);
  if (note) return { key: note.key, cancelled: note.cancelled, note };
}
export function mergeNotes(notes: CenterNote[]) {
  const map = new Map<string, CenterNote>();
  for (const note of notes) {
    const key = note.model + ':' + (note.key || note.id);
    const previous = map.get(key);
    const selected =
      previous &&
      (previous.source === 'emissa' ||
        (!previous.summary && note.source !== 'emissa'))
        ? previous
        : note;
    map.set(key, {
      ...selected,
      cancelled: note.cancelled || !!previous?.cancelled,
    });
  }
  return [...map.values()].sort(
    (a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id),
  );
}
const demo = {
  TESTESRV000182: [
    'pfae_services',
    '52998224725',
    'Consultoria Horizonte',
    'Material de escritório',
    780000,
    18500,
  ],
  TESTELOC000115: [
    'pfae_rental',
    '11144477735',
    'Locatário Jardim',
    'Manutenção do imóvel',
    620000,
    36000,
  ],
  TESTEAGR000100: [
    'prpf',
    '12345678909',
    'Cooperativa Vale',
    'Insumos agrícolas',
    1240000,
    235000,
  ],
} as const;
export function simulatedNotes(
  company: string,
  env: string,
  kind: IssuerKind,
  taxId: string,
  month: string,
  enabled: boolean,
): CenterNote[] {
  if (!enabled || env !== 'test' || !Object.hasOwn(demo, taxId)) return [];
  const [profile, cpf, buyer, supplier, income, expense] =
    demo[taxId as keyof typeof demo];
  if (profile !== kind) return [];
  const rural = kind === 'prpf';
  const other = { CPF: '98765432100', xNome: buyer };
  const vendor = { CNPJ: '11222333000181', xNome: supplier };
  const rows: [Party, Party, number, boolean][] = [
    [{ CNPJ: taxId }, other, income, false],
    [vendor, { CPF: cpf }, expense, false],
    [{ CPF: cpf }, other, 145000, false],
    [vendor, { CNPJ: taxId }, 8900, false],
    [vendor, { CPF: cpf }, 41000, true],
    [vendor, other, 9900, false],
  ];
  return rows.flatMap(([from, to, amount, cancelled], i) => {
    const seed = [company, month, i].join('-');
    const hash = createHash('sha256').update(seed).digest('hex');
    const id =
      hash.slice(0, 8) +
      '-' +
      hash.slice(8, 12) +
      '-5' +
      hash.slice(13, 16) +
      '-8' +
      hash.slice(17, 20) +
      '-' +
      hash.slice(20, 32);
    const model = rural || i === 3 ? 'NF-e' : 'NFS-e';
    const key = 'SIM-' + hash.slice(0, 24).toUpperCase();
    for (const own of [cpf, taxId]) {
      const note = build(
        model,
        key,
        own,
        from,
        to,
        'T' + (101 + i),
        month + '-0' + (i + 1),
        String(amount / 100),
        cancelled,
      );
      if (note) return [{ ...note, id, source: 'simulation' as const }];
    }
    return [];
  });
}
