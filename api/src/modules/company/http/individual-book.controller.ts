import {
  Body,
  Controller,
  Get,
  Post,
  Header,
  Put,
  Delete,
  Req,
  Param,
  ParseUUIDPipe,
  UseGuards,
  Query,
  ParseIntPipe,
} from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import {
  Matches,
  IsIn,
  IsBoolean,
  ValidateIf,
  IsString,
  MaxLength,
  IsInt,
  Min,
  IsObject,
} from 'class-validator';
import type { RequestWithAuthContext } from '@/modules/auth/auth-context';
import { ExecutionEnvironmentGuard } from '@/modules/auth/execution-environment.guard';
import { RequirePermission } from '@/modules/auth/require-permission.decorator';
import { data } from '@/shared/http/response';
import { IndividualBookService } from '../application/individual-book.service';

import { SettlementService } from '../application/settlement.service';

class PeriodInput {
  @IsString() @MaxLength(7) period!: string;
}
const supplied = (_: unknown, value: unknown) => value !== undefined;
class GuideInput extends PeriodInput {
  @IsString() @MaxLength(10) date!: string;
  @IsIn(['carne', 'inss', 'quota', 'rural']) kind!: string;
  @Matches(/^[a-f0-9]{64}$/) fingerprint!: string;
  @ValidateIf(supplied) @IsString() @MaxLength(80) name?: string;
  @ValidateIf(supplied) @IsString() @MaxLength(11) identifier?: string;
  @ValidateIf(supplied) @IsString() @MaxLength(11) phone?: string;
  @ValidateIf(supplied) @IsString() @MaxLength(110) address?: string;
  @ValidateIf(supplied) @IsBoolean() official?: boolean;
  @ValidateIf(supplied) @IsBoolean() singleQuota?: boolean;
}
class FilingInput extends PeriodInput {
  @IsIn([
    'review',
    'send',
    'receipt',
    'darf',
    'simulate-review',
    'simulate-send',
  ])
  action!:
    | 'review'
    | 'send'
    | 'receipt'
    | 'darf'
    | 'simulate-review'
    | 'simulate-send';
  @ValidateIf(supplied) @IsIn(['DIRPF', 'DCTFWeb']) form?: 'DIRPF' | 'DCTFWeb';
  @ValidateIf(supplied) @IsString() @MaxLength(10) date?: string;
  @ValidateIf(supplied) @IsString() @MaxLength(32) confirmation?: string;
  @ValidateIf(supplied) @Matches(/^[a-f0-9]{64}$/) fingerprint?: string;
}
class RecordInput {
  @IsInt() @Min(0) version!: number;
  @IsObject() details!: Record<string, unknown>;
}

@ApiExcludeController()
@UseGuards(ExecutionEnvironmentGuard)
@Controller('companies/:id/individual-book')
export class IndividualBookController {
  constructor(
    private readonly book: IndividualBookService,
    private readonly settlement: SettlementService,
  ) {}
  @Get()
  @RequirePermission('nfse.companies.view')
  async list(
    @Param('id', ParseUUIDPipe) id: string,
    @Query('year', ParseIntPipe) year: number,
    @Req() req: RequestWithAuthContext,
  ) {
    return data(await this.book.read(id, req.authContext!, year));
  }
  @Get('notes')
  @Header('Cache-Control', 'private, no-store')
  @RequirePermission('nfse.companies.view')
  async center(
    @Param('id', ParseUUIDPipe) id: string,
    @Query('year', ParseIntPipe) year: number,
    @Req() req: RequestWithAuthContext,
  ) {
    return data(await this.book.center(id, req.authContext!, year));
  }
  @Get('assessment')
  @RequirePermission('nfse.companies.view')
  async assessment(
    @Param('id', ParseUUIDPipe) id: string,
    @Query('year', ParseIntPipe) year: number,
    @Req() req: RequestWithAuthContext,
  ) {
    return data(await this.book.assessment(id, req.authContext!, year));
  }
  @Get('deadlines')
  @RequirePermission('nfse.companies.view')
  async deadlines(
    @Param('id', ParseUUIDPipe) id: string,
    @Query('period') period: string,
    @Req() req: RequestWithAuthContext,
  ) {
    return data(await this.book.deadlines(id, req.authContext!, period));
  }

  @Get('settlement')
  @Header('Cache-Control', 'private, no-store')
  @RequirePermission('nfse.companies.view')
  async preview(
    @Param('id', ParseUUIDPipe) id: string,
    @Query('period') period: string,
    @Query('date') date: string,
    @Req() req: RequestWithAuthContext,
  ) {
    return data(
      await this.settlement.preview(id, req.authContext!, period, date),
    );
  }
  @Post('guide')
  @Header('Cache-Control', 'private, no-store')
  @RequirePermission('nfse.companies.manage')
  async guide(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: GuideInput,
    @Req() req: RequestWithAuthContext,
  ) {
    return data(await this.settlement.guide(id, req.authContext!, input));
  }
  @Post('filing')
  @Header('Cache-Control', 'private, no-store')
  @RequirePermission('nfse.companies.manage')
  async filing(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: FilingInput,
    @Req() req: RequestWithAuthContext,
  ) {
    return data(await this.settlement.filing(id, req.authContext!, input));
  }
  @Put(':entry')
  @RequirePermission('nfse.companies.manage')
  async save(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('entry', ParseUUIDPipe) entry: string,
    @Body() input: RecordInput,
    @Req() req: RequestWithAuthContext,
  ) {
    return data(
      await this.book.change(
        id,
        req.authContext!,
        entry,
        input.version,
        input.details,
      ),
    );
  }
  @Delete(':entry')
  @RequirePermission('nfse.companies.manage')
  async remove(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('entry', ParseUUIDPipe) entry: string,
    @Query('version', ParseIntPipe) version: number,
    @Req() req: RequestWithAuthContext,
  ) {
    return data(await this.book.change(id, req.authContext!, entry, version));
  }
}
