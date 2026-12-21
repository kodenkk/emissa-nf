import { individualCalculation } from './individual-calculation';
import type { NormalizedInvoice } from './normalized-invoice';

const rental: NormalizedInvoice = {
  invoiceId: 'i', tenantId: 't', environment: 'test',
  company: { issuerKind: 'pfae_rental', id: 'c', taxId: '11222333000181', municipalityCode: '3550308', municipalRegistration: null },
  customer: { kind: 'CNPJ', taxId: '12345678000195', municipalityCode: '3550308', hasNationalAddress: true },
  competenceDate: '2027-02-10', grossAmount: '1650.00', discountAmount: '0.00',
  service: {
    municipalityCode: '3550308', code: '990301', description: 'Aluguel', serviceProfileId: null,
    fiscal: { regularIndividual: true, cst: '200', classCode: '200027', operationIndicator: '020101', nbsCode: '110021000', propertyCib: '12345678', socialDeduction: 650 },
  },
};

it('applies the available deduction once to the base, then reduces each rate', () => {
  const result = individualCalculation(rental);
  if (!result.ok) throw Error(result.error.message);
  expect(result.value.taxes.iss).toBeUndefined();
  expect(result.value.taxes.cbs).toMatchObject({ base: '1000.00', amount: '31.20' });
  expect(result.value.taxes.ibsTotal?.amount).toBe('0.30');
  expect(result.value.netReceivableAmount).toBe('1681.50');
  const small = individualCalculation({ ...rental, grossAmount: '300.00' });
  expect(small.ok && small.value.taxes.cbs?.base).toBe('0.00');
});

it('rejects unclassified properties, commercial deductions, ISS and out-of-window dates', () => {
  for (const change of [{propertyCib:''},{nbsCode:'110022000'},{issRate:3},{regularIndividual:false},{classCode:'000001'}]) {
    expect(individualCalculation({...rental,service:{...rental.service,fiscal:{...rental.service.fiscal,...change}}}).ok).toBe(false);
  }
  expect(individualCalculation({...rental,competenceDate:'2028-01-01'}).ok).toBe(false);
});

it('excludes ISS from the base and adds the two individually rounded IBS components', () => {
  const service = individualCalculation({...rental,grossAmount:'1000.00',company:{...rental.company,issuerKind:'pfae_services'},
    service:{...rental.service,code:'010601',fiscal:{regularIndividual:true,issRate:5,cst:'200',classCode:'200052',operationIndicator:'100301',nbsCode:'115011000'}}});
  if (!service.ok) throw Error(service.error.message);
  expect(service.value.taxes.iss?.amount).toBe('50.00');
  expect(service.value.taxes.cbs?.amount).toBe('69.16');
  expect(service.value.taxes.ibsTotal?.amount).toBe('0.66');
  expect(service.value.netReceivableAmount).toBe('1069.82');
});
