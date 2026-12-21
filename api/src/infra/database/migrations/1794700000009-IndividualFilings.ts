import type { MigrationInterface, QueryRunner } from 'typeorm';

export class IndividualFilings1794700000009 implements MigrationInterface {
  private schema(runner: QueryRunner) {
    const options = runner.connection.options;
    return runner.connection.driver.escape(
      'schema' in options ? (options.schema ?? 'corvo') : 'corvo',
    );
  }

  async up(runner: QueryRunner) {
    const schema = this.schema(runner);
    const table = schema + '.individual_filings';
    await runner.query(`CREATE TABLE ${table} (
      tenant_id uuid NOT NULL,
      company_id uuid NOT NULL,
      environment varchar(10) NOT NULL CHECK (environment IN ('test','live')),
      taxpayer_hash char(64) NOT NULL,
      period char(7) NOT NULL,
      fingerprint char(64) NOT NULL,
      operator_id uuid NOT NULL,
      started_at timestamptz NOT NULL DEFAULT now(),
      receipt varchar(64),
      confirmed_at timestamptz,
      PRIMARY KEY (tenant_id, environment, taxpayer_hash, period),
      FOREIGN KEY (company_id, tenant_id, environment)
        REFERENCES ${schema}.nfse_companies(id, tenant_id, environment) ON DELETE CASCADE
    )`);

    await runner.query(`ALTER TABLE ${table} ENABLE ROW LEVEL SECURITY`);
    await runner.query(`ALTER TABLE ${table} FORCE ROW LEVEL SECURITY`);
    const scope =
      "tenant_id::text = current_setting('app.current_tenant_id',true)";
    await runner.query(
      `CREATE POLICY tenant_isolation ON ${table} USING (${scope}) WITH CHECK (${scope})`,
    );
  }

  async down(runner: QueryRunner) {
    await runner.query(`DROP TABLE ${this.schema(runner)}.individual_filings`);
  }
}
