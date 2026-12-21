// Snapshot of each product's subscription. Only the union belongs at Asaas.
const common = ['PAYMENT_RECEIVED', 'PAYMENT_CONFIRMED', 'PAYMENT_REFUNDED',
  'PAYMENT_CHARGEBACK_DISPUTE', 'PAYMENT_CHARGEBACK_REQUESTED'];
const lifecycle = ['SUBSCRIPTION_INACTIVATED', 'SUBSCRIPTION_DELETED',
  'CHECKOUT_CREATED', 'CHECKOUT_CANCELED', 'CHECKOUT_EXPIRED'];
export const routes = {
  emissa: {
    url: 'https://emissa-api.kodenk.com.br/v1/webhooks/asaas',
    events: [...common, ...lifecycle],
  },
  retrato: {
    url: 'https://retratofestivo.com.br/api/v1/webhooks/asaas',
    events: [...common, 'CHECKOUT_PAID', 'PAYMENT_DELETED', 'PAYMENT_OVERDUE'],
  },
  locora: {
    url: 'https://api.locora.com.br/api/v1/asaas/eventos',
    events: [...common, ...lifecycle,
      'PAYMENT_APPROVED_BY_RISK_ANALYSIS', 'PAYMENT_AUTHORIZED',
      'SUBSCRIPTION_SPLIT_DIVERGENCE_BLOCK', 'PAYMENT_SPLIT_DONE',
      'PAYMENT_AWAITING_CHARGEBACK_REVERSAL', 'SUBSCRIPTION_UPDATED',
      'PAYMENT_REFUND_IN_PROGRESS', 'PAYMENT_ANTICIPATED', 'PAYMENT_AWAITING_RISK_ANALYSIS',
      'PAYMENT_CREATED', 'SUBSCRIPTION_SPLIT_DIVERGENCE_BLOCK_FINISHED',
      'PAYMENT_DELETED', 'PAYMENT_BANK_SLIP_VIEWED', 'PAYMENT_UPDATED',
      'PAYMENT_CHECKOUT_VIEWED', 'PAYMENT_OVERDUE', 'PAYMENT_DUNNING_RECEIVED',
      'PAYMENT_SPLIT_DIVERGENCE_BLOCK', 'PAYMENT_DUNNING_REQUESTED',
      'SUBSCRIPTION_SPLIT_DISABLED', 'PAYMENT_SPLIT_DIVERGENCE_BLOCK_FINISHED',
      'PAYMENT_REPROVED_BY_RISK_ANALYSIS', 'PAYMENT_REFUND_DENIED',
      'PAYMENT_CREDIT_CARD_INVALID', 'CHECKOUT_PAID', 'PAYMENT_RECEIVED_IN_CASH_UNDONE',
      'PAYMENT_RESTORED', 'PAYMENT_PARTIALLY_REFUNDED',
      'PAYMENT_SPLIT_CANCELLED', 'PAYMENT_CREDIT_CARD_CAPTURE_REFUSED',
      'PAYMENT_BANK_SLIP_CANCELLED', 'SUBSCRIPTION_CREATED'],
  },
};
export const union = [...new Set(Object.values(routes).flatMap(r => r.events))].sort();
const uuid = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;
const validId = v => typeof v === 'string' && /^[A-Za-z0-9_&-]{1,200}$/.test(v);

export function parseEvent(body) {
  const type = body?.event;
  if (!validId(body?.id) || !union.includes(type)) return null;
  const kind = type.split('_')[0].toLowerCase();
  const object = body[kind];
  if (!validId(object?.id)) return null;
  const keys = [kind + '/' + object.id];
  for (const [relation, value] of [
    ['checkout', object.checkoutSession],
    ['subscription', object.subscription],
    ['pix', object.pixQrCodeId],
  ]) {
    const id = typeof value === 'object' ? value?.id : value;
    if (validId(id)) keys.push(relation + '/' + id);
  }
  // Customer IDs can be shared by different products. Never use them as owners.
  const reference = object.externalReference;
  let owner = null;
  if (typeof reference === 'string' && reference.startsWith('emissa:') &&
      uuid.test(reference.slice(7))) owner = 'emissa';
  if (typeof reference === 'string' && /^locora:[\da-f]{32}$/i.test(reference)) owner = 'locora';
  // Legacy RetratoX sends an unprefixed order UUID. Require a product marker too.
  // Asaas can omit pixQrCodeId after a refund. Do not match free-text substrings.
  const staticPix = kind === 'payment' && object.billingType === 'PIX' &&
    object.description === 'Cobrança gerada automaticamente a partir de Pix recebido. Mensagem: Retrato Natalino';
  const portrait = ['Retrato Natalino', 'Retrato personalizado'].includes(object.description) ||
    staticPix ||
    (kind === 'checkout' && Array.isArray(object.items) &&
      object.items.length === 1 && object.items[0]?.name === 'Retrato Natalino');
  if (typeof reference === 'string' && uuid.test(reference) && portrait) owner = 'retrato';
  return { id: body.id, type, keys: [...new Set(keys)], owner,
    conflict: (portrait && !!owner && owner !== 'retrato') ||
      (!!reference && !owner && !(typeof reference === 'string' && uuid.test(reference))),
    bare: !!reference && !owner };
}
