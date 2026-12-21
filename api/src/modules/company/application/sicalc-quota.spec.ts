import { checkQuotaEcho, quotaRequest, validateQuota } from './sicalc-quota';

const quota = {
  year: '2026',
  date: '2027-06-02',
  due: '2027-05-20',
  principal: 100000,
  fine: 4290,
  interest: 1000,
  total: 105290,
};
const info = {
  pf: true,
  calculado: true,
  tipoPeriodoApuracao: 'AN',
  codigoReceitaExtensao: 2,
  criacao: '2024-01-01T00:00:00',
};
const extension = {
  obrigatorios: { cota: true, vencimento: false },
  informacoes: info,
};
const support = (
  extensoes: unknown[],
  codigoReceita: string | number = 211,
) => ({ receita: { codigoReceita, extensoes } });
const payload = quotaRequest(support([extension]), quota);
const pdf = Buffer.from('%PDF-1.4\nfixture\n%%EOF\n').toString('base64');
const result = {
  darf: pdf,
  consolidado: {
    valorPrincipalMoedaCorrente: '1000.00',
    valorMultaMora: 42.9,
    valorJuros: '10',
    valorTotalConsolidado: 1052.9,
    dataArrecadacaoConsolidacao: '2027-06-02T00:00:00',
    dataValidadeCalculo: '2027-06-30T00:00:00',
  },
};

describe('Sicalc 0211', () => {
  it('uses the one applicable PF extension and mutually exclusive cota/vencimento', () => {
    expect(payload).toEqual({
      codigoReceita: '0211',
      codigoReceitaExtensao: '02',
      dataPA: '2026',
      tipoPA: 'AN',
      cota: '1',
      dataConsolidacao: '2027-06-02T00:00:00',
      valorImposto: '1000.00',
    });
    const data = quotaRequest(
      support(
        [
          { obrigatorios: { vencimento: true } },
          { opcionais: {} },
          { informacoes: info },
        ],
        '0211',
      ),
      quota,
    );
    expect(data.vencimento).toBe('2027-05-20T00:00:00');
    expect(data).not.toHaveProperty('cota');
    const expired = {
      ...extension,
      informacoes: { ...info, extincao: '2025-12-31' },
    };
    expect(quotaRequest(support([expired, extension]), quota)).toEqual(payload);
  });
  it.each([
    support([extension], '0190'),
    support([]),
    support([extension, extension]),
    support([{ ...extension, obrigatorios: { cota: true, vencimento: true } }]),
    ...[
      { pf: false },
      { calculado: false },
      { manual: true },
      { tipoPeriodoApuracao: 'ME' },
      { codigoReceitaExtensao: null },
      { criacao: '2027-01-01' },
    ].map((change) =>
      support([{ ...extension, informacoes: { ...info, ...change } }]),
    ),
  ])('refuses an incompatible or ambiguous support reply %#', (data) => {
    expect(() => quotaRequest(data, quota)).toThrow();
  });
  it('returns only a matching PDF and total in cents', () => {
    expect(validateQuota(result, quota)).toEqual({ pdf, total: 105290 });
    expect(() =>
      validateQuota(
        { ...result, darf: Buffer.from('%PDF-1.4').toString('base64') },
        quota,
      ),
    ).toThrow();
    expect(() =>
      validateQuota({ ...result, darf: 'not a PDF' }, quota),
    ).toThrow();
  });
  it.each([
    { valorPrincipalMoedaCorrente: 999.99 },
    { valorMultaMora: 42.89 },
    { valorJuros: 9.99 },
    { valorTotalConsolidado: 1052.91 },
    { valorMultaMora: 41.9, valorJuros: 11 },
    { valorMultaMora: null },
    { valorJuros: -1 },
    { valorJuros: true },
    { valorJuros: '1e1' },
    { valorJuros: 10.001 },
    { valorTotalConsolidado: 'NaN' },
    { valorPrincipalMoedaCorrente: '1000,00' },
    { dataArrecadacaoConsolidacao: '2027-06-01' },
    { dataValidadeCalculo: '2027-06-01' },
    { dataValidadeCalculo: '2027-06-31' },
  ])('rejects mismatched or malformed consolidated fields %#', (change) => {
    expect(() =>
      validateQuota(
        { ...result, consolidado: { ...result.consolidado, ...change } },
        quota,
      ),
    ).toThrow();
  });
  it('refuses a reply echoed for another taxpayer, tax or year', () => {
    const id = 'CONSOLIDARGERARDARF51';
    const check = (numero: string, data: object) =>
      checkQuotaEcho(
        {
          contribuinte: { tipo: 1, numero },
          pedidoDados: {
            idSistema: 'SICALC',
            idServico: id,
            dados: JSON.stringify(data),
          },
        },
        '99999999999',
        id,
        payload,
      );
    expect(() => check('99999999999', payload)).not.toThrow();
    expect(() => check('00000000000', payload)).toThrow();
    expect(() =>
      check('99999999999', { ...payload, codigoReceita: '0190' }),
    ).toThrow();
    expect(() =>
      check('99999999999', { ...payload, dataPA: '2025' }),
    ).toThrow();
  });
});
