import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { isValidCpf } from '@/shared/fiscal/cpf';
import { isValidCnpj } from '@/shared/fiscal/cnpj';
import type { AuthContext } from '@/modules/auth/auth-context';
import { executionEnvironment } from '@/modules/auth/execution-environment.guard';
import { CompanyService } from './company.service';
import { IntegraContador, readA1 } from './integra-contador';
import {
  IntegraStore,
  isOperator,
  canFile,
  type Profile,
  type Credentials,
} from './integra-store';

type Input = Credentials & {
  revision: string;
  pfx: string;
  confirmLive: boolean;
};
function summary(p: Profile, auth: AuthContext) {
  const mine = p.operatorId === auth.authUserId;
  const expired = Date.parse(p.certificateUntil) <= Date.now();
  return {
    state: 'saved' as const,
    revision: p.revision,
    mine,
    expired,
    cpfEnd: p.cpf.slice(-4),
    contractor: p.contractor,
    certificateUntil: p.certificateUntil,
    checkedAt: p.checkedAt,
    dctfUntil: p.dctfUntil,
    grantChecked: p.grantChecked,
    dctfEnabled: mine && !expired && p.env === 'live' && canFile(p),
  };
}
@Injectable()
export class IntegraSetupService {
  constructor(
    private readonly companies: CompanyService,
    private readonly store: IntegraStore,
    private readonly api: IntegraContador,
  ) {}
  private async check(company: string, auth: AuthContext) {
    if (!isOperator(auth) || !auth.permissions.includes('nfse.companies.view'))
      throw new ForbiddenException();
    const issuer = await this.companies.findById(
      company,
      auth.activeTenantId,
      executionEnvironment(auth),
    );
    if (!['prpf', 'pfae_services', 'pfae_rental'].includes(issuer.issuerKind))
      throw new NotFoundException();
    if (
      !auth.permissions.includes(
        issuer.issuerKind === 'prpf'
          ? 'nfe.documents.view'
          : 'nfse.invoices.view',
      )
    )
      throw new ForbiddenException();
    return this.store.legacy(company, auth);
  }
  async get(id: string, auth: AuthContext) {
    const company = id.toLowerCase();
    const legacy = await this.check(company, auth);
    if (legacy)
      return {
        state: 'managed' as const,
        mine: legacy.operatorId === auth.authUserId,
      };
    const saved = await this.store.read(company, auth);
    return saved ? summary(saved, auth) : { state: 'empty' as const };
  }
  private async current(company: string, auth: AuthContext, revision: string) {
    if (await this.check(company, auth)) throw new ForbiddenException();
    const old = await this.store.read(company, auth);
    if ((old?.revision ?? 'new') !== revision) throw new ConflictException();
    return old;
  }
  async save(id: string, auth: AuthContext, input: Input) {
    const company = id.toLowerCase();
    await this.current(company, auth, input.revision);
    if (!isValidCpf(input.cpf) || !isValidCnpj(input.contractor))
      throw new BadRequestException('Confira CPF e CNPJ.');
    const { cpf, contractor, consumerKey, consumerSecret, passphrase, pfx } =
      input;
    const entry = {
      company,
      env: executionEnvironment(auth),
      tenantId: auth.activeTenantId,
      operatorId: auth.authUserId,
      cpf,
      contractor,
      consumerKey,
      consumerSecret,
      passphrase,
      pfx,
      certificateUntil: '',
      checkedAt: null,
      grantChecked: false,
      dctfUntil: null,
    };
    return this.verify(entry, input.revision, input.confirmLive, auth);
  }
  async recheck(id: string, auth: AuthContext, revision: string) {
    const old = await this.current(id.toLowerCase(), auth, revision);
    if (!old || old.operatorId !== auth.authUserId || old.env !== 'live')
      throw new ForbiddenException();
    return this.verify(old, revision, true, auth);
  }
  private async verify(
    entry: Omit<Profile, 'revision'>,
    previous: string,
    confirmLive: boolean,
    auth: AuthContext,
  ) {
    if ((entry.env === 'live') !== confirmLive) throw new BadRequestException();
    const cert = await readA1(entry).catch(() => {
      throw new UnprocessableEntityException(
        'Confira o A1, validade, CNPJ e senha.',
      );
    });
    entry.certificateUntil = cert.notAfter.toISOString();
    if (entry.env === 'live') {
      const client = await this.api.connect(entry);
      entry.checkedAt = new Date().toISOString();
      try {
        entry.dctfUntil = await client.grants();
        entry.grantChecked = true;
      } catch {
        // Authentication succeeded. Keep Sicalc available while blocking unverified DCTFWeb.
        entry.dctfUntil = null;
        entry.grantChecked = false;
      }
    }
    return summary(await this.store.save(entry, previous), auth);
  }
  async remove(id: string, auth: AuthContext, revision: string) {
    const company = id.toLowerCase();
    await this.current(company, auth, revision);
    await this.store.remove(company, auth, revision);
    return { state: 'empty' as const };
  }
}
