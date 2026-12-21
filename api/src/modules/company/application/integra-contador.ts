import {
  BadGatewayException,
  ForbiddenException,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { readFile } from 'node:fs/promises';
import { request, type RequestOptions } from 'node:https';
import { X509Certificate } from 'node:crypto';
import { SignedXml } from 'xml-crypto';
import type { AuthContext } from '@/modules/auth/auth-context';
import { executionEnvironment } from '@/modules/auth/execution-environment.guard';
import { loadCertificate } from '@/infra/external/nfe/sefaz/certificate-loader';
import { isISO8601 } from 'class-validator';
import { IntegraStore, isOperator, type Binding } from './integra-store';
import {
  checkQuotaEcho,
  quotaRequest,
  validateQuota,
  type AnnualQuota,
} from './sicalc-quota';

type Cert = ReturnType<typeof loadCertificate>;
const unavailable = () =>
  new BadGatewayException(
    'Sem confirmação do Integra Contador. Confira a situação no e-CAC.',
  );
const gateway = 'https://gateway.apiserpro.serpro.gov.br/integra-contador/v1/';
const services = {
  OBTERPROCURACAO41: 'Consultar',
  CONSXMLDECLARACAO38: 'Consultar',
  TRANSDECLARACAO310: 'Declarar',
  CONSRECIBO32: 'Consultar',
  GERARGUIA31: 'Emitir',
  CONSULTAAPOIORECEITAS52: 'Apoiar',
  CONSOLIDARGERARDARF51: 'Emitir',
} as const;
type Service = keyof typeof services;
type Reply = Record<string, unknown>;

function post(
  url: string,
  body: string,
  options: RequestOptions,
): Promise<Reply> {
  return new Promise((resolve, reject) => {
    const req = request(
      url,
      { ...options, method: 'POST', signal: AbortSignal.timeout(25000) },
      (res) => {
        const chunks: Buffer[] = [];
        let length = 0;
        res.on('error', () => reject(unavailable()));
        res.on('data', (chunk: Buffer) => {
          length += chunk.length;
          if (length > 16 * 1024 * 1024) res.destroy(unavailable());
          else chunks.push(chunk);
        });
        res.on('end', () => {
          try {
            if (res.statusCode !== 200) throw unavailable();
            const parsed = JSON.parse(Buffer.concat(chunks).toString());
            if (!parsed || typeof parsed !== 'object') throw unavailable();
            resolve(parsed);
          } catch {
            reject(unavailable());
          }
        });
      },
    );
    req.on('error', () => reject(unavailable()));
    req.end(body);
  });
}

export function signDctf(xml: string, cert: Cert) {
  try {
    // The DCTFWeb trial uses lowercase id. Preserve the source XML and
    // reject ambiguous references before xml-crypto selects an attribute.
    const tags = xml.match(/<(?:[\w.-]+:)?ConteudoDeclaracao\b[^>]*>/g);
    if (
      /<!DOCTYPE|<!ENTITY|<(?:[\w.-]+:)?Signature\b/i.test(xml) ||
      tags?.length !== 1 ||
      tags[0].match(/\s(?:Id|ID|id)\s*=/g)?.length !== 1 ||
      !/\s[Ii]d\s*=\s*(["'])[\w.-]+\1/.test(tags[0])
    )
      throw Error();
    const leaf = new X509Certificate(cert.certPem);
    const canonical = 'http://www.w3.org/TR/2001/REC-xml-c14n-20010315';
    const signer = new SignedXml({
      privateKey: cert.keyPem,
      canonicalizationAlgorithm: canonical,
      signatureAlgorithm: 'http://www.w3.org/2001/04/xmldsig-more#rsa-sha256',
      getKeyInfoContent: () =>
        '<X509Data><X509Certificate>' +
        leaf.raw.toString('base64') +
        '</X509Certificate></X509Data>',
    });
    const xpath = "//*[local-name()='ConteudoDeclaracao']";
    signer.addReference({
      xpath,
      transforms: [
        'http://www.w3.org/2000/09/xmldsig#enveloped-signature',
        canonical,
      ],
      digestAlgorithm: 'http://www.w3.org/2001/04/xmlenc#sha256',
    });
    signer.computeSignature(xml, {
      location: { reference: xpath, action: 'after' },
    });
    const signature = signer.getSignatureXml();
    const signed = xml.replace(
      /<\/(?:[\w.-]+:)?ConteudoDeclaracao\s*>/,
      (end) => end + signature,
    );
    const check = new SignedXml({ publicCert: leaf.toString() });
    check.loadSignature(signature);
    if (!check.checkSignature(signed)) throw Error();
    return Buffer.from(signed).toString('base64');
  } catch {
    throw new ServiceUnavailableException(
      'Assinatura da DCTFWeb inválida. Confira o XML e o certificado.',
    );
  }
}
function content(value: unknown) {
  if (typeof value !== 'string' || !/^[\da-zA-Z+/\s]+=*$/.test(value))
    throw unavailable();
  return Buffer.from(value, 'base64');
}
export function pdf(value: unknown) {
  const file = content(value);
  if (file.subarray(0, 5).toString() !== '%PDF-') throw unavailable();
  return file.toString('base64');
}
export function decodeData(response: Reply, id: Service) {
  if (Number(response.status) !== 200 || typeof response.dados !== 'string')
    throw unavailable();
  const raw = response.dados.trim();
  let value: unknown = raw;
  try {
    if (raw.startsWith('{') || raw.startsWith('"')) {
      // Receipt identifiers are opaque, including those returned as JSON numbers.
      value = JSON.parse(
        raw.replace(/("NumeroRecibo"\s*:\s*)(\d+)(?=\s*[,}])/, '$1"$2"'),
      );
    }
  } catch {
    throw unavailable();
  }
  if (value && typeof value === 'object' && !Array.isArray(value))
    return value as Reply;
  return {
    [id === 'CONSXMLDECLARACAO38' ? 'XMLStringBase64' : 'PDFByteArrayBase64']:
      value,
  };
}

export function dctfExpiry(reply: Reply) {
  if (Number(reply.status) !== 200 || typeof reply.dados !== 'string')
    throw unavailable();
  let rows: unknown;
  try {
    rows = JSON.parse(reply.dados);
  } catch {
    throw unavailable();
  }
  if (!Array.isArray(rows)) throw unavailable();
  let latest: string | null = null;
  for (const row of rows) {
    if (
      !Array.isArray(row?.sistemas) ||
      typeof row.dtexpiracao !== 'string' ||
      !/^\d{8}$/.test(row.dtexpiracao)
    )
      throw unavailable();
    const date =
      row.dtexpiracao.slice(0, 4) +
      '-' +
      row.dtexpiracao.slice(4, 6) +
      '-' +
      row.dtexpiracao.slice(6);
    if (!isISO8601(date, { strict: true })) throw unavailable();
    const found = row.sistemas.some(
      (v: unknown) =>
        typeof v === 'string' &&
        /^(?:00103\s*-\s*)?(?:acessar o sistema )?dctfweb$|^00103$/i.test(
          v.trim(),
        ),
    );
    if (found && (!latest || date > latest)) latest = date;
  }
  return latest;
}

export async function readA1(b: Binding) {
  try {
    const cert = loadCertificate(
      b.pfxFile ? await readFile(b.pfxFile) : Buffer.from(b.pfx!, 'base64'),
      b.passphrase,
    );
    if (
      cert.cnpj !== b.contractor ||
      cert.notAfter.getTime() <= Date.now() ||
      Date.parse(new X509Certificate(cert.certPem).validFrom) > Date.now()
    )
      throw Error();
    return cert;
  } catch {
    throw new ServiceUnavailableException(
      'Confira a credencial do procurador.',
    );
  }
}
@Injectable()
export class IntegraContador {
  constructor(private readonly store: IntegraStore) {}
  async binding(company: string, auth: AuthContext): Promise<Binding | null> {
    if (executionEnvironment(auth) !== 'live' || !isOperator(auth)) return null;
    company = company.toLowerCase();
    const entry =
      (await this.store.legacy(company, auth)) ??
      (await this.store.read(company, auth));
    if (
      !entry ||
      entry.operatorId !== auth.authUserId ||
      (entry.certificateUntil &&
        Date.parse(entry.certificateUntil) <= Date.now())
    )
      return null;
    return entry;
  }
  async connect(binding: Binding | null) {
    if (!binding) throw new ForbiddenException();
    const b = binding;
    const cert = await readA1(b);
    const token = await post(
      'https://autenticacao.sapi.serpro.gov.br/authenticate',
      'grant_type=client_credentials',
      {
        key: cert.keyPem,
        cert: cert.certPem,
        headers: {
          'Role-Type': 'TERCEIROS',
          'Content-Type': 'application/x-www-form-urlencoded',
          Authorization:
            'Basic ' +
            Buffer.from(b.consumerKey + ':' + b.consumerSecret).toString(
              'base64',
            ),
        },
      },
    );
    if (
      typeof token.access_token !== 'string' ||
      typeof token.jwt_token !== 'string'
    )
      throw unavailable();
    const headers = {
      'Content-Type': 'application/json',
      Authorization: 'Bearer ' + token.access_token,
      jwt_token: token.jwt_token,
    };
    const author = { numero: b.contractor, tipo: 2 };
    async function invoke(id: Service, data: Reply) {
      const grant = id === 'OBTERPROCURACAO41';
      const sicalc =
        id === 'CONSOLIDARGERARDARF51' || id === 'CONSULTAAPOIORECEITAS52';
      const body = JSON.stringify({
        contratante: author,
        autorPedidoDados: author,
        contribuinte: { numero: b.cpf, tipo: 1 },
        pedidoDados: {
          idSistema: grant ? 'PROCURACOES' : sicalc ? 'SICALC' : 'DCTFWEB',
          idServico: id,
          versaoSistema: grant ? '1' : sicalc ? '2.9' : '1.0',
          dados: JSON.stringify(data),
        },
      });
      const response = await post(gateway + services[id], body, { headers });
      if (grant) return { dctfUntil: dctfExpiry(response) } as Reply;
      const result = decodeData(response, id);
      if (sicalc && data.codigoReceita === '0211')
        checkQuotaEcho(response, b.cpf, id, data);
      return result;
    }
    const pa = (period: string) => ({
      categoria: 'PF_MENSAL',
      anoPA: period.slice(0, 4),
      mesPA: period.slice(5),
    });
    return {
      async grants() {
        const data = await invoke('OBTERPROCURACAO41', {
          outorgante: b.cpf,
          tipoOutorgante: '1',
          outorgado: b.contractor,
          tipoOutorgado: '2',
        });
        return data.dctfUntil as string | null;
      },
      async xml(period: string) {
        const result = await invoke('CONSXMLDECLARACAO38', pa(period));
        const xml = content(result.XMLStringBase64).toString('utf8');
        if (
          !/<(?:[\w.-]+:)?ConteudoDeclaracao\b/.test(xml) ||
          /<!DOCTYPE|<!ENTITY|\uFFFD/i.test(xml)
        )
          throw unavailable();
        return xml;
      },
      sign: (xml: string) => signDctf(xml, cert),
      async deliver(period: string, signed: string) {
        const { NumeroRecibo } = await invoke('TRANSDECLARACAO310', {
          ...pa(period),
          xmlAssinadoBase64: signed,
        });
        if (
          typeof NumeroRecibo !== 'string' ||
          !/^[\d.-]{1,64}$/.test(NumeroRecibo) ||
          !/[1-9]/.test(NumeroRecibo)
        )
          throw unavailable();
        return NumeroRecibo;
      },
      async document(period: string, date?: string) {
        const data = date
          ? await invoke('GERARGUIA31', {
              ...pa(period),
              DataAcolhimentoProposta: Number(date.replaceAll('-', '')),
            })
          : await invoke('CONSRECIBO32', pa(period));
        return pdf(data.PDFByteArrayBase64);
      },
      async quota(input: AnnualQuota) {
        const support = await invoke('CONSULTAAPOIORECEITAS52', {
          codigoReceita: '0211',
        });
        const request = quotaRequest(support, input);
        return validateQuota(
          await invoke('CONSOLIDARGERARDARF51', request),
          input,
        );
      },
      async carne(
        period: string,
        due: string,
        date: string,
        principal: number,
      ) {
        const result = await invoke('CONSOLIDARGERARDARF51', {
          codigoReceita: '0190',
          codigoReceitaExtensao: '01',
          tipoPA: 'ME',
          dataPA: period.slice(-2) + '/' + period.slice(0, 4),
          vencimento: due + 'T00:00:00',
          valorImposto: (principal / 100).toFixed(2),
          dataConsolidacao: date + 'T00:00:00',
        });
        const values = result.consolidado as Reply | undefined;
        const total = Math.round(Number(values?.valorTotalConsolidado) * 100);
        if (
          Math.round(Number(values?.valorPrincipalMoedaCorrente) * 100) !==
            principal ||
          !Number.isSafeInteger(total) ||
          total < principal
        )
          throw unavailable();
        return { pdf: pdf(result.darf), total };
      },
    };
  }
}
