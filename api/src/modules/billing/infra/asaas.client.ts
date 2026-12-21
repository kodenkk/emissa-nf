import {
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { timingSafeEqual } from 'node:crypto';
import type { AppConfiguration } from '@/infra/config/configuration.types';

export interface AsaasPayment {
  id: string;
  subscription: string;
  customer: string;
  status: string;
  dueDate: string;
  billingType: string;
  value: number;
  checkoutSession?: string;
  externalReference?: string;
}

export function validId(id: unknown): id is string {
  return typeof id === 'string' && /^[A-Za-z0-9_-]{1,100}$/.test(id);
}

export class CheckoutRejected extends ServiceUnavailableException {}

@Injectable()
export class AsaasClient {
  readonly options: AppConfiguration['asaas'];

  constructor(config: ConfigService) {
    this.options = config.getOrThrow('asaas');
  }

  authenticate(token?: string) {
    const expected = Buffer.from(this.options.webhookToken);
    const sent = Buffer.from(token ?? '');
    if (
      (!this.options.enabled && !this.options.webhookOnly) ||
      !expected.length ||
      expected.length !== sent.length ||
      !timingSafeEqual(expected, sent)
    )
      throw new UnauthorizedException();
  }

  private async request<T>(
    path: string,
    method: string,
    body?: unknown,
  ): Promise<T> {
    if (this.options.webhookOnly ? method !== 'GET' : !this.options.enabled)
      throw new ServiceUnavailableException();
    const host =
      this.options.environment === 'production'
        ? 'api.asaas.com'
        : 'api-sandbox.asaas.com';
    let response: Response;
    try {
      response = await fetch(`https://${host}/v3/${path}`, {
        method,
        headers: {
          access_token: this.options.apiKey,
          'User-Agent': 'NotaPF/1.0',
          'Content-Type': 'application/json',
        },
        body: body ? JSON.stringify(body) : undefined,
        redirect: 'error',
        signal: AbortSignal.timeout(10000),
      });
    } catch {
      throw new ServiceUnavailableException('Falha de comunicação com o Asaas');
    }
    if (method === 'POST' && [400, 401, 403, 422].includes(response.status))
      throw new CheckoutRejected('O Asaas recusou a criação do checkout');
    if (!response.ok)
      throw new ServiceUnavailableException('Asaas indisponível');
    return response.json() as Promise<T>;
  }

  async create(reference: string, amount: number) {
    const back = this.options.webOrigin + '/app/billing?asaas=';
    const today = new Intl.DateTimeFormat('sv-SE', {
      timeZone: 'America/Sao_Paulo',
    }).format(new Date());
    const result = await this.request<{ id: string }>('checkouts', 'POST', {
      externalReference: reference,
      billingTypes: ['CREDIT_CARD'],
      chargeTypes: ['RECURRENT'],
      minutesToExpire: 30,
      callback: {
        successUrl: back + 'sucesso',
        cancelUrl: back + 'cancelado',
        expiredUrl: back + 'expirado',
      },
      items: [
        {
          name: 'NotaPF • Plano de emissão de notas fiscais',
          description: 'Assinatura mensal',
          quantity: 1,
          value: amount / 100,
        },
      ],
      subscription: { cycle: 'MONTHLY', nextDueDate: today },
    });
    return this.session(result?.id);
  }

  session(id: string) {
    if (!validId(id)) throw new ServiceUnavailableException();
    const host =
      this.options.environment === 'production'
        ? 'asaas.com'
        : 'sandbox.asaas.com';
    return {
      id,
      url: `https://${host}/checkoutSession/show?id=${id}`,
    };
  }

  async payment(id: string) {
    if (!validId(id)) throw new ServiceUnavailableException();
    const payment = await this.request<AsaasPayment>('payments/' + id, 'GET');
    if (payment.id !== id) throw new ServiceUnavailableException();
    return payment;
  }

  async cancel(id: string) {
    if (!validId(id)) throw new ServiceUnavailableException();
    const result = await this.request<{ deleted: boolean; id: string }>(
      'subscriptions/' + id,
      'DELETE',
    );
    if (result.deleted !== true || result.id !== id)
      throw new ServiceUnavailableException();
  }
}
