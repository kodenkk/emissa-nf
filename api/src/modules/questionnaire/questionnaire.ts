import { BadRequestException } from '@nestjs/common';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  Equals,
  IsArray,
  IsInt,
  IsUUID,
  Max,
  Min,
} from 'class-validator';
import { catalog } from './catalog-v1';

export class ShareQuestionnaire {
  @IsUUID('4') id!: string;
  @Equals(1) version!: number;
  @Equals(true) consent!: boolean;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(12)
  @IsInt({ each: true })
  @Min(0, { each: true })
  @Max(64, { each: true })
  choices!: number[];

  @IsArray()
  @ArrayUnique()
  @ArrayMaxSize(2)
  @IsInt({ each: true })
  @Min(0, { each: true })
  @Max(11, { each: true })
  monthly!: number[];
}

type Node = {
  title: string;
  field?: string;
  options: { label: string; monthly?: string; next: number | string }[];
};
type Answer = { question: string; answer: string; field?: string };

// Only predefined labels can reach storage. No search text, free-form answers or client-supplied verdicts.
export function resolveAnswers({ choices, monthly }: ShareQuestionnaire) {
  const answers: Answer[] = [];
  let cursor: number | string = 0;
  const invalid = () =>
    new BadRequestException('Invalid questionnaire response');
  if (monthly.some((index) => index >= choices.length)) throw invalid();
  for (const [index, choice] of choices.entries()) {
    if (typeof cursor !== 'number') throw invalid();
    const node: Node = catalog[cursor];
    const option = node.options[choice];
    const byMonth = monthly.includes(index);
    if (!option || (byMonth && !option.monthly)) throw invalid();
    let answer = option.label;
    if (option.monthly) {
      answer = byMonth
        ? option.monthly + ' · média por mês'
        : answer + ' · no ano';
    }
    answers.push({ question: node.title, answer, field: node.field });
    cursor = option.next;
  }
  if (typeof cursor !== 'string') throw invalid();
  return { answers, outcome: cursor };
}
