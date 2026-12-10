import { portalNfseXml } from '@/modules/invoice/domain/fiscal/__fixtures__/portal-nfse-xml';
import {
  issuerInscriptionOf,
  keyInscription,
  readReceivedNfse,
  receivedFileName,
} from './received-nfse';

const PROVIDER = '61469487000140';
const TAKER = '11222333000181';

const note = (customer: { customerCnpj?: string; customerCpf?: string }) =>
  portalNfseXml({
    providerCnpj: PROVIDER,
    ...customer,
    amount: '1500.00',
    competenceDate: '2026-11-30',
    series: '1',
    number: 7,
  });

describe('received NFS-e', () => {
  it('reads what the list shows from the XML', () => {
    const view = readReceivedNfse(
      note({ customerCnpj: TAKER }),
      '11.222.333/0001-81',
    );
    expect(view).toEqual({
      role: 'taker',
      number: '1',
      issuedAt: expect.any(String),
      competenceDate: '2026-11-30',
      issuer: {
        taxId: PROVIDER,
        name: 'GREENFLOW DESENVOLVIMENTO DE SOFTWARE LTDA',
      },
      amount: 1500,
      netAmount: 49.9,
      serviceCode: '010301',
      description: expect.stringContaining('Processamento de dados'),
    });
    expect(Number.isNaN(Date.parse(view.issuedAt!))).toBe(false);
  });

  it('matches a taker CPF against the company inscription', () => {
    expect(
      readReceivedNfse(note({ customerCpf: '11144477735' }), '111.444.777-35')
        .role,
    ).toBe('taker');
  });

  it('says other when the company is not the taker', () => {
    expect(readReceivedNfse(note({ customerCnpj: TAKER }), PROVIDER).role).toBe(
      'other',
    );
  });

  it('shows blanks instead of failing on an unreadable XML', () => {
    const view = readReceivedNfse('<not-a-note/>', TAKER);
    expect(view.number).toBeNull();
    expect(view.amount).toBeNull();
    expect(view.role).toBe('other');
  });

  it('writes the inscription the way the access key does', () => {
    expect(keyInscription('11.222.333/0001-81')).toBe(TAKER);
    expect(keyInscription('111.444.777-35')).toBe('00011144477735');
    expect(keyInscription('12.abc.345/01de-35')).toBe('12ABC34501DE35');
    expect(
      issuerInscriptionOf('35347082261469487000140000000000000126108864415221'),
    ).toBe(PROVIDER);
  });

  it('names the download after the note number', () => {
    expect(
      receivedFileName({ accessKey: 'KEY', xml: '<nNFSe>42</nNFSe>' }, 'pdf'),
    ).toBe('nfse-recebida-42.pdf');
    expect(receivedFileName({ accessKey: 'KEY', xml: '<x/>' }, 'xml')).toBe(
      'nfse-recebida-KEY.xml',
    );
  });
});
