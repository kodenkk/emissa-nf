import { ruralTotalGroup } from './rural.group';
import { centsToString } from '../totals';
import { approximateTaxesTotals } from '../fiscal/approximate-taxes-text';
import type { BuildContext, XmlNode } from './context';

const ZERO = '0.00';

/**
 * `total/ICMSTot`: the goods totals and, when the items have it, the approximate taxes (`vTotTrib`);
 * every other tax total is zero in the Simples phase.
 */
export function totalGroup(ctx: BuildContext): XmlNode {
  const rural = ruralTotalGroup(ctx);
  const { totals } = ctx.draft;
  return {
    ICMSTot: {
      vBC: rural?.vBC ?? ZERO,
      vICMS: rural?.vICMS ?? ZERO,
      vICMSDeson: ZERO,
      vFCP: ZERO,
      vBCST: ZERO,
      vST: ZERO,
      vFCPST: ZERO,
      vFCPSTRet: ZERO,
      vProd: centsToString(totals.vProd),
      vFrete: centsToString(totals.vFrete),
      vSeg: centsToString(totals.vSeg),
      vDesc: centsToString(totals.vDesc),
      vII: ZERO,
      vIPI: ZERO,
      vIPIDevol: ZERO,
      vPIS: ZERO,
      vCOFINS: ZERO,
      vOutro: centsToString(totals.vOutro),
      vNF: centsToString(totals.vNF),
      vTotTrib: approximateTaxesTotals(ctx.draft.items)?.vTotTrib,
    },
    ...(rural ? { IBSCBSTot: rural.IBSCBSTot, vNFTot: rural.vNFTot } : {}),
  };
}
