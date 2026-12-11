import type { Question } from './quiz-engine';
import { DYNASTY_QUESTIONS } from './bank/dynasty';
import { FIGURE_QUESTIONS } from './bank/figure';
import { IDIOM_QUESTIONS } from './bank/idiom';
import { INVENTION_QUESTIONS } from './bank/invention';
import { TRIVIA_QUESTIONS } from './bank/trivia';

export const QUESTION_BANK: readonly Question[] = [
  ...DYNASTY_QUESTIONS,
  ...FIGURE_QUESTIONS,
  ...INVENTION_QUESTIONS,
  ...IDIOM_QUESTIONS,
  ...TRIVIA_QUESTIONS,
];
