import PDFDocument from 'pdfkit';
import { BadRequestException } from '@nestjs/common';
import { isValidCpf } from '@/shared/fiscal/cpf';
import type { charges } from './late-payment';

type Identity = {
  name?: string;
  identifier?: string;
  phone?: string;
  address?: string;
};
type Values = ReturnType<typeof charges> & {
  code: string;
  due: string;
  period: string;
  date: string;
  kind: string;
};
const br = (date: string) => date.split('-').reverse().join('/');
const money = (n: number) =>
  (n / 100).toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
export function validNit(id: string) {
  if (!/^\d{11}$/.test(id) || /^(\d)\1+$/.test(id)) return false;
  const sum = [3, 2, 9, 8, 7, 6, 5, 4, 3, 2].reduce(
    (s, w, i) => s + w * Number(id[i]),
    0,
  );
  return ((11 - (sum % 11)) % 11) % 10 === Number(id[10]);
}
function checkIdentity(data: Identity, gps: boolean) {
  const id = data.identifier ?? '';
  if (!/^\d{11}$/.test(id) || !(gps ? validNit(id) : isValidCpf(id)))
    throw new BadRequestException(gps ? 'NIT inválido.' : 'CPF inválido.');
  if (
    !/^\d{10,11}$/.test(data.phone ?? '') ||
    !/^[-\p{L} '.]{3,80}$/u.test(data.name?.trim() ?? '') ||
    (gps && !/^[\p{L}\d .,'ºª#/-]{5,110}$/u.test(data.address?.trim() ?? ''))
  )
    throw new BadRequestException('Confira os dados de identificação da guia.');
}
export function guidePdf(
  row: Values,
  identity: Identity,
  test: boolean,
): Promise<string> {
  const gps = row.kind === 'inss';
  if (row.total === null || row.interest === null)
    throw new BadRequestException();
  if (!test) checkIdentity(identity, gps);
  const { period, principal, interest, fine, total } = row;
  if (row.kind === 'rural') {
    if (!test) throw new BadRequestException();
    return new Promise((resolve, reject) => {
      const doc = new PDFDocument({ size: 'A4' });
      const chunks: Buffer[] = [];
      doc.on('data', (c) => chunks.push(c));
      doc.once('error', reject);
      doc.once('end', () => resolve(Buffer.concat(chunks).toString('base64')));
      doc
        .font('Helvetica-Bold')
        .fontSize(15)
        .text('SIMULAÇÃO - SEM VALOR PARA PAGAMENTO');
      doc.moveDown().text('NotaPF   /   Funrural   /   ' + br(period));
      doc
        .font('Helvetica')
        .fontSize(12)
        .moveDown()
        .text('Vencimento usado no cálculo   ' + br(row.due))
        .text('Pagamento simulado   ' + br(row.date))
        .moveDown()
        .text('Principal   R$ ' + money(principal))
        .text('Multa   R$ ' + money(fine))
        .text('Juros   R$ ' + money(interest))
        .text('Total estimado   R$ ' + money(total))
        .moveDown()
        .text('Demonstrativo local. Nenhum DARF foi emitido pela DCTFWeb.');
      doc.end();
    });
  }
  const end = new Date(Date.UTC(+period.slice(0, 4), +period.slice(-2), 0))
    .toISOString()
    .slice(0, 10);
  const rows = gps
    ? [
        ['03 Código de pagamento', row.code],
        ['04 Competência', br(period)],
        ['05 Identificador', identity.identifier],
        ['06 Valor do INSS', money(principal)],
        ['07', ''],
        ['08', ''],
        ['09 Outras entidades', '0,00'],
        ['10 ATM, multa e juros', money(interest + fine)],
        ['11 Total', money(total)],
      ]
    : [
        ['02 Período de apuração', br(end)],
        ['03 CPF', identity.identifier],
        ['04 Código da receita', row.code],
        ['05 Número de referência', ''],
        ['06 Vencimento', br(row.due)],
        ['07 Principal', money(principal)],
        ['08 Multa', money(fine)],
        ['09 Juros e encargos', money(interest)],
        ['10 Total', money(total)],
      ];
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      margin: 0,
      info: {
        Title:
          (test ? 'SIMULAÇÃO ' : '') + (gps ? 'GPS' : 'DARF') + ' ' + row.code,
      },
    });
    const chunks: Buffer[] = [];
    doc.on('data', (c) => chunks.push(c));
    doc.once('error', reject);
    doc.once('end', () => resolve(Buffer.concat(chunks).toString('base64')));
    for (const y of [30, 440]) {
      doc
        .font('Helvetica-Bold')
        .fontSize(11)
        .text(
          test
            ? 'SIMULAÇÃO - SEM VALOR PARA PAGAMENTO'
            : 'NotaPF   /   Preenchimento manual',
          30,
          y,
        );
      doc.text(y === 30 ? 'Via do contribuinte' : 'Via do banco', 400, y, {
        width: 163,
        align: 'right',
      });
      doc
        .lineWidth(0.65)
        .rect(30, y + 24, 535, 316)
        .stroke();
      doc
        .moveTo(290, y + 24)
        .lineTo(290, y + 276)
        .stroke();
      doc.fontSize(15).text(gps ? 'GPS' : 'DARF', 42, y + 36);
      doc
        .fontSize(10)
        .text(
          gps
            ? 'Guia da Previdência Social'
            : 'Documento de Arrecadação de Receitas Federais',
          42,
          y + 56,
          { width: 235 },
        );
      doc
        .font('Helvetica')
        .fontSize(9)
        .text(
          gps ? '01 Nome, telefone e endereço' : '01 Nome e telefone',
          42,
          y + 93,
        );
      doc
        .fontSize(11)
        .text(test ? 'AMOSTRA' : identity.name!.trim(), 42, y + 109, {
          width: 234,
        });
      if (!test)
        doc
          .fontSize(10)
          .text(identity.phone!, 42, y + 150)
          .text(gps ? identity.address! : '', 42, y + 166, { width: 232 });
      if (gps)
        doc
          .fontSize(9)
          .text('02 Vencimento (uso exclusivo do INSS)', 42, y + 217);
      doc
        .fontSize(10)
        .text('Valores calculados para ' + br(row.date), 42, y + 247);
      rows.forEach(([label, value], i) => {
        const top = y + 24 + 28 * i;
        doc.moveTo(290, top).lineTo(565, top).stroke();
        doc
          .font(i === 8 ? 'Helvetica-Bold' : 'Helvetica')
          .fontSize(10)
          .text(label!, 299, top + 9)
          .text(value ?? '', 427, top + 9, { width: 130, align: 'right' });
      });
      doc
        .moveTo(30, y + 276)
        .lineTo(565, y + 276)
        .stroke();
      doc
        .font('Helvetica')
        .fontSize(9)
        .text((gps ? '12' : '11') + ' Autenticação bancária', 42, y + 287);
      doc.text(
        'Confira o código, a identificação e os valores no ' +
          (gps ? 'SAL' : 'Sicalc') +
          ' antes de pagar. Este documento não comprova pagamento.',
        30,
        y + 351,
      );
      if (test)
        doc
          .save()
          .opacity(0.35)
          .fillColor('#b91c1c')
          .rotate(-20, { origin: [300, y + 188] })
          .font('Helvetica-Bold')
          .fontSize(34)
          .text('SIMULAÇÃO - NÃO PAGAR', 68, y + 170)
          .restore()
          .fillColor('black');
    }
    doc.end();
  });
}
