import type { MigrationInterface, QueryRunner } from 'typeorm';

export class AddIssuerKind1794700000006 implements MigrationInterface {
  private table(runner: QueryRunner): string {
    const options = runner.connection.options;
    const schema = 'schema' in options ? options.schema ?? 'corvo' : 'corvo';
    return `${runner.connection.driver.escape(schema)}.nfse_companies`;
  }

  async up(runner: QueryRunner): Promise<void> {
    await runner.query(`ALTER TABLE ${this.table(runner)}
      ADD COLUMN issuer_kind varchar(16) NOT NULL DEFAULT 'company',
      ADD CONSTRAINT ck_company_issuer_kind CHECK (issuer_kind IN ('company','pfae_services','pfae_rental','prpf'))`);
  }

  async down(runner: QueryRunner): Promise<void> {
    await runner.query(`ALTER TABLE ${this.table(runner)} DROP COLUMN issuer_kind`);
  }
}
