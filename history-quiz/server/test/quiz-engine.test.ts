import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CATEGORIES,
  DIFFICULTIES,
  DRAW_RULE,
  PAPER_SIZE,
  QuizInputError,
  computeRank,
  drawPaper,
  indexBank,
  rankText,
  scorePaper,
  titleForScore,
  toPublicQuestion,
  validateBank,
} from '../src/quiz/quiz-engine.ts';
import type { Category, Difficulty, Question } from '../src/quiz/quiz-engine.ts';

function makeQuestion(id: string, category: Category, difficulty: Difficulty, answerIndex = 0): Question {
  return {
    id,
    category,
    difficulty,
    stem: `题干${id}`,
    options: [`${id}甲`, `${id}乙`, `${id}丙`, `${id}丁`],
    answerIndex,
    explanation: `解析${id}`,
    funFact: category === 'trivia' ? `冷知识${id}` : '',
  };
}

/** 每个类别 × 每个难度各 4 题，共 60 题。 */
function makeBank(): Question[] {
  const bank: Question[] = [];
  for (const category of CATEGORIES) {
    for (const difficulty of DIFFICULTIES) {
      for (let n = 1; n <= 4; n += 1) {
        bank.push(makeQuestion(`${category}-${difficulty}-${n}`, category, difficulty, n % 4));
      }
    }
  }
  return bank;
}

/** 可复现的伪随机数（mulberry32）。 */
function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe('titleForScore', () => {
  test('按分段返回科举称号', () => {
    const expected: Array<[number, string]> = [
      [0, '白丁'], [3, '白丁'], [4, '秀才'], [5, '秀才'], [6, '举人'],
      [7, '举人'], [8, '进士'], [9, '进士'], [10, '状元'],
    ];
    for (const [score, title] of expected) {
      assert.equal(titleForScore(score), title, `得分 ${score}`);
    }
  });

  test('超出范围或非整数时抛 QuizInputError', () => {
    for (const score of [-1, 11, 3.5]) {
      assert.throws(() => titleForScore(score), QuizInputError);
    }
  });
});

describe('validateBank', () => {
  test('合法题库没有错误', () => {
    assert.deepEqual(validateBank(makeBank()), []);
  });

  test('发现 id 重复', () => {
    const bank = [makeQuestion('a', 'dynasty', 'easy'), makeQuestion('a', 'figure', 'easy')];
    assert.ok(validateBank(bank).some((error) => error.includes('id 重复')));
  });

  test('发现选项数量不对和选项重复', () => {
    const three = { ...makeQuestion('b', 'dynasty', 'easy'), options: ['甲', '乙', '丙'] };
    const duplicated = { ...makeQuestion('c', 'dynasty', 'easy'), options: ['甲', '甲', '丙', '丁'] };
    const errors = validateBank([three, duplicated]);
    assert.ok(errors.some((error) => error.includes('题目 b') && error.includes('恰好 4 个')));
    assert.ok(errors.some((error) => error.includes('题目 c') && error.includes('选项重复')));
  });

  test('发现答案下标越界、类别难度非法、题干解析为空', () => {
    const badAnswer = makeQuestion('d', 'dynasty', 'easy', 4);
    const badCategory = { ...makeQuestion('e', 'dynasty', 'easy'), category: 'music' as Category };
    const badDifficulty = { ...makeQuestion('f', 'dynasty', 'easy'), difficulty: 'expert' as Difficulty };
    const emptyStem = { ...makeQuestion('g', 'dynasty', 'easy'), stem: '  ' };
    const emptyExplanation = { ...makeQuestion('h', 'dynasty', 'easy'), explanation: '' };
    const errors = validateBank([badAnswer, badCategory, badDifficulty, emptyStem, emptyExplanation]);
    assert.ok(errors.some((error) => error.includes('题目 d') && error.includes('answerIndex')));
    assert.ok(errors.some((error) => error.includes('题目 e') && error.includes('类别')));
    assert.ok(errors.some((error) => error.includes('题目 f') && error.includes('难度')));
    assert.ok(errors.some((error) => error.includes('题目 g') && error.includes('题干')));
    assert.ok(errors.some((error) => error.includes('题目 h') && error.includes('解析')));
  });
});

function assertPaperFollowsRule(paper: Question[]): void {
  assert.equal(paper.length, PAPER_SIZE);
  assert.equal(new Set(paper.map((q) => q.id)).size, PAPER_SIZE, '题目不重复');
  for (const difficulty of DIFFICULTIES) {
    const count = paper.filter((q) => q.difficulty === difficulty).length;
    assert.equal(count, DRAW_RULE.perDifficulty[difficulty], `难度 ${difficulty} 题数`);
  }
  const trivia = paper.filter((q) => q.category === 'trivia').length;
  assert.ok(trivia >= DRAW_RULE.minTrivia, `冷知识至少 ${DRAW_RULE.minTrivia} 道，实际 ${trivia}`);
  for (const category of CATEGORIES) {
    const count = paper.filter((q) => q.category === category).length;
    assert.ok(count <= DRAW_RULE.maxPerCategory, `类别 ${category} 不超过 ${DRAW_RULE.maxPerCategory} 道，实际 ${count}`);
  }
}

describe('drawPaper', () => {
  test('200 个随机种子下都满足抽题规则', () => {
    const bank = makeBank();
    for (let seed = 1; seed <= 200; seed += 1) {
      assertPaperFollowsRule(drawPaper(bank, seededRandom(seed)));
    }
  });

  test('不同种子抽出的题不完全相同', () => {
    const bank = makeBank();
    const first = drawPaper(bank, seededRandom(1)).map((q) => q.id).sort().join(',');
    const second = drawPaper(bank, seededRandom(2)).map((q) => q.id).sort().join(',');
    assert.notEqual(first, second);
  });

  test('没有冷知识题时抛错', () => {
    const bank = makeBank().filter((q) => q.category !== 'trivia');
    assert.throws(() => drawPaper(bank, seededRandom(1)), /题库不足/);
  });
});

describe('scorePaper', () => {
  const bank = makeBank();
  const byId = indexBank(bank);
  const paper = drawPaper(bank, seededRandom(7));
  const ids = paper.map((q) => q.id);

  test('全对得 10 分', () => {
    const answers = paper.map((q) => q.answerIndex);
    const result = scorePaper(byId, ids, answers);
    assert.equal(result.score, 10);
    assert.deepEqual(result.correct, Array(10).fill(true));
    assert.deepEqual(result.questions.map((q) => q.id), ids);
    assert.deepEqual(result.answers, answers);
  });

  test('按作答逐题判分', () => {
    const answers = paper.map((q, i) => (i < 3 ? q.answerIndex : (q.answerIndex + 1) % 4));
    const result = scorePaper(byId, ids, answers);
    assert.equal(result.score, 3);
    assert.deepEqual(result.correct, [true, true, true, false, false, false, false, false, false, false]);
  });

  test('非法输入抛 QuizInputError', () => {
    const answers = paper.map(() => 0);
    const sparse = new Array(10);
    sparse[0] = 0;
    const cases: Array<[unknown, unknown]> = [
      [ids.slice(0, 9), answers],
      [ids, answers.slice(0, 9)],
      [[...ids.slice(0, 9), 'not-exist'], answers],
      [[...ids.slice(0, 9), ids[0]], answers],
      [ids, [...answers.slice(0, 9), 4]],
      [ids, [...answers.slice(0, 9), '1']],
      ['abc', answers],
      [ids, [...answers.slice(0, 9), Number.NaN]],
      [ids, [...answers.slice(0, 9), null]],
      [ids, [...answers.slice(0, 9), 1.5]],
      [ids, 'abc'],
      [[...ids.slice(0, 9), 5], answers],
      [ids, sparse],
    ];
    for (const [questionIds, answerList] of cases) {
      assert.throws(() => scorePaper(byId, questionIds, answerList), QuizInputError);
    }
  });
});

describe('toPublicQuestion', () => {
  test('去掉难度，类别换成展示名', () => {
    const question = makeQuestion('trivia-x', 'trivia', 'hard', 2);
    assert.deepEqual(toPublicQuestion(question), {
      id: 'trivia-x',
      categoryLabel: '古代冷知识',
      stem: question.stem,
      options: question.options,
      answerIndex: 2,
      explanation: question.explanation,
      funFact: question.funFact,
    });
  });
});

describe('computeRank', () => {
  const zeros = () => Array(11).fill(0) as number[];

  test('第一份答卷是第 1 位考生', () => {
    assert.deepEqual(computeRank(zeros(), 7), { type: 'ordinal', value: 1 });
  });

  test('含本局不足 30 份时给出序号', () => {
    const counts = zeros();
    counts[5] = 28;
    assert.deepEqual(computeRank(counts, 9), { type: 'ordinal', value: 29 });
  });

  test('含本局满 30 份时给出百分比（严格低于本局 ÷ 其余份数，向下取整）', () => {
    const counts = zeros();
    counts[5] = 10;
    counts[8] = 10;
    counts[10] = 9;
    assert.deepEqual(computeRank(counts, 8), { type: 'percentile', value: 34 });
    assert.deepEqual(computeRank(counts, 0), { type: 'percentile', value: 0 });
    assert.deepEqual(computeRank(counts, 10), { type: 'percentile', value: 68 });
  });

  test('分布长度不是 11 时抛错', () => {
    assert.throws(() => computeRank([1, 2, 3], 1), Error);
  });

  test('得分不合法时抛 RangeError（样本不足与满 30 两种分布）', () => {
    const small = zeros();
    const large = zeros();
    large[5] = 40;
    for (const counts of [small, large]) {
      for (const score of [-1, 11, 3.5, Number.NaN]) {
        assert.throws(() => computeRank(counts, score), RangeError, `得分 ${score}`);
      }
    }
  });

  test('分布含字符串或负数时抛 RangeError', () => {
    const withString = zeros() as unknown[];
    withString[3] = '10';
    const withNegative = zeros();
    withNegative[3] = -1;
    const large = zeros();
    large[5] = 40;
    large[2] = -1;
    assert.throws(() => computeRank(withString as number[], 5), RangeError);
    assert.throws(() => computeRank(withNegative, 5), RangeError);
    assert.throws(() => computeRank(large, 5), RangeError);
  });
});

describe('rankText', () => {
  test('生成考生文案', () => {
    assert.equal(rankText({ type: 'ordinal', value: 12 }), '你是第 12 位考生');
    assert.equal(rankText({ type: 'percentile', value: 73 }), '超过了 73% 的考生');
  });
});
