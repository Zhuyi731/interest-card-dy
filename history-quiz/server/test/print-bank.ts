import type { Category, Question } from '../src/quiz/quiz-engine.ts';
import { DYNASTY_QUESTIONS } from '../src/quiz/bank/dynasty.ts';
import { FIGURE_QUESTIONS } from '../src/quiz/bank/figure.ts';
import { IDIOM_QUESTIONS } from '../src/quiz/bank/idiom.ts';
import { INVENTION_QUESTIONS } from '../src/quiz/bank/invention.ts';
import { TRIVIA_QUESTIONS } from '../src/quiz/bank/trivia.ts';

const GROUPS: Record<Category, readonly Question[]> = {
  dynasty: DYNASTY_QUESTIONS,
  figure: FIGURE_QUESTIONS,
  invention: INVENTION_QUESTIONS,
  idiom: IDIOM_QUESTIONS,
  trivia: TRIVIA_QUESTIONS,
};
const DIFFICULTY_LABELS = { easy: '易', medium: '中', hard: '难' } as const;
const KEYS = ['A', 'B', 'C', 'D'];

const cell = (text: string) => text.replace(/\|/g, '\|');
const categories = process.argv.slice(2) as Category[];
if (categories.length === 0 || categories.some((c) => !(c in GROUPS))) {
  console.error('用法：node server/test/print-bank.ts <dynasty|figure|invention|idiom|trivia> [...]');
  process.exit(1);
}
for (const category of categories) {
  console.log(`\n### ${category}（${GROUPS[category].length} 题）\n`);
  console.log('| id | 难度 | 题干 | 选项 | 答案 | 解析 | 冷知识 |');
  console.log('|---|---|---|---|---|---|---|');
  for (const q of GROUPS[category]) {
    const options = q.options.map((o, i) => `${KEYS[i]}.${o}`).join(' ');
    console.log(
      `| ${q.id} | ${DIFFICULTY_LABELS[q.difficulty]} | ${cell(q.stem)} | ${cell(options)} | ${KEYS[q.answerIndex]} | ${cell(q.explanation)} | ${cell(q.funFact)} |`,
    );
  }
}
