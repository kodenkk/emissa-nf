import { BadGatewayException } from '@nestjs/common';
import { isISO8601 } from 'class-validator';
import Decimal from 'decimal.js';

type Fields = Record<string, unknown>;
export type AnnualQuota = {
  year: string;
  due: string;
  date: string;
  principal: number;
  fine: number;
  interest: number;
  total: number;
};

export const invalidQuota = () =>
  new BadGatewayException({
    code: 'SICALC_QUOTA_INVALID',
    message:
      'Não foi possível validar a receita, os valores ou o documento da cota anual.',
  });

function fields(value: unknown): Fields {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw invalidQuota();
  return value as Fields;
}

function day(value: unknown) {
  if (
    typeof value !== 'string' ||
    !/^\d{4}-\d{2}-\d{2}(?:T|$)/.test(value) ||
    !isISO8601(value, { strict: true })
  )
    throw invalidQuota();
  return value.slice(0, 10);
}

function cents(value: unknown) {
  if (
    (typeof value !== 'string' && typeof value !== 'number') ||
    !/^\d{1,14}(?:\.\d{1,2})?$/.test(String(value))
  )
    throw invalidQuota();
  const amount = new Decimal(value).mul(100).toNumber();
  if (!Number.isSafeInteger(amount)) throw invalidQuota();
  return amount;
}

// The support service may return historical extensions. Match the tax period,
// not the date the guide is requested, and never guess between candidates.
export function quotaRequest(support: Fields, q: AnnualQuota) {
  const revenue = fields(support.receita);
  if (
    !['0211', '211', 211].includes(revenue.codigoReceita as string | number) ||
    !Array.isArray(revenue.extensoes)
  )
    throw invalidQuota();
  const entries = revenue.extensoes.map(fields);
  // Sicalc documents both grouped extensions and three separate attribute blocks.
  const groups: Fields[] =
    entries.length === 3 &&
    entries[0].obrigatorios &&
    !entries[0].informacoes &&
    entries[1].opcionais &&
    entries[2].informacoes
      ? [
          {
            obrigatorios: entries[0].obrigatorios,
            informacoes: entries[2].informacoes,
          },
        ]
      : entries;
  const end = q.year + '-12-31';
  const eligible = groups.filter((g) => {
    const info = fields(g.informacoes);
    return (
      info.pf === true &&
      info.calculado === true &&
      info.manual !== true &&
      info.tipoPeriodoApuracao === 'AN' &&
      (info.criacao == null || day(info.criacao) <= end) &&
      (info.extincao == null || day(info.extincao) >= end)
    );
  });
  if (eligible.length !== 1) throw invalidQuota();
  const required = fields(eligible[0].obrigatorios);
  const extension = fields(eligible[0].informacoes).codigoReceitaExtensao;
  if (
    (typeof extension !== 'string' && typeof extension !== 'number') ||
    !/^\d{1,2}$/.test(String(extension)) ||
    required.referencia ||
    required.numeroReferencia ||
    (required.cota && required.vencimento)
  )
    throw invalidQuota();
  return {
    codigoReceita: '0211',
    codigoReceitaExtensao: String(extension).padStart(2, '0'),
    tipoPA: 'AN',
    dataPA: q.year,
    ...(required.cota === true
      ? { cota: '1' }
      : { vencimento: q.due + 'T00:00:00' }),
    valorImposto: new Decimal(q.principal).div(100).toFixed(2),
    dataConsolidacao: q.date + 'T00:00:00',
  };
}

export function validateQuota(result: Fields, q: AnnualQuota) {
  const summary = fields(result.consolidado);
  const principal = cents(summary.valorPrincipalMoedaCorrente);
  const fine = cents(summary.valorMultaMora);
  const interest = cents(summary.valorJuros);
  const total = cents(summary.valorTotalConsolidado);
  if (
    principal !== q.principal ||
    fine !== q.fine ||
    interest !== q.interest ||
    total !== q.total ||
    total !== principal + fine + interest ||
    day(summary.dataArrecadacaoConsolidacao) !== q.date ||
    day(summary.dataValidadeCalculo) < q.date
  )
    throw invalidQuota();
  if (typeof result.darf !== 'string') throw invalidQuota();
  const pdf = result.darf.replace(/\s/g, '');
  const bytes = Buffer.from(pdf, 'base64');
  if (
    bytes.toString('base64') !== pdf ||
    !/^%PDF-\d\.\d/.test(bytes.subarray(0, 8).toString('latin1')) ||
    !/%%EOF\s*$/.test(bytes.subarray(-1024).toString('latin1'))
  )
    throw invalidQuota();
  return { pdf, total };
}

// Some responses include an echo of the request. A conflicting echo is never acceptable.
export function checkQuotaEcho(
  response: Fields,
  cpf: string,
  service: string,
  sent: Fields,
) {
  if (response.contribuinte !== undefined) {
    const person = fields(response.contribuinte);
    if (person.numero !== cpf || (person.tipo !== 1 && person.tipo !== '1'))
      throw invalidQuota();
  }
  if (response.pedidoDados === undefined) return;
  const request = fields(response.pedidoDados);
  if (request.idSistema !== 'SICALC' || request.idServico !== service)
    throw invalidQuota();
  if (request.dados == null) return;
  let echo: Fields;
  try {
    echo = fields(
      typeof request.dados === 'string'
        ? JSON.parse(request.dados)
        : request.dados,
    );
  } catch {
    throw invalidQuota();
  }
  for (const key of [
    'codigoReceita',
    'codigoReceitaExtensao',
    'dataPA',
    'tipoPA',
    'dataConsolidacao',
    'vencimento',
    'cota',
  ]) {
    if (key in echo && String(echo[key]) !== String(sent[key]))
      throw invalidQuota();
  }
  if (
    'valorImposto' in echo &&
    cents(echo.valorImposto) !== cents(sent.valorImposto)
  )
    throw invalidQuota();
}
