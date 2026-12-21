import type { DPS } from 'open-nfse';
import type { FiscalCalculationResult } from '../fiscal-calculation-result';

type RentalDps = DPS & { rentalXml?: string };

/** open-nfse cannot serialize NT009's new imovel yet. Complete it before XSD and signing. */
export function withRentalXml(
  dps: DPS,
  xml: string,
  result: FiscalCalculationResult,
): RentalDps {
  const property = result.rental;
  if (!property) return dps;
  const { municipality, cib } = property;
  const { gross, discount } = result.taxableAmounts;
  if (
    !/^\d{7}$/.test(municipality) ||
    !/^[A-Z0-9]{8}$/.test(cib) ||
    ![gross, discount].every((n) => /^\d+\.\d{2}$/.test(n)) ||
    result.classification.serviceCode !== '990301'
  )
    throw new Error('Dados do imóvel inválidos');
  const group =
    '<imovel><cMun>' +
    municipality +
    '</cMun><gLocacao><pCopropriedade>100.00</pCopropriedade>' +
    '<vTotOper>' +
    gross +
    '</vTotOper>' +
    (discount === '0.00'
      ? ''
      : '<vDescIncondTot>' + discount + '</vDescIncondTot>') +
    '</gLocacao><gUnidImob><cCIB>' +
    cib +
    '</cCIB></gUnidImob></imovel>';
  const marker = '</cIndOp>';
  if (xml.split(marker).length !== 2)
    throw new Error('Indicador da operação ausente ou duplicado');
  return { ...dps, rentalXml: xml.replace(marker, marker + group) };
}

export function rentalXmlOf(dps: DPS): string | undefined {
  return (dps as RentalDps).rentalXml;
}
