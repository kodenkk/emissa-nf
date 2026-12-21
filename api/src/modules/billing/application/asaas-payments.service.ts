import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  ISSUANCE_MONTHLY_CENTS,
  ISSUANCE_MONTHLY_NOTES,
} from '@/modules/plans/domain/plan';
import { BillingRepository } from '../domain/billing.repository';
import {
  type PaymentIntent,
  PaymentIntentStore,
} from '../domain/payment-intent';
import { PaymentOpsAlert } from '../domain/payment-ops-alert';
import {
  AsaasClient,
  CheckoutRejected,
  validId,
  type AsaasPayment,
} from '../infra/asaas.client';
import { AsaasContracts } from '../infra/asaas-contracts';
import { BillingService } from './billing.service';
import { PaymentFulfillmentService } from './payment-fulfillment.service';

export interface AsaasEvent {
  event?: string;
  payment?: {
    id?: string;
    externalReference?: string;
    subscription?: string;
    checkoutSession?: string;
  };
  subscription?: { id?: string };
  checkout?: { id?: string; externalReference?: string };
}

@Injectable()
export class AsaasPaymentsService {
  constructor(
    private readonly client: AsaasClient,
    private readonly contracts: AsaasContracts,
    private readonly intents: PaymentIntentStore,
    private readonly repo: BillingRepository,
    private readonly billing: BillingService,
    private readonly fulfillment: PaymentFulfillmentService,
    private readonly ops: PaymentOpsAlert,
    private readonly config: ConfigService,
  ) {}

  async status(tenantId: string) {
    const opts = this.client.options;
    const legacy = this.config
      .getOrThrow<string[]>('payments.allowedProviders')
      .some((p) => p !== 'asaas');
    if (!opts.enabled) return { enabled: false, legacy };
    const contract = await this.contracts.current(tenantId);
    const state = await this.repo.billing(tenantId);
    const stripe = state?.checkoutState;
    const blocked = !!(
      (state?.stripeSubscriptionId &&
        !['canceled', 'incomplete_expired'].includes(
          state.stripeStatus ?? '',
        )) ||
      (stripe &&
        (!stripe.sessionId ||
          (stripe.expiresAt && Date.parse(stripe.expiresAt) > Date.now()))) ||
      (await this.intents.findLiveSubscriptions(tenantId)).length ||
      (await this.billing.hasLiveEntitlement(tenantId))
    );
    return {
      enabled: true,
      legacy,
      sandbox: opts.environment === 'sandbox',
      amount: ISSUANCE_MONTHLY_CENTS,
      notes: ISSUANCE_MONTHLY_NOTES,
      status:
        contract?.status === 'authorized'
          ? 'active'
          : contract
            ? 'pending'
            : blocked
              ? 'blocked'
              : 'available',
    };
  }

  private requireBilling(environment?: string) {
    const opts = this.client.options;
    if (!opts.enabled) throw new ServiceUnavailableException();
    if (opts.environment === 'production' && environment !== 'live')
      throw new BadRequestException(
        'Selecione o ambiente de produção para gerenciar cobranças reais',
      );
  }

  async start(tenantId: string, key: string, environment?: string) {
    this.requireBilling(environment);
    const opts = this.client.options;
    if (!validId(key))
      throw new BadRequestException('Idempotency-Key inválida');
    const intent = await this.repo.locked(tenantId, async () => {
      const current = await this.contracts.current(tenantId);
      const existing = await this.intents.findByKey(tenantId, 'asaas:' + key);
      if (existing && existing.id !== current?.id)
        throw new ConflictException();
      if (current) {
        if (
          current.checkout?.asaasEnvironment !== opts.environment ||
          current.status !== 'pending' ||
          !current.checkout.paymentLinkUrl ||
          !current.expiresAt ||
          current.expiresAt <= new Date()
        )
          throw new ConflictException('Aguarde a confirmação da assinatura');
        return { url: current.checkout.paymentLinkUrl };
      }
      const plan = await this.repo.plan('emissao');
      if (
        !plan?.active ||
        plan.monthlyCreditAllowance !== ISSUANCE_MONTHLY_NOTES
      )
        throw new ServiceUnavailableException();
      if ((await this.status(tenantId)).status !== 'available')
        throw new ConflictException('Já existe um plano ou checkout');
      const id = randomUUID();
      const row: PaymentIntent = {
        tenantId,
        id,
        provider: 'asaas',
        providerRef: 'emissa:' + id,
        idempotencyKey: 'asaas:' + key,
        kind: 'plan',
        planSlug: 'emissao',
        cycle: 'monthly',
        units: null,
        amountCents: ISSUANCE_MONTHLY_CENTS,
        paidAt: null,
        createdAt: new Date(),
        expiresAt: new Date(Date.now() + 30 * 60000),
        status: 'pending',
        checkout: {
          method: 'card',
          brCode: null,
          qrCodeImage: null,
          paymentLinkUrl: '',
          expiresAt: null,
          asaasEnvironment: opts.environment,
        },
      };
      await this.intents.insert(row);
      return row;
    });
    if ('url' in intent) return intent;

    // Commit the reservation before calling Asaas. Never repeat an ambiguous POST.
    try {
      const session = await this.client.create(
        intent.providerRef,
        intent.amountCents,
      );
      await this.repo.locked(tenantId, async () => {
        const row = await this.intents.findById(tenantId, intent.id);
        if (row?.status !== 'pending' || !row.checkout)
          throw new ConflictException();
        await this.contracts.update(
          row.id,
          {
            ...row.checkout,
            providerId: session.id,
            paymentLinkUrl: session.url,
          },
          'pending',
        );
      });
      return { url: session.url };
    } catch (err) {
      if (err instanceof CheckoutRejected)
        await this.intents.setStatus(intent.id, 'rejected', ['pending']);
      else
        await this.ops.notify({
          title: 'Verifique o checkout do Asaas',
          explanation:
            'A criação ficou sem confirmação. Confira a referência no Asaas antes de liberar uma nova tentativa.',
          rows: [
            ['Conta', tenantId],
            ['Referência', intent.providerRef],
          ],
        });
      throw err;
    }
  }

  async cancel(tenantId: string, environment?: string) {
    this.requireBilling(environment);
    const row = await this.contracts.current(tenantId);
    const sub = row?.checkout?.asaasSubscription;
    if (
      !row ||
      !sub ||
      row.checkout?.asaasEnvironment !== this.client.options.environment
    )
      throw new ConflictException('Nenhuma assinatura ativa');
    await this.client.cancel(sub);
    await this.close(tenantId, row.id);
  }

  private async close(tenantId: string, id: string) {
    await this.repo.locked(tenantId, async () => {
      const row = await this.intents.findById(tenantId, id);
      if (row?.status !== 'authorized') return;
      await this.intents.setStatus(id, 'cancelled', ['authorized']);
      if ((await this.repo.current(tenantId)).plan.slug === 'emissao')
        await this.repo.saveBilling(tenantId, {
          cancelAtPeriodEnd: true,
          pendingPlanSlug: 'free',
        });
    });
  }

  async handle(body: AsaasEvent) {
    const type = body.event ?? '';
    // A shared Asaas account also delivers invoices from Locora. Do not query
    // another product's payments. Renewals may omit the external reference.
    if (
      typeof body.payment?.externalReference === 'string' &&
      body.payment.externalReference.startsWith('locora:')
    )
      return;
    // A successful POST may have timed out locally. Recover the same session, never create another.
    if (
      type === 'CHECKOUT_CREATED' &&
      validId(body.checkout?.id) &&
      body.checkout.externalReference?.startsWith('emissa:')
    ) {
      const session = this.client.session(body.checkout.id);
      const row = await this.intents.findByRef(
        'asaas',
        body.checkout.externalReference,
      );
      if (row)
        await this.repo.locked(row.tenantId, async () => {
          const current = await this.intents.findById(row.tenantId, row.id);
          if (
            current?.status !== 'pending' ||
            current.checkout?.providerId ||
            current.checkout?.asaasEnvironment !==
              this.client.options.environment
          )
            return;
          await this.contracts.update(
            row.id,
            {
              ...current.checkout,
              providerId: session.id,
              paymentLinkUrl: session.url,
            },
            'pending',
          );
        });
      return;
    }
    if (
      ['CHECKOUT_EXPIRED', 'CHECKOUT_CANCELED'].includes(type) &&
      validId(body.checkout?.id)
    ) {
      const row = await this.contracts.find({ providerId: body.checkout.id });
      if (row)
        await this.repo.locked(row.tenantId, () =>
          this.intents.setStatus(
            row.id,
            type === 'CHECKOUT_EXPIRED' ? 'expired' : 'cancelled',
            ['pending'],
          ),
        );
      return;
    }
    if (
      ['SUBSCRIPTION_DELETED', 'SUBSCRIPTION_INACTIVATED'].includes(type) &&
      validId(body.subscription?.id)
    ) {
      const row = await this.contracts.find({
        asaasSubscription: body.subscription.id,
      });
      if (row) await this.close(row.tenantId, row.id);
      return;
    }
    if (
      ![
        'PAYMENT_CONFIRMED',
        'PAYMENT_RECEIVED',
        'PAYMENT_REFUNDED',
        'PAYMENT_CHARGEBACK_REQUESTED',
        'PAYMENT_CHARGEBACK_DISPUTE',
      ].includes(type) ||
      !validId(body.payment?.id)
    )
      return;
    // An account webhook also receives other products' payments. Only look up
    // a payment at Asaas when its payload points to a contract we own.
    const hint = body.payment;
    const known =
      (validId(hint.subscription) &&
        (await this.contracts.find({
          asaasSubscription: hint.subscription,
        }))) ||
      (validId(hint.checkoutSession) &&
        (await this.contracts.find({ providerId: hint.checkoutSession }))) ||
      (typeof hint.externalReference === 'string' &&
        hint.externalReference.startsWith('emissa:') &&
        (await this.intents.findByRef('asaas', hint.externalReference))) ||
      (await this.intents.findByRef('asaas', body.payment.id));
    if (!known) return;
    const p = await this.client.payment(body.payment.id);
    if (p.externalReference?.startsWith('locora:')) return;
    if (!validId(p.subscription) || !validId(p.customer)) return;
    let contract = await this.contracts.find({
      asaasSubscription: p.subscription,
    });
    if (!contract && validId(p.checkoutSession))
      contract = await this.contracts.find({ providerId: p.checkoutSession });
    if (!contract && p.externalReference?.startsWith('emissa:')) {
      const ref = await this.intents.findByRef('asaas', p.externalReference);
      if (ref?.checkout?.asaasEnvironment === this.client.options.environment)
        return this.settle(ref.tenantId, ref.id, p);
    }
    if (contract) await this.settle(contract.tenantId, contract.id, p);
  }

  private async settle(tenantId: string, id: string, p: AsaasPayment) {
    await this.repo.locked(tenantId, async () => {
      const row = await this.intents.findById(tenantId, id);
      const checkout = row?.checkout;
      if (
        !row ||
        !checkout ||
        checkout.asaasEnvironment !== this.client.options.environment
      )
        return;
      if (
        p.externalReference?.startsWith('emissa:') &&
        p.externalReference !== row.providerRef
      )
        return;
      if (checkout.asaasSubscription) {
        if (
          checkout.asaasSubscription !== p.subscription ||
          checkout.asaasCustomer !== p.customer ||
          (p.checkoutSession && p.checkoutSession !== checkout.providerId)
        )
          return;
      } else if (
        p.checkoutSession
          ? checkout.providerId !== p.checkoutSession
          : p.externalReference !== row.providerRef
      ) {
        throw new ServiceUnavailableException('Aguardando vínculo do checkout');
      }
      const prior = await this.intents.findByRef('asaas', p.id);
      const alert = (title: string) =>
        this.ops.notify({
          title,
          explanation:
            'Confira a cobrança e o acesso ao plano de emissão no Asaas e na NotaPF.',
          rows: [
            ['Conta', tenantId],
            ['Asaas', p.id],
          ],
        });
      if (prior) {
        if (
          prior.tenantId === tenantId &&
          prior.status === 'paid' &&
          ['REFUNDED', 'CHARGEBACK_REQUESTED', 'CHARGEBACK_DISPUTE'].includes(
            p.status,
          )
        ) {
          await this.intents.setStatus(
            prior.id,
            p.status === 'REFUNDED' ? 'refunded' : 'disputed',
            ['paid'],
          );
          await alert('Estorno ou contestação da mensalidade');
        }
        return;
      }
      if (!['CONFIRMED', 'RECEIVED'].includes(p.status)) return;
      const periodStart = new Date(p.dueDate + 'T03:00:00Z');
      if (
        !['pending', 'authorized'].includes(row.status) ||
        p.billingType !== 'CREDIT_CARD' ||
        typeof p.value !== 'number' ||
        p.value !== row.amountCents / 100 ||
        !/^\d{4}-\d{2}-\d{2}$/.test(p.dueDate) ||
        !Number.isFinite(periodStart.getTime()) ||
        (row.status === 'pending' &&
          (await this.billing.hasLiveEntitlement(tenantId)))
      ) {
        await alert('Mensalidade divergente ou contrato encerrado');
        return;
      }
      const now = new Date();
      const charge: PaymentIntent = {
        ...row,
        id: randomUUID(),
        providerRef: p.id,
        idempotencyKey: null,
        checkout: null,
        expiresAt: null,
        paidAt: now,
        createdAt: now,
        status: 'paid',
      };
      await this.intents.insert(charge);
      // A late event must not move the usage period backwards or reset a consumed allowance.
      if (checkout.lastDueDate && checkout.lastDueDate >= p.dueDate) return;
      await this.contracts.update(
        id,
        {
          ...checkout,
          asaasSubscription: p.subscription,
          asaasCustomer: p.customer,
          lastDueDate: p.dueDate,
          paymentLinkUrl: '',
        },
        'authorized',
      );
      await this.fulfillment.apply(charge, periodStart);
    });
  }
}
