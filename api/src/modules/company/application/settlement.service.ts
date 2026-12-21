import { canFile, isOperator } from './integra-store';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { createHash } from 'node:crypto';
import { DataSource } from 'typeorm';
import { InjectDataSource } from '@nestjs/typeorm';
import type { AuthContext } from '@/modules/auth/auth-context';
import { executionEnvironment } from '@/modules/auth/execution-environment.guard';
import { runWithTenant } from '@/infra/persistence/typeorm/tenant-context.storage';
import { IndividualBookService } from './individual-book.service';
import { IntegraContador } from './integra-contador';
import { bankDay, calendar } from './fiscal-calendar';
import {
  charges,
  nextMonth,
  selic,
  today,
  validateDate,
  validatePeriod,
} from './late-payment';
import { guidePdf } from './guide-pdf';

const digest = (...values: unknown[]) =>
  createHash('sha256').update(JSON.stringify(values)).digest('hex');
type Input = {
  period: string;
  date: string;
  kind: string;
  fingerprint: string;
  name?: string;
  identifier?: string;
  phone?: string;
  address?: string;
  official?: boolean;
  singleQuota?: boolean;
};
type Status = { receipt: string | null; started_at: string };
type Tax = Extract<
  Awaited<ReturnType<IndividualBookService['assessment']>>,
  { supported: true }
>;
type Event = {
  period: string;
  action:
    | 'review'
    | 'send'
    | 'receipt'
    | 'darf'
    | 'simulate-review'
    | 'simulate-send';
  form?: 'DIRPF' | 'DCTFWeb';
  date?: string;
  confirmation?: string;
  fingerprint?: string;
};

export function debts(tax: Tax, period: string) {
  const month = tax.months[+period.slice(5) - 1],
    a = tax.annual;
  const rural = !!month.ruralBase;
  const mixed = rural && !!month.ownBase;
  const pending = tax.months.some(
    (m) => m.period <= period && m.unclassified > 0,
  );
  const obligations = [
    {
      kind: 'carne',
      code: '0190',
      principal: month.outstanding,
      review: pending,
      applies: tax.profiles.some((k) => k !== 'prpf') || !!month.outstanding,
    },
    {
      kind: 'inss',
      code: rural ? '1287' : month.plan === 'simple' ? '1163' : '1007',
      principal: Math.max(
        0,
        month.inss.own + month.inss.complement - month.inssPaid,
      ),
      review: !!(
        mixed ||
        month.incompatible ||
        month.unclassified ||
        (month.inss.complement && month.companyBase)
      ),
      applies: tax.profiles.some((k) => k !== 'pfae_rental'),
    },
    {
      kind: 'rural',
      code: 'DCTFWeb',
      principal: Math.max(0, month.own.total - month.ruralPaid),
      review: !!(month.unknownBuyer || month.undated),
      applies: tax.profiles.includes('prpf'),
    },
    {
      kind: 'quota',
      code: '0211',
      principal: Math.max(0, a.balance - a.annualPaid),
      review: !!(a.unclassified || a.highIncome || a.annualPaid),
      applies: true,
    },
  ];
  return obligations.filter((d) => d.applies);
}
@Injectable()
export class SettlementService {
  constructor(
    private readonly book: IndividualBookService,
    private readonly integra: IntegraContador,
    @InjectDataSource() private readonly db: DataSource,
  ) {}
  private get table() {
    const opts = this.db.options;
    return (
      this.db.driver.escape(
        'schema' in opts ? (opts.schema ?? 'corvo') : 'corvo',
      ) + '.individual_filings'
    );
  }
  private async status(
    auth: AuthContext,
    cpf: string,
    period: string,
  ): Promise<Status | null> {
    const tenant = auth.activeTenantId;
    const rows = await runWithTenant(tenant, () =>
      this.db.query(
        'SELECT receipt,started_at FROM ' +
          this.table +
          " WHERE tenant_id=$1 AND environment='live' AND taxpayer_hash=$2 AND period=$3",
        [tenant, digest(tenant, cpf), period],
      ),
    );
    return rows[0] ?? null;
  }
  async preview(
    company: string,
    auth: AuthContext,
    period: string,
    date: string,
  ) {
    return (await this.calculate(company, auth, period, date)).preview;
  }
  private async calculate(
    company: string,
    auth: AuthContext,
    period: string,
    date: string,
  ) {
    validatePeriod(period);
    validateDate(date);
    const now = today();
    if (date < period + '-01' || +date.slice(0, 4) > +now.slice(0, 4) + 1)
      throw new BadRequestException('Data fora do período.');
    const tax = await this.book.assessment(company, auth, +period.slice(0, 4));
    if (!tax.supported) throw new BadRequestException();
    const next = nextMonth(period);
    const [monthly, annual, rates, binding] = await Promise.all([
      calendar(next),
      now > '2026-12-31' ? calendar('2027-05') : null,
      date.slice(0, 7) > nextMonth(next)
        ? selic(now)
        : new Map<string, number>(),
      this.integra.binding(company, auth),
    ]);
    const filing = binding
      ? await this.status(auth, binding.cpf, period)
      : null;
    const test = executionEnvironment(auth) === 'test';
    const items = debts(tax, period).map((d) => {
      const annualTax = d.kind === 'quota';
      const due = (annualTax ? annual : monthly)?.items.find(
        (i) => i.kind === d.kind,
      );
      const confirmed =
        !!due?.official &&
        (!annualTax ||
          annual?.items.some(
            (i) => i.official && i.kind === 'dirpf' && i.date === due.date,
          ) === true);
      const result = due
        ? charges(d.principal, due.date, date, rates, d.kind === 'inss')
        : null;
      const closed = (annualTax ? '2026-12' : period) < now.slice(0, 7);
      const issue = !d.principal
        ? 'empty'
        : !tax.configured
          ? 'settings'
          : d.review
            ? 'review'
            : d.principal < 1000
              ? 'minimum'
              : !closed
                ? 'open'
                : date < now || !bankDay(new Date(date))
                  ? 'date'
                  : !confirmed
                    ? 'forecast'
                    : result?.total == null
                      ? 'rate'
                      : null;
      const row = {
        ...d,
        period: annualTax ? '2026-12' : period,
        date,
        due: due?.date ?? null,
        confirmed,
        result,
        issue,
      };
      return {
        ...row,
        fingerprint: digest(
          auth.activeTenantId,
          company,
          test,
          period,
          row,
          binding?.cpf,
          binding?.contractor,
        ),
      };
    });
    // Keep the binding used to hash the preview private and reuse it for issuance.
    const preview = {
      test,
      items,
      filing,
      dctfEnabled: !!binding && canFile(binding),
      cpfEnd: binding?.cpf.slice(-4) ?? null,
    };
    return { preview, binding };
  }
  async guide(company: string, auth: AuthContext, input: Input) {
    if (!auth.permissions.includes('nfse.companies.manage'))
      throw new ForbiddenException();
    const { period, date, kind } = input;
    const {
      preview: { test, items },
      binding,
    } = await this.calculate(company, auth, period, date);
    const row = items.find((i) => i.kind === kind);
    if (!row || row.fingerprint !== input.fingerprint)
      throw new ConflictException('Atualize a prévia.');
    if (
      !row.result ||
      !row.due ||
      (kind === 'rural' && !test) ||
      (row.issue &&
        !(
          test &&
          ['open', 'forecast', 'date', 'settings'].includes(row.issue) &&
          !row.review &&
          row.principal > 0
        ))
    )
      throw new BadRequestException('Revise a apuração e a data de pagamento.');
    if (!test && kind === 'quota' && input.singleQuota !== true)
      throw new BadRequestException();
    if (input.official) {
      if (
        test ||
        !isOperator(auth) ||
        !binding ||
        row.issue ||
        !row.confirmed ||
        (kind !== 'carne' && kind !== 'quota')
      )
        throw new ForbiddenException();
      const { interest, total, fine } = row.result;
      if (interest === null || total === null) throw new BadRequestException();
      const client = await this.integra.connect(binding);
      if (kind === 'quota')
        return client.quota({
          year: row.period.slice(0, 4),
          due: row.due,
          date,
          principal: row.principal,
          fine,
          interest,
          total,
        });
      return client.carne(period, row.due, date, row.principal);
    }
    const pdf = await guidePdf(
      { ...row, ...row.result, due: row.due },
      test ? {} : input,
      test,
    );
    return { pdf, total: row.result.total };
  }
  private async simulate(company: string, auth: AuthContext, input: Event) {
    if (executionEnvironment(auth) !== 'test' || !isOperator(auth))
      throw new ForbiddenException();
    const { form, period, action } = input;
    if (form !== 'DIRPF' && form !== 'DCTFWeb') throw new BadRequestException();
    const tax = await this.book.assessment(company, auth, +period.slice(0, 4));
    if (!tax.supported) throw new BadRequestException();
    const annual = form === 'DIRPF';
    const reference = annual ? period.slice(0, 4) : period;
    const m = tax.months[+period.slice(5) - 1];
    const a = tax.annual;
    const money = (cents: number) =>
      (cents / 100).toLocaleString('pt-BR', {
        style: 'currency',
        currency: 'BRL',
      });
    const summary = [
      'NotaPF | SIMULAÇÃO SEM VALOR FISCAL',
      form + ' · ' + reference,
      'Perfil ' + company,
      'Prévia com os lançamentos disponíveis. Nenhum envio à Receita.',
      ...(annual
        ? [
            'Rendimentos tributáveis   ' + money(a.income),
            'Imposto apurado   ' + money(a.tax),
            'Créditos   ' + money(a.credits),
            'Saldo antes das cotas   ' + money(a.balance),
            'Cotas pagas   ' + money(a.annualPaid),
          ]
        : [
            'INSS próprio e complemento   ' +
              money(m.inss.own + m.inss.complement),
            'INSS pago   ' + money(m.inssPaid),
            'Funrural próprio   ' + money(m.own.total),
            'Funrural pago   ' + money(m.ruralPaid),
            'Funrural do adquirente   ' + money(m.buyer.total),
          ]),
    ].join('\n');
    const tenant = auth.activeTenantId;
    const fingerprint = digest(
      tenant,
      company,
      'test',
      summary,
      annual ? tax : m,
    );
    // A simulation is scoped to one issuer, form and snapshot, independent of live CPF keys.
    const key = [
      tenant,
      digest('simulation', company, form, fingerprint),
      annual ? reference + '-12' : period,
      company,
      fingerprint,
    ];
    if (action === 'simulate-send') {
      if (
        input.fingerprint !== fingerprint ||
        input.confirmation !== 'SIMULAR ' + form + ' ' + reference
      )
        throw new ConflictException('Revise a simulação atual.');
      const receipt = 'TESTE-' + fingerprint.slice(0, 20).toUpperCase();
      await runWithTenant(tenant, () =>
        this.db.query(
          'INSERT INTO ' +
            this.table +
            " (tenant_id,taxpayer_hash,period,company_id,fingerprint,operator_id,environment,receipt,confirmed_at) VALUES ($1,$2,$3,$4,$5,$6,'test',$7,now()) ON CONFLICT DO NOTHING",
          [...key, auth.authUserId, receipt],
        ),
      );
    }
    const [saved] = await runWithTenant(tenant, () =>
      this.db.query(
        'SELECT receipt,confirmed_at FROM ' +
          this.table +
          " WHERE tenant_id=$1 AND taxpayer_hash=$2 AND period=$3 AND company_id=$4 AND fingerprint=$5 AND environment='test'",
        key,
      ),
    );
    if (action === 'simulate-send' && !saved) throw new ConflictException();
    return {
      summary,
      fingerprint,
      receipt: saved?.receipt as string | undefined,
      confirmedAt: saved?.confirmed_at as Date | undefined,
    };
  }
  async filing(company: string, auth: AuthContext, input: Event) {
    const { period, action } = input;
    validatePeriod(period);
    if (action === 'simulate-review' || action === 'simulate-send')
      return this.simulate(company, auth, input);
    if (input.form || executionEnvironment(auth) !== 'live')
      throw new ForbiddenException();
    const now = today();
    if (period >= now.slice(0, 7))
      throw new BadRequestException('A competência ainda não terminou.');
    await this.book.assessment(company, auth, +period.slice(0, 4));
    const binding = await this.integra.binding(company, auth);
    if (!binding || !canFile(binding)) throw new ForbiddenException();
    const tenant = auth.activeTenantId;
    const key = [tenant, digest(tenant, binding.cpf), period];
    if (action === 'receipt' || action === 'darf') {
      if (action === 'darf') {
        validateDate(input.date!);
        if (
          input.date! < now ||
          input.date!.slice(0, 7) !== now.slice(0, 7) ||
          !bankDay(new Date(input.date!))
        )
          throw new BadRequestException('Escolha um dia útil do mês atual.');
      }
      const client = await this.integra.connect(binding);
      return {
        pdf: await client.document(
          period,
          action === 'darf' ? input.date : undefined,
        ),
      };
    }
    if (await this.status(auth, binding.cpf, period))
      throw new ConflictException(
        'Já houve uma tentativa de transmissão. Consulte o recibo.',
      );
    const client = await this.integra.connect(binding);
    const xml = await client.xml(period);
    const fingerprint = digest(
      ...key,
      company,
      auth.authUserId,
      binding.contractor,
      xml,
    );
    if (action === 'review') return { xml, fingerprint };
    if (
      action !== 'send' ||
      input.confirmation !== 'TRANSMITIR ' + period ||
      input.fingerprint !== fingerprint
    )
      throw new ConflictException('Confira a declaração atual antes do envio.');
    const signed = client.sign(xml);
    // Commit independently before calling Declarar. A timeout could mean acceptance.
    const inserted = await runWithTenant(tenant, () =>
      this.db.query(
        'INSERT INTO ' +
          this.table +
          " (tenant_id,taxpayer_hash,period,company_id,operator_id,environment,fingerprint) VALUES ($1,$2,$3,$4,$5,'live',$6) ON CONFLICT DO NOTHING RETURNING period",
        [...key, company, auth.authUserId, fingerprint],
      ),
    );
    if (!inserted.length)
      throw new ConflictException('Transmissão já iniciada.');
    const receipt = await client.deliver(period, signed);
    await runWithTenant(tenant, () =>
      this.db.query(
        'UPDATE ' +
          this.table +
          " SET receipt=$4,confirmed_at=now() WHERE tenant_id=$1 AND taxpayer_hash=$2 AND period=$3 AND environment='live' AND fingerprint=$5 AND company_id=$6",
        [...key, receipt, fingerprint, company],
      ),
    );
    return { receipt };
  }
}
