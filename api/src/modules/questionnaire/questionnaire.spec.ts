import { randomUUID } from 'node:crypto';
import { PLATFORM_ADMIN_ONLY } from '@/modules/auth/platform-admin-only.decorator';
import { createValidationPipe } from '@/shared/http/validation-pipe';
import { resolveAnswers, ShareQuestionnaire } from './questionnaire';
import { QuestionnaireReportController } from './questionnaire.module';

const submission: ShareQuestionnaire = {
  version: 1,
  consent: true,
  id: randomUUID(),
  choices: [0, 0, 0, 2, 0, 1],
  monthly: [5],
};

it('reconstructs only predefined labels and the outcome', () => {
  const { answers, outcome } = resolveAnswers(submission);
  expect(outcome).toBe('likely');
  expect(answers[4]).toMatchObject({ field: 'profession', answer: 'Diarista' });
  expect(answers[5].answer).toBe('A partir de R$ 4.584 · média por mês');
  expect(resolveAnswers({ ...submission, monthly: [] }).answers[5].answer).toBe(
    'R$ 55.000 ou mais · no ano',
  );
});

it.each([
  { choices: [0] },
  { choices: [3, 0] },
  { choices: [72] },
  { monthly: [0] },
  { monthly: [8] },
])('rejects an invalid path %j', (input) => {
  expect(() => resolveAnswers({ ...submission, ...input })).toThrow();
});

it.each([
  { consent: false },
  { consent: undefined },
  { version: 2 },
  { id: 'invalid' },
  { email: 'hidden' },
  { choices: ['text'] },
  { choices: Array(20).fill(0) },
])('rejects invalid sharing input %j', async (input) => {
  await expect(
    createValidationPipe().transform(
      { ...submission, ...input },
      { type: 'body', metatype: ShareQuestionnaire },
    ),
  ).rejects.toThrow();
});

it('restricts reporting to platform administrators', () => {
  expect(
    Reflect.getMetadata(PLATFORM_ADMIN_ONLY, QuestionnaireReportController),
  ).toBe(true);
});
