import type { MigrationInterface, QueryRunner } from 'typeorm';

export class IndividualRecords1794700000007 implements MigrationInterface {
  private schema(runner: QueryRunner) {
    const options = runner.connection.options;
    return runner.connection.driver.escape(
      'schema' in options ? (options.schema ?? 'corvo') : 'corvo',
    );
  }

  async up(runner: QueryRunner) {
    const schema = this.schema(runner);
    const table = schema + '.individual_records';
    await runner.query(`CREATE TABLE ${table} (
      tenant_id uuid NOT NULL,
      company_id uuid NOT NULL,
      environment varchar(10) NOT NULL CHECK (environment IN ('test','live')),
      id uuid NOT NULL,
      version integer NOT NULL DEFAULT 1,
      details jsonb NOT NULL CHECK (jsonb_typeof(details) = 'object'),
      updated_at timestamptz NOT NULL DEFAULT now(),
      PRIMARY KEY (tenant_id, company_id, environment, id),
      FOREIGN KEY (company_id, tenant_id, environment)
        REFERENCES ${schema}.nfse_companies(id, tenant_id, environment) ON DELETE CASCADE
    )`);
    await runner.query(`CREATE UNIQUE INDEX uq_individual_record_document ON ${table}
      (tenant_id,company_id,environment,(details->>'documentId')) WHERE details ? 'documentId'`);
    await runner.query(`ALTER TABLE ${table} ENABLE ROW LEVEL SECURITY`);
    await runner.query(`ALTER TABLE ${table} FORCE ROW LEVEL SECURITY`);
    const scope =
      "tenant_id::text = current_setting('app.current_tenant_id',true)";
    await runner.query(
      `CREATE POLICY tenant_isolation ON ${table} USING (${scope}) WITH CHECK (${scope})`,
    );
  }

  async down(runner: QueryRunner) {
    await runner.query(`DROP TABLE ${this.schema(runner)}.individual_records`);
  }
}
