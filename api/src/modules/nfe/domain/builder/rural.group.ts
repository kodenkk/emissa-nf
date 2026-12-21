import { ruralTotals, type RuralTax } from '../rural-tax';
import type { BuildContext, XmlNode } from './context';

export function ruralIbsCbs(t: RuralTax): XmlNode {
  const group = (field: string, part: RuralTax['cbs']) => ({
    ['p' + field]: part.rate,
    ...(part.reductionRate !== '0'
      ? {
          gRed: {
            pRedAliq: part.reductionRate + '.00',
            pAliqEfet: part.effectiveRate,
          },
        }
      : {}),
    ['v' + field]: part.amount,
  });
  return {
    CST: t.classCode.slice(0, 3),
    cClassTrib: t.classCode,
    gIBSCBS: {
      vBC: t.cbs.base,
      gIBSUF: group('IBSUF', t.ibsState),
      gIBSMun: group('IBSMun', t.ibsCity),
      vIBS: t.ibsTotal.amount,
      gCBS: group('CBS', t.cbs),
    },
  };
}

export function ruralTotalGroup(ctx: BuildContext) {
  if (!ctx.draft.issuer.rural) return null;
  const values = ctx.draft.items.map((item) => {
    const tax = item.calc?.rural;
    if (
      !tax ||
      String(tax.year) !== ctx.dhEmi.slice(0, 4) ||
      ctx.draft.model !== 55 ||
      ctx.draft.issuer.crt !== 3
    )
      throw new Error('Recalcule a NF-e rural para o exercício de emissão.');
    return tax;
  });
  const sum = ruralTotals(values);
  const zero = { vDif: '0.00', vDevTrib: '0.00' };
  const credits = { vCredPres: '0.00', vCredPresCondSus: '0.00' };
  return {
    vBC: sum.icmsBase,
    vICMS: sum.icms,
    vNFTot: sum.vNFTot,
    IBSCBSTot: {
      vBCIBSCBS: sum.base,
      gIBS: {
        gIBSUF: { ...zero, vIBSUF: sum.ibsState },
        gIBSMun: { ...zero, vIBSMun: sum.ibsCity },
        vIBS: sum.ibsTotal,
        ...credits,
      },
      gCBS: { ...zero, vCBS: sum.cbs, ...credits },
    },
  };
}
