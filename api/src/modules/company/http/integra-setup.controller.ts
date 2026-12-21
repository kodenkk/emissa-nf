import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import {
  IsBoolean,
  IsString,
  Matches,
  MaxLength,
  IsBase64,
  MinLength,
} from 'class-validator';
import type { RequestWithAuthContext } from '@/modules/auth/auth-context';
import { ExecutionEnvironmentGuard } from '@/modules/auth/execution-environment.guard';
import { RequirePermission } from '@/modules/auth/require-permission.decorator';
import { data } from '@/shared/http/response';
import { IntegraSetupService } from '../application/integra-setup.service';

class Setup {
  @Matches(/^(new|[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12})$/)
  revision!: string;
  @Matches(/^\d{11}$/) cpf!: string;
  @Matches(/^[0-9A-Z]{12}\d{2}$/) contractor!: string;
  @Matches(/^[^\s:]{1,512}$/) consumerKey!: string;
  @Matches(/^\S{1,1024}$/) consumerSecret!: string;
  @IsBase64() @MinLength(64) @MaxLength(349528) pfx!: string;
  @IsString() @MaxLength(512) passphrase!: string;
  @IsBoolean() confirmLive!: boolean;
}
@ApiExcludeController()
@UseGuards(ExecutionEnvironmentGuard)
@RequirePermission('nfse.companies.manage')
@Controller('companies/:id/integra-contador')
export class IntegraSetupController {
  constructor(private readonly setup: IntegraSetupService) {}
  @Get()
  @Header('Cache-Control', 'private, no-store')
  async get(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: RequestWithAuthContext,
  ) {
    return data(await this.setup.get(id, req.authContext!));
  }
  @Put()
  @Header('Cache-Control', 'private, no-store')
  async save(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: RequestWithAuthContext,
    @Body() input: Setup,
  ) {
    return data(await this.setup.save(id, req.authContext!, input));
  }
  @Post(':revision/check')
  @Header('Cache-Control', 'private, no-store')
  async check(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: RequestWithAuthContext,
    @Param('revision', ParseUUIDPipe) revision: string,
  ) {
    return data(await this.setup.recheck(id, req.authContext!, revision));
  }
  @Delete(':revision')
  @Header('Cache-Control', 'private, no-store')
  async remove(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: RequestWithAuthContext,
    @Param('revision', ParseUUIDPipe) revision: string,
  ) {
    return data(await this.setup.remove(id, req.authContext!, revision));
  }
}
