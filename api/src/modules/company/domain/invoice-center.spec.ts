import { gzipSync } from 'node:zlib';
import { portalNfseXml } from '@/modules/invoice/domain/fiscal/__fixtures__/portal-nfse-xml';
import {
  parseDistribution,
  distributionRequest,
} from '@/modules/portal-sync/application/individual-distribution';
import {
  adnNote,
  mergeNotes,
  simulatedNotes,
  sefazChange,
} from './invoice-center';
import { assess } from './individual-assessment';
import { validateEntry, type StoredEntry } from './individual-record';

const cpf = '11144477735',
  cnpj = '11222333000181';
const key = '51261211222333000181550010000000231000000000';
describe('central de notas', () => {
  it.each([
    ['pfae_services', 'TESTESRV000182', 'service', 780000],
    ['pfae_rental', 'TESTELOC000115', 'rent', 620000],
    ['prpf', 'TESTEAGR000100', 'rural', 1240000],
  ] as const)(
    'matches both identities once and reconciles %s',
    (kind, id, field, income) => {
      const load = (env = 'test', enabled = true) =>
        simulatedNotes('company', env, kind, id, '2026-02', enabled);
      expect(load('live')).toHaveLength(0);
      expect(load('test', false)).toHaveLength(0);
      const notes = load();
      expect(notes).toHaveLength(5);
      expect(mergeNotes([...notes, ...load()])).toHaveLength(5);
      expect(
        mergeNotes([
          notes[0],
          { ...notes[0], source: 'emissa', id: 'known' },
          { ...notes[0], cancelled: true },
        ]),
      ).toMatchObject([{ id: 'known', cancelled: true }]);
      expect(new Set(notes.map((n) => n.direction + n.identity)).size).toBe(4);
      const rows: StoredEntry[] = [];
      for (const n of notes.slice(0, 2)) {
        const details = validateEntry(
          kind,
          {
            kind: n.direction === 'issued' ? 'income' : 'expense',
            documentId: n.id,
            name: n.name,
            date: n.date,
            amount: n.cents,
            paidOn: '2026-03-02',
            ...(n.payer
              ? { payer: n.payer }
              : kind !== 'pfae_rental'
                ? { deductible: true }
                : {}),
          },
          n.id,
          rows,
        );
        rows.push({ id: n.id, version: 1, details });
        expect(() => validateEntry(kind, details, 'duplicate', rows)).toThrow();
      }
      const result = assess(2026, [{ kind, records: rows }]);
      if (!result.supported) throw new Error();
      expect(result.months[1][field]).toBe(0);
      expect(result.months[2][field]).toBe(income);
      expect(result.months[2].ruralExpenses).toBe(kind === 'prpf' ? 235000 : 0);
      expect(result.months[2].cashExpenses).toBe(
        kind === 'pfae_services' ? 18500 : 0,
      );
    },
  );
  it('reads national NFS-e in either direction, ignoring unrelated identities', () => {
    const xml = portalNfseXml({
      providerCnpj: cnpj,
      customerCpf: cpf,
      amount: '358.90',
      competenceDate: '2026-01-04',
      series: '1',
      number: 1,
    });
    expect(adnNote(xml, 'key', cnpj)).toMatchObject({
      direction: 'issued',
      identity: 'cnpj',
      cents: 35890,
      payer: 'pf',
    });
    expect(adnNote(xml, 'key', cpf, true)).toMatchObject({
      direction: 'received',
      identity: 'cpf',
      cancelled: true,
    });
    expect(adnNote(xml, 'key', '12345678909')).toBeUndefined();
  });
  it('restricts the request to test and uses a separate tag per holder', () => {
    expect(distributionRequest(cpf, '51', 12)).toContain(
      '<CPF>' + cpf + '</CPF><distNSU><ultNSU>000000000000012',
    );
    expect(distributionRequest(cnpj, '51', 0)).toContain(
      '<tpAmb>2</tpAmb><cUFAutor>51</cUFAutor><CNPJ>',
    );
    expect(() => distributionRequest('<invalid>', '51', 0)).toThrow();
  });
  it('reads a compressed DF-e batch, does not lose leading zeros and rejects wrong environment, rollback and corrupted payload', () => {
    const xml = `<nfeProc><NFe><infNFe><ide><mod>55</mod><nNF>23</nNF><dhEmi>2026-01-12T10:20:00-04:00</dhEmi><tpAmb>2</tpAmb></ide><emit><CNPJ>${cnpj}</CNPJ><xNome>Loja</xNome></emit><dest><CPF>${cpf}</CPF></dest><total><ICMSTot><vNF>108.02</vNF></ICMSTot></total></infNFe></NFe><protNFe><infProt><chNFe>${key}</chNFe><tpAmb>2</tpAmb><cStat>100</cStat></infProt></protNFe></nfeProc>`;
    const zip = gzipSync(xml).toString('base64');
    const response = `<soap:Envelope><soap:Body><nfeDistDFeInteresseResponse><nfeDistDFeInteresseResult><retDistDFeInt><tpAmb>2</tpAmb><cStat>138</cStat><ultNSU>00003</ultNSU><maxNSU>4</maxNSU><loteDistDFeInt><docZip NSU="00003">${zip}</docZip></loteDistDFeInt></retDistDFeInt></nfeDistDFeInteresseResult></nfeDistDFeInteresseResponse></soap:Body></soap:Envelope>`;
    expect(parseDistribution(response, cpf, 2)).toMatchObject({
      nsu: 3,
      more: true,
      changes: [
        { key, note: { direction: 'received', identity: 'cpf', cents: 10802 } },
      ],
    });
    expect(sefazChange(xml, cnpj)?.note?.direction).toBe('issued');
    expect(sefazChange(xml, '52998224725')).toBeUndefined();
    expect(() =>
      parseDistribution(response.replace('>2<', '>1<'), cpf, 2),
    ).toThrow();
    expect(() => parseDistribution(response, cpf, 4)).toThrow();
    expect(() =>
      parseDistribution(response.replace(zip, '!!!!'), cpf, 2),
    ).toThrow();
    expect(
      sefazChange(
        `<resEvento><chNFe>${key}</chNFe><tpEvento>110111</tpEvento></resEvento>`,
        cpf,
      ),
    ).toEqual({ key, cancelled: true });
  });
});
