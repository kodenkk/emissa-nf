import {
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Query,
  Req,
  Res,
  StreamableFile,
  UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsDate, IsInt, IsOptional, Max, Min } from 'class-validator';
import type { Response } from 'express';
import type { RequestWithAuthContext } from '@/modules/auth/auth-context';
import {
  ExecutionEnvironmentGuard,
  executionEnvironment,
} from '@/modules/auth/execution-environment.guard';
import { RequirePermission } from '@/modules/auth/require-permission.decorator';
import { CursorQuery } from '@/shared/http/pagination';
import { RawResponse } from '@/shared/http/response.interceptor';
import { ReceivedNfseService } from '../application/received-nfse.service';

export class ListReceivedNfseQuery extends CursorQuery {
  @ApiPropertyOptional({ minimum: 1, maximum: 100, default: 50 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  override limit?: number = undefined;

  @ApiPropertyOptional({
    type: String,
    format: 'date-time',
    description: 'Notes the portal generated at or after this instant.',
  })
  @IsOptional()
  @Type(() => Date)
  @IsDate()
  from?: Date;

  @ApiPropertyOptional({
    type: String,
    format: 'date-time',
    description: 'Notes the portal generated at or before this instant.',
  })
  @IsOptional()
  @Type(() => Date)
  @IsDate()
  to?: Date;
}

/**
 * NFS-e other people issued to the company (it is the taker or the intermediary), read from the
 * national portal feed that portal-sync stores. Nothing here touches emission.
 * Session only (no API key): a dashboard page, not part of the public API yet.
 */
@UseGuards(ExecutionEnvironmentGuard)
@ApiTags('companies')
@Controller('companies/:id/received-nfse')
export class ReceivedNfseController {
  constructor(private readonly received: ReceivedNfseService) {}

  @Get()
  @RequirePermission('nfse.invoices.view')
  @ApiOperation({ summary: 'List NFS-e received by a company' })
  list(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Query() query: ListReceivedNfseQuery,
    @Req() req: RequestWithAuthContext,
  ) {
    const auth = req.authContext!;
    return this.received.list(
      auth.activeTenantId,
      executionEnvironment(auth),
      id,
      { from: query.from, to: query.to },
      { limit: query.limit, cursor: query.cursor },
    );
  }

  @RawResponse()
  @Get(':documentId/xml')
  @RequirePermission('nfse.invoices.view')
  @ApiOperation({ summary: 'Download the XML of a received NFS-e' })
  async xml(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Param('documentId', new ParseUUIDPipe()) documentId: string,
    @Req() req: RequestWithAuthContext,
    @Res({ passthrough: true }) res: Response,
  ): Promise<string> {
    const auth = req.authContext!;
    const file = await this.received.xml(
      auth.activeTenantId,
      executionEnvironment(auth),
      id,
      documentId,
    );
    res.setHeader('Content-Type', 'application/xml');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${file.fileName}"`,
    );
    return String(file.content);
  }

  @RawResponse()
  @Get(':documentId/pdf')
  @RequirePermission('nfse.invoices.view')
  @ApiOperation({ summary: 'Download the DANFSe of a received NFS-e' })
  async pdf(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Param('documentId', new ParseUUIDPipe()) documentId: string,
    @Req() req: RequestWithAuthContext,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile> {
    const auth = req.authContext!;
    const file = await this.received.pdf(
      auth.activeTenantId,
      executionEnvironment(auth),
      id,
      documentId,
    );
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${file.fileName}"`);
    return new StreamableFile(file.content as Buffer);
  }
}
