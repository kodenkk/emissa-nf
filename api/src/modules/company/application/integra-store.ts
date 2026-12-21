import {
  ConflictException,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { runWithTenant } from '@/infra/persistence/typeorm/tenant-context.storage';
import { SecretsCipherService } from '@/infra/shared/secrets-cipher.service';
import type { AuthContext } from '@/modules/auth/auth-context';
import { executionEnvironment } from '@/modules/auth/execution-environment.guard';
import { isValidCpf } from '@/shared/fiscal/cpf';
import { today } from './late-payment';

export type Credentials = {
  cpf: string;
  contractor: string;
  consumerKey: string;
  consumerSecret: string;
  passphrase: string;
};
export type Binding = Credentials & {
  tenantId: string;
  operatorId: string;
  pfxFile?: string;
  pfx?: string;
  dctfUntil?: string | null;
  certificateUntil?: string;
};
export type Profile = Binding & {
  pfx: string;
  company: string;
  env: string;
  revision: string;
  certificateUntil: string;
  checkedAt: string | null;
  dctfUntil: string | null;
  grantChecked: boolean;
};

export function isOperator(auth: AuthContext) {
  return (
    auth.contextType === 'tenant' &&
    auth.principalType === 'tenant_member' &&
    !!auth.sessionId &&
    !auth.mcpConnectionId &&
    auth.role === 'admin' &&
    !!auth.authUserId &&
    auth.permissions.includes('nfse.companies.manage')
  );
}
export function canFile(binding: Binding) {
  // File-managed installations predate local grant checks and rely on Serpro enforcement.
  return (
    !!binding.pfxFile || (!!binding.dctfUntil && binding.dctfUntil >= today())
  );
}
const failed = () =>
  new ServiceUnavailableException(
    'A configuração protegida está indisponível.',
  );
const conflict = () =>
  new ConflictException('A configuração mudou. Recarregue a página.');
@Injectable()
export class IntegraStore {
  constructor(
    @InjectDataSource() private readonly db: DataSource,
    private readonly cipher: SecretsCipherService,
  ) {}
  private get table() {
    const opts = this.db.options;
    return (
      this.db.driver.escape(
        'schema' in opts ? (opts.schema ?? 'corvo') : 'corvo',
      ) + '.integra_profiles'
    );
  }
  async legacy(company: string, auth: AuthContext): Promise<Binding | null> {
    const path = process.env.EMISSA_SERPRO_CONFIG;
    if (!path || executionEnvironment(auth) !== 'live') return null;
    try {
      const b: Binding = JSON.parse(await readFile(path, 'utf8'))[
        company.toLowerCase()
      ];
      if (!b || b.tenantId !== auth.activeTenantId) return null;
      if (
        !/^\d{11}$/.test(b.cpf) ||
        !isValidCpf(b.cpf) ||
        !/^[0-9A-Z]{12}\d{2}$/.test(b.contractor) ||
        !b.consumerKey ||
        !b.consumerSecret ||
        !b.pfxFile ||
        typeof b.passphrase !== 'string' ||
        !b.operatorId
      )
        throw failed();
      return b;
    } catch {
      throw failed();
    }
  }
  async read(company: string, auth: AuthContext): Promise<Profile | null> {
    const tenant = auth.activeTenantId,
      env = executionEnvironment(auth);
    const [row] = await runWithTenant(tenant, () =>
      this.db.query(
        'SELECT revision,encrypted FROM ' +
          this.table +
          ' WHERE tenant_id=$1 AND company_id=$2 AND environment=$3',
        [tenant, company, env],
      ),
    );
    if (!row) return null;
    try {
      const profile: Profile = JSON.parse(this.cipher.decrypt(row.encrypted));
      if (
        profile.tenantId !== tenant ||
        profile.company !== company ||
        profile.env !== env ||
        profile.revision !== row.revision ||
        profile.pfxFile ||
        !profile.pfx
      )
        throw failed();
      return profile;
    } catch {
      throw failed();
    }
  }
  async save(profile: Omit<Profile, 'revision'>, previous: string) {
    const { company, tenantId, env } = profile;
    const record = { ...profile, revision: randomUUID() };
    let encrypted: string;
    try {
      encrypted = this.cipher.encrypt(JSON.stringify(record));
    } catch {
      throw failed();
    }
    const values = [tenantId, company, env, record.revision, encrypted];
    const result = await runWithTenant(tenantId, () =>
      this.db.query(
        previous === 'new'
          ? 'INSERT INTO ' +
              this.table +
              ' (tenant_id,company_id,environment,revision,encrypted) VALUES ($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING RETURNING revision'
          : 'WITH changed AS (UPDATE ' +
              this.table +
              ' SET revision=$4, encrypted=$5, updated_at=now() WHERE tenant_id=$1 AND company_id=$2 AND environment=$3 AND revision=$6 RETURNING revision) SELECT revision FROM changed',
        previous === 'new' ? values : [...values, previous],
      ),
    );
    if (result[0]?.revision !== record.revision) throw conflict();
    return record;
  }
  async remove(company: string, auth: AuthContext, revision: string) {
    const tenant = auth.activeTenantId;
    const rows = await runWithTenant(tenant, () =>
      this.db.query(
        'WITH removed AS (DELETE FROM ' +
          this.table +
          ' WHERE tenant_id=$1 AND company_id=$2 AND environment=$3 AND revision=$4 RETURNING revision) SELECT revision FROM removed',
        [tenant, company, executionEnvironment(auth), revision],
      ),
    );
    if (rows[0]?.revision !== revision) throw conflict();
  }
}
