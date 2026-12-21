import { gunzipSync } from 'node:zlib';
import { Agent, request } from 'undici';
import {
  SEFAZ_TRUST_ROOTS,
  extractSoapResult,
} from '@/infra/external/nfe/sefaz/soap-client';
import {
  parseXml,
  sefazChange,
  type Change,
} from '@/modules/company/domain/invoice-center';

const endpoint =
  'https://hom1.nfe.fazenda.gov.br/NFeDistribuicaoDFe/NFeDistribuicaoDFe.asmx';
const namespace = 'http://www.portalfiscal.inf.br/nfe/wsdl/NFeDistribuicaoDFe';
export type Batch = { changes: Change[]; nsu: number; more: boolean };
export type Secret = { pfxBuffer: Buffer; password: string };
export function distributionRequest(id: string, uf: string, nsu: number) {
  if (
    !/^(\d{11}|[A-Z0-9]{12}\d{2})$/.test(id) ||
    !/^\d{2}$/.test(uf) ||
    !Number.isSafeInteger(nsu) ||
    nsu < 0 ||
    nsu >= 1e15
  )
    throw new Error('Identificação inválida');
  const tag = id.length === 11 ? 'CPF' : 'CNPJ';
  return `<soap:Envelope xmlns:soap="http://www.w3.org/2003/05/soap-envelope"><soap:Body><nfeDistDFeInteresse xmlns="${namespace}"><nfeDadosMsg><distDFeInt xmlns="http://www.portalfiscal.inf.br/nfe" versao="1.01"><tpAmb>2</tpAmb><cUFAutor>${uf}</cUFAutor><${tag}>${id}</${tag}><distNSU><ultNSU>${String(nsu).padStart(15, '0')}</ultNSU></distNSU></distDFeInt></nfeDadosMsg></nfeDistDFeInteresse></soap:Body></soap:Envelope>`;
}
type Reply = {
  retDistDFeInt?: {
    tpAmb: string;
    cStat: string;
    ultNSU: string;
    maxNSU: string;
    loteDistDFeInt?: { docZip?: string | string[] };
  };
};
function cursor(result: NonNullable<Reply['retDistDFeInt']>, previous: number) {
  const nsu = Number(result.ultNSU),
    max = Number(result.maxNSU);
  if (
    !/^\d{1,15}$/.test(result.ultNSU) ||
    !/^\d{1,15}$/.test(result.maxNSU) ||
    nsu < previous ||
    nsu > max
  )
    throw new Error('NSU inválido');
  return { nsu, max };
}
function batchFiles(
  result: NonNullable<Reply['retDistDFeInt']>,
  advanced: boolean,
) {
  const zip = result.loteDistDFeInt?.docZip;
  const files = Array.isArray(zip) ? zip : zip ? [zip] : [];
  if (
    files.length > 50 ||
    (result.cStat === '138' && (!files.length || !advanced)) ||
    (result.cStat === '137' && files.length)
  )
    throw new Error('Lote inconsistente');
  return files;
}
export function parseDistribution(
  xml: string,
  own: string,
  previous: number,
): Batch {
  const result = parseXml<Reply>(extractSoapResult(xml) ?? '').retDistDFeInt;
  if (!result || result.tpAmb !== '2' || !['137', '138'].includes(result.cStat))
    throw new Error('Consulta recusada');
  const { nsu, max } = cursor(result, previous);
  const files = batchFiles(result, nsu > previous);
  const changes: Change[] = [];
  for (const file of files) {
    const text = gunzipSync(Buffer.from(file, 'base64'), {
      maxOutputLength: 2_000_000,
    }).toString('utf8');
    const change = sefazChange(text, own);
    if (change) changes.push(change);
  }
  return { nsu, changes, more: files.length > 0 && nsu < max };
}
export async function queryDistribution(
  secret: Secret,
  own: string,
  uf: string,
  nsu: number,
): Promise<Batch> {
  const body = distributionRequest(own, uf, nsu);
  const dispatcher = new Agent({
    connect: {
      pfx: secret.pfxBuffer,
      passphrase: secret.password,
      ca: SEFAZ_TRUST_ROOTS,
      rejectUnauthorized: true,
    },
    maxResponseSize: 8_000_000,
  });
  try {
    const result = await request(endpoint, {
      method: 'POST',
      body,
      dispatcher,
      signal: AbortSignal.timeout(20000),
      headers: {
        'content-type': `application/soap+xml; charset=utf-8; action="${namespace}/nfeDistDFeInteresse"`,
      },
    });
    const xml = await result.body.text();
    if (result.statusCode !== 200) throw new Error('Consulta indisponível');
    return parseDistribution(xml, own, nsu);
  } finally {
    await dispatcher.close();
  }
}
