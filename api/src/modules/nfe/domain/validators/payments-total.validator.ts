import type { PreSendValidator } from '@/modules/fiscal-core/application/emission-pipeline';
import type { NfeDraft } from '../nfe-draft';

/** Payments minus change must equal vNF plus any IBS/CBS charged outside the item price. */
export const paymentsTotalValidator: PreSendValidator<NfeDraft> = {
  name: 'payments-total',
  validate(draft) {
    const paid = draft.payments.reduce((sum, p) => sum + p.cents, 0);
    const extra = draft.items.reduce(
      (sum, item) => sum + (item.calc?.rural?.extra ?? 0),
      0,
    );
    return paid - draft.changeCents === draft.totals.vNF + extra
      ? []
      : [
          {
            field: 'payments',
            code: 'PAYMENTS_TOTAL_MISMATCH',
            message:
              'The payments minus the change must equal the invoice total',
          },
        ];
  },
};
