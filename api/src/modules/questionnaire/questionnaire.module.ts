import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Injectable,
  Module,
  Post,
  Query,
  BadRequestException,
} from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { DataSource } from 'typeorm';
import { PublicRoute } from '@/modules/auth/application/public-route.decorator';
import { PlatformAdminCoreModule } from '@/modules/platform-admin/platform-admin-core.module';
import { PlatformAdminRoute } from '@/modules/platform-admin/platform-admin.guard';
import { resolveAnswers, ShareQuestionnaire } from './questionnaire';

type ReportRow = ReturnType<typeof resolveAnswers> & {
  count: number;
  latest: string;
};

@Injectable()
export class QuestionnaireRepository {
  constructor(private readonly db: DataSource) {}

  private get table() {
    const options = this.db.options;
    const schema = 'schema' in options ? (options.schema ?? 'corvo') : 'corvo';
    return this.db.driver.escape(schema) + '.questionnaire_responses';
  }

  async save(input: ShareQuestionnaire) {
    const { answers, outcome } = resolveAnswers(input);
    await this.db.query(
      `INSERT INTO ${this.table} (id, version, outcome, answers)
       VALUES ($1, $2, $3, $4::jsonb) ON CONFLICT (id) DO NOTHING`,
      [input.id, input.version, outcome, JSON.stringify(answers)],
    );
  }

  async report(days: string) {
    if (!['7', '30', '90', 'all'].includes(days))
      throw new BadRequestException();
    return this.db.query<ReportRow[]>(
      `SELECT outcome, answers, COUNT(*)::int AS count, MAX(submitted_on)::text AS latest
       FROM ${this.table}
       WHERE $1::int IS NULL OR submitted_on >= (now() AT TIME ZONE 'America/Sao_Paulo')::date - ($1::int - 1)
       GROUP BY outcome, answers
       ORDER BY count DESC, latest DESC, outcome, answers`,
      [days === 'all' ? null : Number(days)],
    );
  }
}

@ApiExcludeController()
@PublicRoute()
@Controller('questionnaire')
export class QuestionnaireController {
  constructor(private readonly repository: QuestionnaireRepository) {}

  @Post()
  @HttpCode(204)
  async share(@Body() input: ShareQuestionnaire) {
    await this.repository.save(input);
  }
}

@PlatformAdminRoute()
@Controller('platform/questionnaire')
export class QuestionnaireReportController {
  constructor(private readonly repository: QuestionnaireRepository) {}

  @Get()
  @Header('Cache-Control', 'private, no-store')
  async report(@Query('days') days = '30') {
    return this.repository.report(days);
  }
}

@Module({
  imports: [PlatformAdminCoreModule],
  controllers: [QuestionnaireController, QuestionnaireReportController],
  providers: [QuestionnaireRepository],
})
export class QuestionnaireModule {}
