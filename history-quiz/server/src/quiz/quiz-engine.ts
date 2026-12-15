/**
 * 历史常识小考的纯业务逻辑：题库校验、抽题、判分、称号、排名。
 *
 * 本文件会被 Node 原生 TypeScript 直接运行（server/test/*.test.ts），
 * 只能使用可被类型擦除的语法：不要用 enum、namespace、构造函数参数属性，
 * 也不要写运行时的相对路径 import（`import type` 可以）。
 */

export type Category = 'dynasty' | 'figure' | 'invention' | 'idiom' | 'trivia';
export type Difficulty = 'easy' | 'medium' | 'hard';

export interface Question {
  id: string;
  category: Category;
  difficulty: Difficulty;
  stem: string;
  options: string[];
  answerIndex: number;
  explanation: string;
  funFact: string;
}

/** 下发给卡片和落地页的题目：去掉难度，类别换成展示名。 */
export interface PublicQuestion {
  id: string;
  categoryLabel: string;
  stem: string;
  options: string[];
  answerIndex: number;
  explanation: string;
  funFact: string;
}

export interface TitleTier {
  min: number;
  max: number;
  title: string;
}

export type RankInfo = { type: 'ordinal'; value: number } | { type: 'percentile'; value: number };

export interface ScoredPaper {
  score: number;
  correct: boolean[];
  questions: Question[];
  /** 校验过的作答，与 questions 一一对应。 */
  answers: number[];
}

export const PAPER_SIZE = 10;
export const OPTION_COUNT = 4;
export const MAX_SCORE = PAPER_SIZE;
export const RANK_MIN_SAMPLE = 30;

export const CATEGORIES: readonly Category[] = ['dynasty', 'figure', 'invention', 'idiom', 'trivia'];
export const DIFFICULTIES: readonly Difficulty[] = ['easy', 'medium', 'hard'];

export const CATEGORY_LABELS: Readonly<Record<Category, string>> = {
  dynasty: '朝代年代',
  figure: '历史人物',
  invention: '发明科技',
  idiom: '成语典故',
  trivia: '古代冷知识',
};

export const DRAW_RULE: {
  readonly perDifficulty: Readonly<Record<Difficulty, number>>;
  readonly minTrivia: number;
  readonly maxPerCategory: number;
} = {
  perDifficulty: { easy: 4, medium: 4, hard: 2 },
  minTrivia: 2,
  maxPerCategory: 4,
};

/** 卡面 300 槽高下排得下的长度上限（按字符计）。 */
export const LENGTH_LIMITS = { stem: 36, option: 8, explanation: 40, funFact: 48 } as const;

export const TITLE_TIERS: readonly TitleTier[] = [
  { min: 0, max: 3, title: '白丁' },
  { min: 4, max: 5, title: '秀才' },
  { min: 6, max: 7, title: '举人' },
  { min: 8, max: 9, title: '进士' },
  { min: 10, max: 10, title: '状元' },
];

export class QuizInputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'QuizInputError';
  }
}

export function charLength(text: string): number {
  return Array.from(text).length;
}

export function titleForScore(score: number): string {
  if (!Number.isInteger(score)) {
    throw new QuizInputError(`得分必须是整数：${score}`);
  }
  const tier = TITLE_TIERS.find((item) => score >= item.min && score <= item.max);
  if (!tier) {
    throw new QuizInputError(`得分超出范围：${score}`);
  }
  return tier.title;
}

export function validateBank(bank: readonly Question[]): string[] {
  const errors: string[] = [];
  const seenIds = new Set<string>();
  for (const question of bank) {
    const where = `题目 ${question.id || '(无 id)'}`;
    if (!question.id) {
      errors.push(`${where}：id 为空`);
    } else if (seenIds.has(question.id)) {
      errors.push(`${where}：id 重复`);
    }
    seenIds.add(question.id);
    if (!CATEGORIES.includes(question.category)) {
      errors.push(`${where}：类别不合法`);
    }
    if (!DIFFICULTIES.includes(question.difficulty)) {
      errors.push(`${where}：难度不合法`);
    }
    if (!question.stem.trim()) {
      errors.push(`${where}：题干为空`);
    }
    if (!question.explanation.trim()) {
      errors.push(`${where}：解析为空`);
    }
    if (typeof question.funFact !== 'string') {
      errors.push(`${where}：冷知识必须是字符串`);
    }
    if (question.options.length !== OPTION_COUNT) {
      errors.push(`${where}：选项必须恰好 ${OPTION_COUNT} 个`);
    } else {
      if (question.options.some((option) => !option.trim())) {
        errors.push(`${where}：选项为空`);
      }
      if (new Set(question.options.map((option) => option.trim())).size !== OPTION_COUNT) {
        errors.push(`${where}：选项重复`);
      }
    }
    if (!Number.isInteger(question.answerIndex) || question.answerIndex < 0 || question.answerIndex >= OPTION_COUNT) {
      errors.push(`${where}：answerIndex 必须在 0–${OPTION_COUNT - 1}`);
    }
  }
  return errors;
}

export function indexBank(bank: readonly Question[]): Map<string, Question> {
  return new Map(bank.map((question) => [question.id, question]));
}

export function toPublicQuestion(question: Question): PublicQuestion {
  return {
    id: question.id,
    categoryLabel: CATEGORY_LABELS[question.category],
    stem: question.stem,
    options: question.options.slice(),
    answerIndex: question.answerIndex,
    explanation: question.explanation,
    funFact: question.funFact,
  };
}

const MAX_DRAW_ATTEMPTS = 20;

function shuffle<T>(items: readonly T[], random: () => number): T[] {
  const copy = items.slice();
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    const temp = copy[i];
    copy[i] = copy[j];
    copy[j] = temp;
  }
  return copy;
}

function tryDraw(bank: readonly Question[], random: () => number): Question[] | null {
  const pool = shuffle(bank, random);
  const quota: Record<Difficulty, number> = { ...DRAW_RULE.perDifficulty };
  const perCategory: Partial<Record<Category, number>> = {};
  const picked: Question[] = [];
  const pickedIds = new Set<string>();

  const take = (question: Question): boolean => {
    const categoryCount = perCategory[question.category] ?? 0;
    if (pickedIds.has(question.id) || quota[question.difficulty] <= 0 || categoryCount >= DRAW_RULE.maxPerCategory) {
      return false;
    }
    picked.push(question);
    pickedIds.add(question.id);
    quota[question.difficulty] -= 1;
    perCategory[question.category] = categoryCount + 1;
    return true;
  };

  let trivia = 0;
  for (const question of pool) {
    if (trivia >= DRAW_RULE.minTrivia) {
      break;
    }
    if (question.category === 'trivia' && take(question)) {
      trivia += 1;
    }
  }
  if (trivia < DRAW_RULE.minTrivia) {
    return null;
  }
  for (const question of pool) {
    if (picked.length >= PAPER_SIZE) {
      break;
    }
    take(question);
  }
  return picked.length === PAPER_SIZE ? picked : null;
}

/** 按 DRAW_RULE 抽一局 10 题，返回顺序随机。题库无法满足规则时抛错。 */
export function drawPaper(bank: readonly Question[], random: () => number = Math.random): Question[] {
  for (let attempt = 0; attempt < MAX_DRAW_ATTEMPTS; attempt += 1) {
    const paper = tryDraw(bank, random);
    if (paper) {
      return shuffle(paper, random);
    }
  }
  throw new Error('题库不足以按规则抽出一张试卷');
}

/** 只调整卡面首题顺序，沿用同一张随机试卷和全部配额。 */
export function drawCardPaper(bank: readonly Question[], random: () => number = Math.random): Question[] {
  const paper = drawPaper(bank, random);
  const short = paper.findIndex((q) => q.difficulty === 'easy' && charLength(q.stem) <= 20);
  const first = short >= 0 ? short : paper.findIndex((q) => q.difficulty === 'easy');
  if (first > 0) {
    [paper[0], paper[first]] = [paper[first], paper[0]];
  }
  return paper;
}

/** 服务端重新判分。题号必须是题库中存在且不重复的 10 个，作答必须是 0–3 的整数。 */
export function scorePaper(
  bankById: ReadonlyMap<string, Question>,
  questionIds: unknown,
  answers: unknown,
): ScoredPaper {
  if (!Array.isArray(questionIds) || questionIds.length !== PAPER_SIZE) {
    throw new QuizInputError('题号数量不正确');
  }
  if (!Array.isArray(answers) || answers.length !== PAPER_SIZE) {
    throw new QuizInputError('作答数量不正确');
  }
  const seen = new Set<string>();
  const questions: Question[] = [];
  for (const id of questionIds) {
    if (typeof id !== 'string' || seen.has(id)) {
      throw new QuizInputError('题号重复或格式错误');
    }
    const question = bankById.get(id);
    if (!question) {
      throw new QuizInputError(`题号不存在：${id.slice(0, 40)}`);
    }
    seen.add(id);
    questions.push(question);
  }
  const correct: boolean[] = [];
  const checkedAnswers: number[] = [];
  for (let i = 0; i < PAPER_SIZE; i += 1) {
    const raw: unknown = answers[i];
    if (typeof raw !== 'number' || !Number.isInteger(raw) || raw < 0 || raw >= OPTION_COUNT) {
      throw new QuizInputError('作答选项不合法');
    }
    checkedAnswers.push(raw);
    correct.push(raw === questions[i].answerIndex);
  }
  return { score: correct.filter(Boolean).length, correct, questions, answers: checkedAnswers };
}

/**
 * countsBefore：交卷前各得分（0–10）的已交卷答卷数，长度 11，不含本局。
 * 含本局总数 N < 30 时返回序号 N；否则返回 ⌊严格更低的答卷数 ÷ (N − 1) × 100⌋。
 */
export function computeRank(countsBefore: readonly number[], score: number): RankInfo {
  if (countsBefore.length !== MAX_SCORE + 1) {
    throw new Error(`得分分布长度应为 ${MAX_SCORE + 1}`);
  }
  if (!Number.isInteger(score) || score < 0 || score > MAX_SCORE) {
    throw new RangeError(`得分超出范围：${score}`);
  }
  if (!countsBefore.every((count) => Number.isSafeInteger(count) && count >= 0)) {
    throw new RangeError('得分分布必须是非负整数');
  }
  const others = countsBefore.reduce((sum, count) => sum + count, 0);
  const total = others + 1;
  if (total < RANK_MIN_SAMPLE) {
    return { type: 'ordinal', value: total };
  }
  const below = countsBefore.slice(0, score).reduce((sum, count) => sum + count, 0);
  return { type: 'percentile', value: Math.floor((below / others) * 100) };
}

export function rankText(rank: RankInfo): string {
  return rank.type === 'ordinal' ? `你是第 ${rank.value} 位考生` : `超过了 ${rank.value}% 的考生`;
}
