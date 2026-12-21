import { Injectable } from '@nestjs/common';
import { In, JsonContains, Like } from 'typeorm';
import { TypeOrmRepositoryHelper } from '@/infra/persistence/typeorm/typeorm-repository.helper';
import { PaymentIntentOrmEntity } from './payment-intent.orm-entity';
import type { PixCheckout } from '../domain/payment-intent';
import { AsaasClient } from './asaas.client';

// One contract per checkout. Individual monthly payments have their own providerRef and no checkout.
@Injectable()
export class AsaasContracts {
  constructor(
    private readonly db: TypeOrmRepositoryHelper,
    private readonly client: AsaasClient,
  ) {}
  private get repo() {
    return this.db.repository(PaymentIntentOrmEntity);
  }

  current(tenantId: string) {
    return this.repo.findOneBy({
      tenantId,
      provider: 'asaas',
      status: In(['pending', 'authorized']),
      providerRef: Like('emissa:%'),
    });
  }

  find(fields: Partial<PixCheckout>) {
    return this.repo.findOneBy({
      provider: 'asaas',
      providerRef: Like('emissa:%'),
      checkout: JsonContains({
        ...fields,
        asaasEnvironment: this.client.options.environment,
      }),
    });
  }

  async update(
    id: string,
    checkout: PixCheckout,
    status: 'pending' | 'authorized' | 'cancelled' | 'expired',
  ) {
    await this.repo.update({ id, provider: 'asaas' }, { checkout, status });
  }
}
