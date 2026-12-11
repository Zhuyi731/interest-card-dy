import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { LENGTH_LIMITS, charLength, drawPaper, validateBank } from '../src/quiz/quiz-engine.ts';
import type { Category, Difficulty, Question } from '../src/quiz/quiz-engine.ts';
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

const EXPECTED: Record<Category, Record<Difficulty, number>> = {
  dynasty: { easy: 9, medium: 9, hard: 5 },
  figure: { easy: 7, medium: 7, hard: 4 },
  invention: { easy: 6, medium: 6, hard: 3 },
  idiom: { easy: 6, medium: 6, hard: 3 },
  trivia: { easy: 8, medium: 8, hard: 3 },
};

function checkGroup(category: Category): void {
  const list = GROUPS[category];
  assert.deepEqual(validateBank(list), [], '格式校验');
  for (const question of list) {
    const where = question.id;
    assert.equal(question.category, category, `${where} 类别`);
    assert.match(question.id, new RegExp(`^${category}-\\d{3}$`), `${where} id 格式`);
    assert.ok(charLength(question.stem) <= LENGTH_LIMITS.stem, `${where} 题干超过 ${LENGTH_LIMITS.stem} 字`);
    for (const option of question.options) {
      assert.ok(charLength(option) <= LENGTH_LIMITS.option, `${where} 选项「${option}」超过 ${LENGTH_LIMITS.option} 字`);
    }
    assert.ok(charLength(question.explanation) <= LENGTH_LIMITS.explanation, `${where} 解析超过 ${LENGTH_LIMITS.explanation} 字`);
    assert.ok(charLength(question.funFact) <= LENGTH_LIMITS.funFact, `${where} 冷知识超过 ${LENGTH_LIMITS.funFact} 字`);
    if (category === 'trivia') {
      assert.ok(question.funFact.trim().length > 0, `${where} 冷知识类必须有冷知识`);
    }
  }
  const counts: Record<Difficulty, number> = { easy: 0, medium: 0, hard: 0 };
  for (const question of list) {
    counts[question.difficulty] += 1;
  }
  assert.deepEqual(counts, EXPECTED[category], '难度分布');
}

describe('题库（分类别）', () => {
  for (const category of Object.keys(GROUPS) as Category[]) {
    test(`${category} 题数、难度分布、长度上限`, () => checkGroup(category));
  }
});

describe('题库（整体）', () => {
  const all = Object.values(GROUPS).flat();

  test('共 90 题且整体格式合法', () => {
    assert.equal(all.length, 90);
    assert.deepEqual(validateBank(all), []);
  });

  test('200 次抽题都成功', () => {
    for (let i = 0; i < 200; i += 1) {
      assert.equal(drawPaper(all).length, 10);
    }
  });
});
