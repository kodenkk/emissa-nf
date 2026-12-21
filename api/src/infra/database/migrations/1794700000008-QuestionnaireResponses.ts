import type { MigrationInterface, QueryRunner } from 'typeorm';

export class QuestionnaireResponses1794700000008 implements MigrationInterface {
  private table(runner: QueryRunner) {
    const options = runner.connection.options;
    const schema = 'schema' in options ? (options.schema ?? 'corvo') : 'corvo';
    return runner.connection.driver.escape(schema) + '.questionnaire_responses';
  }

  async up(runner: QueryRunner) {
    const table = this.table(runner);
    await runner.query(`CREATE TABLE ${table} (
      id uuid PRIMARY KEY,
      version smallint NOT NULL,
      submitted_on date NOT NULL DEFAULT (now() AT TIME ZONE 'America/Sao_Paulo')::date,
      outcome text NOT NULL CHECK (outcome IN ('likely','unlikely','registered','review')),
      answers jsonb NOT NULL CHECK (jsonb_typeof(answers) = 'array')
    )`);
    await runner.query(
      `CREATE INDEX idx_questionnaire_date ON ${table} (submitted_on)`,
    );
  }

  async down(runner: QueryRunner) {
    await runner.query('DROP TABLE ' + this.table(runner));
  }
}
