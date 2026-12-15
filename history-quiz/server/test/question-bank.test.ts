import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { LENGTH_LIMITS, PAPER_SIZE, charLength, drawCardPaper, drawPaper, validateBank } from '../src/quiz/quiz-engine.ts';
import type { Category, Difficulty, Question } from '../src/quiz/quiz-engine.ts';
import { DYNASTY_QUESTIONS } from '../src/quiz/bank/dynasty.ts';
import { FIGURE_QUESTIONS } from '../src/quiz/bank/figure.ts';
import { IDIOM_QUESTIONS } from '../src/quiz/bank/idiom.ts';
import { INVENTION_QUESTIONS } from '../src/quiz/bank/invention.ts';
import { TRIVIA_QUESTIONS } from '../src/quiz/bank/trivia.ts';
import { seededRandom } from './seeded-random.ts';

const GROUPS: Record<Category, readonly Question[]> = {
  dynasty: DYNASTY_QUESTIONS,
  figure: FIGURE_QUESTIONS,
  invention: INVENTION_QUESTIONS,
  idiom: IDIOM_QUESTIONS,
  trivia: TRIVIA_QUESTIONS,
};

const EXPECTED: Record<Category, Record<Difficulty, number>> = {
  dynasty: { easy: 18, medium: 18, hard: 10 },
  figure: { easy: 14, medium: 14, hard: 8 },
  invention: { easy: 12, medium: 12, hard: 6 },
  idiom: { easy: 12, medium: 12, hard: 6 },
  trivia: { easy: 16, medium: 16, hard: 6 },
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

  test('共 180 题且整体格式合法', () => {
    assert.equal(all.length, 180);
    assert.deepEqual(validateBank(all), []);
  });

  test('各类别之间也没有重复题干', () => {
    const stems = all.map((q) => q.stem.replace(/[\s\p{P}]/gu, ''));
    assert.equal(new Set(stems).size, all.length);
  });

  test('卡面优先用本卷的短简单题开场，保留原题、答案和难度分布', () => {
    const firstIds = new Set<string>();
    for (let seed = 1; seed <= 200; seed += 1) {
      const original = drawPaper(all, seededRandom(seed));
      const card = drawCardPaper(all, seededRandom(seed));
      assert.deepEqual(new Set(card), new Set(original));
      assert.equal(card.length, PAPER_SIZE);
      assert.equal(card[0].difficulty, 'easy');
      if (original.some((q) => q.difficulty === 'easy' && charLength(q.stem) <= 20)) {
        assert.ok(charLength(card[0].stem) <= 20);
      }
      firstIds.add(card[0].id);
    }
    assert.ok(firstIds.size > 1, '首题应随试卷变化');
  });

  test('固定种子抽取 500 份试卷，单卷无重复且覆盖整个题库', () => {
    const random = seededRandom(42);
    const unseen = new Set(all.map((q) => q.id));
    for (let i = 0; i < 500; i += 1) {
      const ids = drawPaper(all, random).map((q) => q.id);
      assert.equal(ids.length, PAPER_SIZE);
      assert.equal(new Set(ids).size, PAPER_SIZE);
      for (const id of ids) unseen.delete(id);
    }
    assert.deepEqual([...unseen], [], '未抽到的题目');
  });
});
