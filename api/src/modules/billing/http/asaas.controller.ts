import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  Post,
  Req,
} from '@nestjs/common';
import { PublicRoute } from '@/modules/auth/application/public-route.decorator';
import { RequirePermission } from '@/modules/auth/require-permission.decorator';
import type { RequestWithAuthContext } from '@/modules/auth/auth-context';
import { RawResponse } from '@/shared/http/response.interceptor';
import { data } from '@/shared/http/response';
import {
  AsaasPaymentsService,
  type AsaasEvent,
} from '../application/asaas-payments.service';
import { AsaasClient } from '../infra/asaas.client';

@Controller('billing/asaas')
export class AsaasController {
  constructor(private readonly service: AsaasPaymentsService) {}

  @Get()
  @RequirePermission('billing.view')
  async status(@Req() req: RequestWithAuthContext) {
    return data(await this.service.status(req.authContext!.activeTenantId));
  }

  @Post('checkout')
  @RequirePermission('billing.manage')
  async checkout(
    @Req() req: RequestWithAuthContext,
    @Headers('idempotency-key') key: string,
    @Headers('x-corvo-environment') environment?: string,
  ) {
    return data(
      await this.service.start(
        req.authContext!.activeTenantId,
        key,
        environment,
      ),
    );
  }

  @Post('cancel')
  @RequirePermission('billing.manage')
  async cancel(
    @Req() req: RequestWithAuthContext,
    @Headers('x-corvo-environment') environment?: string,
  ) {
    await this.service.cancel(req.authContext!.activeTenantId, environment);
    return data({ cancelled: true });
  }
}

@Controller('webhooks/asaas')
@PublicRoute()
@RawResponse()
export class AsaasWebhookController {
  constructor(
    private readonly client: AsaasClient,
    private readonly service: AsaasPaymentsService,
  ) {}

  @Post()
  @HttpCode(200)
  async receive(
    @Headers('asaas-access-token') token: string | undefined,
    @Body() body: AsaasEvent,
  ) {
    this.client.authenticate(token);
    await this.service.handle(body ?? {});
    return { received: true };
  }
}
