import type { MigrationInterface, QueryRunner } from 'typeorm';

export class IndividualFeed1794700000011 implements MigrationInterface {
  private schema(r: QueryRunner) {
    const o = r.connection.options;
    return r.connection.driver.escape(
      'schema' in o ? (o.schema ?? 'corvo') : 'corvo',
    );
  }
  async up(r: QueryRunner) {
    const schema = this.schema(r);
    const common = `
      tenant_id uuid NOT NULL, company_id uuid NOT NULL,
      environment varchar(10) NOT NULL CHECK (environment IN ('test','live')),
      source text NOT NULL CHECK (source IN ('adn','sefaz')),
      identity_hash char(64) NOT NULL,
      FOREIGN KEY (company_id,tenant_id,environment)
      REFERENCES ${schema}.nfse_companies(id,tenant_id,environment) ON DELETE CASCADE`;
    const scope = 'tenant_id,company_id,environment,source,identity_hash';
    await r.query(`CREATE TABLE ${schema}.individual_feed_cursors (
      ${common}, nsu bigint NOT NULL DEFAULT 0, next_run_at timestamptz NOT NULL DEFAULT now(),
      last_success timestamptz, failed boolean NOT NULL DEFAULT false, PRIMARY KEY (${scope}))`);
    await r.query(`CREATE TABLE ${schema}.individual_feed (
      ${common}, id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
      access_key varchar(60) NOT NULL, issued_on date, note jsonb, cancelled boolean NOT NULL DEFAULT false,
      UNIQUE (tenant_id,company_id,environment,source,access_key))`);
    await r.query(
      `CREATE INDEX individual_feed_period ON ${schema}.individual_feed (tenant_id,company_id,environment,issued_on)`,
    );
    for (const table of ['individual_feed', 'individual_feed_cursors']) {
      const target = schema + '.' + table;
      await r.query('ALTER TABLE ' + target + ' ENABLE ROW LEVEL SECURITY');
      await r.query('ALTER TABLE ' + target + ' FORCE ROW LEVEL SECURITY');
      const policy =
        "tenant_id::text = current_setting('app.current_tenant_id',true)";
      await r.query(
        `CREATE POLICY tenant_isolation ON ${target} USING (${policy}) WITH CHECK (${policy})`,
      );
    }
  }
  async down(r: QueryRunner) {
    const schema = this.schema(r);
    await r.query(
      `DROP TABLE ${schema}.individual_feed, ${schema}.individual_feed_cursors`,
    );
  }
}
