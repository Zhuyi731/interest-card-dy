# 「历史常识小考」兴趣卡 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 做出并送审一张抖音兴趣卡「历史常识小考」：卡面答 10 道中国古代史与冷知识题，即时盖章或划墨迹反馈，交卷揭榜给称号和真实排名；落地页提供考场、成绩单与逐题解析。

**Architecture:** 工程由 `interest-card-cli` 管理，代码运行在平台沙箱：`opencard/`（卡面，Taro + Lynx 渲染）、`src/`（落地页，Taro + Tailwind）、`server/`（NestJS + MySQL，开放域）。题库是后端 TypeScript 数据文件；纯业务逻辑集中在 `server/src/quiz/quiz-engine.ts`，用 Node 原生 TypeScript 在本地做单元测试。卡面通过 `/api/dy_card/data` 拿到含题目的 CardData，交卷走只写库的 `POST /api/quiz/submit`，再带 sessionId 刷新 CardData 取排名。

**Tech Stack:** interest-card-cli 0.1.3、Taro 4.2 + React 18、Lynx（卡面）、TailwindCSS 4（落地页）、NestJS 11 + Fastify、mysql2、Node 24 `node:test`。

**设计文档：** `docs/superpowers/specs/2026-12-07-history-quiz-card-design.md`（以下简称「设计文档」）。

---

## 0. 执行约定（每个任务都适用）

- **APP_ROOT**：`E:\codes\dy-interest-card\history-quiz`。下文命令都在 APP_ROOT 执行，路径都相对 APP_ROOT。
- **会话开始先检查 CLI 版本**：`interest-card-cli upgrade --check --json`；`data.updateAvailable` 为 `true` 时先执行 `interest-card-cli upgrade --json`，再重新读取 `~/.agents/skills/douyin-interest-card-cli/SKILL.md`。
- **必读 skill**（按 `pull` 返回的路径直接读）：`douyin-interest-card-cli`（全局）、`.agents/skills/douyin-interest-card-generate`、`douyin-interest-card-design`、`douyin-interest-card-capability`、`douyin-interest-card-browser`、`douyin-interest-card-optimize`。本计划与 skill 冲突时，以 `douyin-interest-card-cli` 的本地执行规则为准，并把冲突告诉创作者。
- **检查点（代替 git commit）**：本目录不是 git 仓库，代码以沙箱版本为准。每个任务结束执行：
  ```bash
  interest-card-cli push --message "<16 字以内中文摘要>" --caller-agent=claude-code --caller-model=claude-opus-5-5 --json
  ```
  确认 `ok: true`。`data.committed` 为 `false` 且有 `data.commitError` 时如实记录，下次 push 自动重试，不要重复 push。
- **单元测试命令**（本地执行，不进沙箱）：
  ```bash
  node --test --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "server/test/*.test.ts"
  ```
  单个文件把引号内路径换成具体文件。`server/test/` 不在 `tsconfig.build.json` 的构建范围内，也不会进入服务端产物。
- **Node 原生 TS 的语法限制**：`server/src/quiz/quiz-engine.ts` 和 `server/src/quiz/bank/*.ts` 会被测试直接运行，只能用可擦除的 TS 语法：不用 `enum`、`namespace`、构造函数参数属性；不写运行时的相对路径 import（`import type` 可以）。
- **禁止事项**：不运行 `pnpm install/dev/verify`、`init.sh` 或任意沙箱 shell；不改 `scripts/` 和 `server/scripts/` 下的模板脚本；不编辑 `.dycard/`；不创建 `.env*`；不请求外站接口；不用 WebView / iframe；卡面不用 SVG、长按、纵向滚动。
- **对创作者的用语**：只说「兴趣卡」「兴趣卡落地页」，不说 opencard、Taro、NestJS、小程序。
- **送审**：`publish submit` 必须先得到创作者对「版本 + 名称简介」的明确同意。

## 1. 文件结构

| 文件 | 职责 | 动作 |
|---|---|---|
| `server/src/quiz/quiz-engine.ts` | 类型、常量、题库校验、抽题、判分、称号、排名（纯函数） | 新建 |
| `server/src/quiz/bank/{dynasty,figure,invention,idiom,trivia}.ts` | 各类别题目数据 | 新建 |
| `server/src/quiz/question-bank.ts` | 汇总题库 `QUESTION_BANK` | 新建 |
| `server/src/quiz/quiz.types.ts` | 接口出入参类型 | 新建 |
| `server/src/quiz/quiz-session.repository.ts` | MySQL 读写（交卷事务、按 paperId 查询） | 新建 |
| `server/src/quiz/quiz.service.ts` | 编排：出卷、交卷、卡片结果、成绩单 | 新建 |
| `server/src/quiz/quiz.controller.ts` | `/api/quiz/*` 路由 | 新建 |
| `server/src/quiz/quiz.module.ts` | Nest 模块 | 新建 |
| `server/src/app.module.ts` | 注册 `QuizModule` | 修改 |
| `server/src/card-data/card-data.{types,service,controller,module}.ts` | CardData 读接口 | 修改 |
| `server/sql/002_create_quiz_tables.sql` | 建表与分布表初始数据 | 新建 |
| `server/test/quiz-engine.test.ts` | 纯逻辑单元测试 | 新建 |
| `server/test/question-bank.test.ts` | 题库题数、长度、可抽题测试 | 新建 |
| `server/test/print-bank.ts` | 把某类题库打印成 Markdown 表，供创作者审核 | 新建 |
| `opencard/card-data/types.ts` | CardData 类型（与服务端同步） | 修改 |
| `opencard/src/services/card-data.ts` | `fetchCardData` 支持 sessionId | 修改 |
| `opencard/src/services/quiz.ts` | 卡面交卷 | 新建 |
| `opencard/src/components/{cover-panel,question-panel,result-panel}.tsx` | 卡面三态 | 新建 |
| `opencard/src/pages/index/index.tsx` | 卡面状态机 | 重写 |
| `opencard/src/pages/index/index.css` | 卡面业务样式（追加在壳层之后） | 修改 |
| `opencard/src/app.css` | 主题 token（追加） | 修改 |
| `DESIGN.md` | 视觉方向与分区 | 新建 |
| `src/app.config.ts` | 落地页页面注册 | 修改 |
| `src/app.css` | 落地页动画 keyframes（追加） | 修改 |
| `src/services/quiz.ts` | 落地页接口封装 | 新建 |
| `src/components/{question-card,state-message}.tsx` | 落地页组件 | 新建 |
| `src/pages/index/index.tsx` | 落地页首页 | 重写 |
| `src/pages/exam/index.{tsx,config.ts}` | 考场页 | 新建 |
| `src/pages/report/index.{tsx,config.ts}` | 成绩单页 | 新建 |
| `feed/feed-card.json`、`feed/custom-card-schema.json` | 卡片外壳配置 | 修改 |

---

## M1 后端纯逻辑（TDD）

### Task 1：类型、常量与称号分段

**Files:**
- Create: `server/src/quiz/quiz-engine.ts`
- Test: `server/test/quiz-engine.test.ts`

- [ ] **Step 1：写失败的测试**

创建 `server/test/quiz-engine.test.ts`：

```ts
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { QuizInputError, titleForScore } from '../src/quiz/quiz-engine.ts';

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
```

- [ ] **Step 2：运行测试，确认失败**

Run: `node --test --disable-warning=MODULE_TYPELESS_PACKAGE_JSON server/test/quiz-engine.test.ts`
Expected: FAIL，报 `Cannot find module` 或 `ERR_MODULE_NOT_FOUND`（`quiz-engine.ts` 不存在）。

- [ ] **Step 3：写最小实现**

创建 `server/src/quiz/quiz-engine.ts`：

```ts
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
```

- [ ] **Step 4：运行测试，确认通过**

Run: `node --test --disable-warning=MODULE_TYPELESS_PACKAGE_JSON server/test/quiz-engine.test.ts`
Expected: `ℹ pass 2`、`ℹ fail 0`。

- [ ] **Step 5：检查点**

```bash
interest-card-cli push --message "新增称号分段逻辑" --caller-agent=claude-code --caller-model=claude-opus-5-5 --json
```

### Task 2：题库校验 `validateBank`

**Files:**
- Modify: `server/src/quiz/quiz-engine.ts`（文件末尾追加）
- Test: `server/test/quiz-engine.test.ts`（文件末尾追加）

- [ ] **Step 1：写失败的测试**

把 `server/test/quiz-engine.test.ts` 顶部的 import 换成：

```ts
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
```

在 import 之后、`describe('titleForScore'` 之前加入测试工具函数：

```ts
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
        bank.push(makeQuestion(`${category}-${difficulty}-${n}`, category, difficulty));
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
```

在文件末尾追加：

```ts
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
```

- [ ] **Step 2：运行测试，确认失败**

Run: `node --test --disable-warning=MODULE_TYPELESS_PACKAGE_JSON server/test/quiz-engine.test.ts`
Expected: FAIL，报 `does not provide an export named 'computeRank'`（后续任务的导出尚不存在）。

- [ ] **Step 3：写实现**

在 `server/src/quiz/quiz-engine.ts` 末尾追加 `validateBank`，以及后续任务函数的占位导出。占位导出会在 Task 3–5 中被完整实现替换，先让 import 能解析：

```ts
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
  throw new Error('在 Task 4 实现');
}

export function toPublicQuestion(question: Question): PublicQuestion {
  throw new Error('在 Task 4 实现');
}

export function drawPaper(bank: readonly Question[], random: () => number = Math.random): Question[] {
  throw new Error('在 Task 3 实现');
}

export function scorePaper(
  bankById: ReadonlyMap<string, Question>,
  questionIds: unknown,
  answers: unknown,
): ScoredPaper {
  throw new Error('在 Task 4 实现');
}

export function computeRank(countsBefore: readonly number[], score: number): RankInfo {
  throw new Error('在 Task 5 实现');
}

export function rankText(rank: RankInfo): string {
  throw new Error('在 Task 5 实现');
}
```

- [ ] **Step 4：运行测试，确认通过**

Run: `node --test --disable-warning=MODULE_TYPELESS_PACKAGE_JSON server/test/quiz-engine.test.ts`
Expected: `ℹ pass 6`、`ℹ fail 0`。

- [ ] **Step 5：检查点**

```bash
interest-card-cli push --message "新增题库校验逻辑" --caller-agent=claude-code --caller-model=claude-opus-5-5 --json
```

### Task 3：抽题 `drawPaper`

**Files:**
- Modify: `server/src/quiz/quiz-engine.ts`
- Test: `server/test/quiz-engine.test.ts`

- [ ] **Step 1：写失败的测试**

在 `server/test/quiz-engine.test.ts` 末尾追加：

```ts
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
```

- [ ] **Step 2：运行测试，确认失败**

Run: `node --test --disable-warning=MODULE_TYPELESS_PACKAGE_JSON server/test/quiz-engine.test.ts`
Expected: FAIL，`drawPaper` 的 3 个测试报 `在 Task 3 实现`。

- [ ] **Step 3：写实现**

把 `quiz-engine.ts` 里的 `drawPaper` 占位替换为：

```ts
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
```

- [ ] **Step 4：运行测试，确认通过**

Run: `node --test --disable-warning=MODULE_TYPELESS_PACKAGE_JSON server/test/quiz-engine.test.ts`
Expected: `ℹ pass 9`、`ℹ fail 0`。

- [ ] **Step 5：检查点**

```bash
interest-card-cli push --message "新增抽题逻辑" --caller-agent=claude-code --caller-model=claude-opus-5-5 --json
```

### Task 4：判分 `scorePaper`、`indexBank`、`toPublicQuestion`

**Files:**
- Modify: `server/src/quiz/quiz-engine.ts`
- Test: `server/test/quiz-engine.test.ts`

- [ ] **Step 1：写失败的测试**

在测试文件末尾追加：

```ts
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
  });

  test('按作答逐题判分', () => {
    const answers = paper.map((q, i) => (i < 3 ? q.answerIndex : (q.answerIndex + 1) % 4));
    const result = scorePaper(byId, ids, answers);
    assert.equal(result.score, 3);
    assert.deepEqual(result.correct.slice(0, 4), [true, true, true, false]);
  });

  test('非法输入抛 QuizInputError', () => {
    const answers = paper.map(() => 0);
    const cases: Array<[unknown, unknown]> = [
      [ids.slice(0, 9), answers],
      [ids, answers.slice(0, 9)],
      [[...ids.slice(0, 9), 'not-exist'], answers],
      [[...ids.slice(0, 9), ids[0]], answers],
      [ids, [...answers.slice(0, 9), 4]],
      [ids, [...answers.slice(0, 9), '1']],
      ['abc', answers],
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
```

- [ ] **Step 2：运行测试，确认失败**

Run: `node --test --disable-warning=MODULE_TYPELESS_PACKAGE_JSON server/test/quiz-engine.test.ts`
Expected: FAIL，报 `在 Task 4 实现`。

- [ ] **Step 3：写实现**

把 `indexBank`、`toPublicQuestion`、`scorePaper` 三个占位替换为：

```ts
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
      throw new QuizInputError(`题号不存在：${id}`);
    }
    seen.add(id);
    questions.push(question);
  }
  const correct: boolean[] = [];
  answers.forEach((raw: unknown, index: number) => {
    if (typeof raw !== 'number' || !Number.isInteger(raw) || raw < 0 || raw >= OPTION_COUNT) {
      throw new QuizInputError('作答选项不合法');
    }
    correct.push(raw === questions[index].answerIndex);
  });
  return { score: correct.filter(Boolean).length, correct, questions };
}
```

- [ ] **Step 4：运行测试，确认通过**

Run: `node --test --disable-warning=MODULE_TYPELESS_PACKAGE_JSON server/test/quiz-engine.test.ts`
Expected: `ℹ pass 13`、`ℹ fail 0`。

- [ ] **Step 5：检查点**

```bash
interest-card-cli push --message "新增判分逻辑" --caller-agent=claude-code --caller-model=claude-opus-5-5 --json
```

### Task 5：排名 `computeRank` 与 `rankText`

**Files:**
- Modify: `server/src/quiz/quiz-engine.ts`
- Test: `server/test/quiz-engine.test.ts`

- [ ] **Step 1：写失败的测试**

在测试文件末尾追加：

```ts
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
    assert.throws(() => computeRank([1, 2, 3], 1));
  });
});

describe('rankText', () => {
  test('生成考生文案', () => {
    assert.equal(rankText({ type: 'ordinal', value: 12 }), '你是第 12 位考生');
    assert.equal(rankText({ type: 'percentile', value: 73 }), '超过了 73% 的考生');
  });
});
```

（百分比核算：其余 29 份；得 8 分时严格更低的是 10 份 → ⌊10/29×100⌋ = 34；得 10 分时更低的是 20 份 → ⌊20/29×100⌋ = 68。）

- [ ] **Step 2：运行测试，确认失败**

Run: `node --test --disable-warning=MODULE_TYPELESS_PACKAGE_JSON server/test/quiz-engine.test.ts`
Expected: FAIL，报 `在 Task 5 实现`。

- [ ] **Step 3：写实现**

把 `computeRank`、`rankText` 占位替换为：

```ts
/**
 * countsBefore：交卷前各得分（0–10）的已交卷答卷数，长度 11，不含本局。
 * 含本局总数 N < 30 时返回序号 N；否则返回 ⌊严格更低的答卷数 ÷ (N − 1) × 100⌋。
 */
export function computeRank(countsBefore: readonly number[], score: number): RankInfo {
  if (countsBefore.length !== MAX_SCORE + 1) {
    throw new Error(`得分分布长度应为 ${MAX_SCORE + 1}`);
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
```

- [ ] **Step 4：运行测试，确认通过**

Run: `node --test --disable-warning=MODULE_TYPELESS_PACKAGE_JSON server/test/quiz-engine.test.ts`
Expected: `ℹ pass 18`、`ℹ fail 0`。再用 `grep -n "在 Task" server/src/quiz/quiz-engine.ts` 确认没有残留占位（无输出）。

- [ ] **Step 5：检查点**

```bash
interest-card-cli push --message "新增排名计算逻辑" --caller-agent=claude-code --caller-model=claude-opus-5-5 --json
```

---

## M2 题库（90 题，分 3 批审核）

### Task 6：题库文件骨架、题库测试与审核打印脚本

**Files:**
- Create: `server/src/quiz/bank/dynasty.ts`、`figure.ts`、`invention.ts`、`idiom.ts`、`trivia.ts`
- Create: `server/src/quiz/question-bank.ts`
- Create: `server/test/question-bank.test.ts`
- Create: `server/test/print-bank.ts`

- [ ] **Step 1：创建 5 个空的类别文件**

`server/src/quiz/bank/dynasty.ts`（其他 4 个文件同结构，常量名分别为 `FIGURE_QUESTIONS`、`INVENTION_QUESTIONS`、`IDIOM_QUESTIONS`、`TRIVIA_QUESTIONS`）：

```ts
import type { Question } from '../quiz-engine';

/** 朝代与年代：易 9、中 9、难 5，共 23 题。id 格式 dynasty-001，只增不删。 */
export const DYNASTY_QUESTIONS: readonly Question[] = [];
```

各文件的注释写明本类别的分布：`figure` 易 7 中 7 难 4 共 18；`invention` 易 6 中 6 难 3 共 15；`idiom` 易 6 中 6 难 3 共 15；`trivia` 易 8 中 8 难 3 共 19（冷知识必填）。

- [ ] **Step 2：创建汇总文件 `server/src/quiz/question-bank.ts`**

```ts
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
```

（这个文件只给 Nest 运行时用；测试直接 import 各类别文件。）

- [ ] **Step 3：写题库测试 `server/test/question-bank.test.ts`**

```ts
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
```

- [ ] **Step 4：写审核打印脚本 `server/test/print-bank.ts`**

```ts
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

const cell = (text: string) => text.replace(/\|/g, '\\|');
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
```

- [ ] **Step 5：运行测试，确认题库测试按预期失败**

Run: `node --test --disable-warning=MODULE_TYPELESS_PACKAGE_JSON server/test/question-bank.test.ts`
Expected: FAIL，5 个分类别测试都报「难度分布」不相等（当前都是 0），整体测试报 `90 !== 0`。

Run: `node --test --disable-warning=MODULE_TYPELESS_PACKAGE_JSON server/test/quiz-engine.test.ts`
Expected: 仍是 `ℹ pass 18`。

- [ ] **Step 6：检查点**

```bash
interest-card-cli push --message "新增题库骨架与测试" --caller-agent=claude-code --caller-model=claude-opus-5-5 --json
```

### Task 7：第 1 批题库——朝代 23 + 人物 18（创作者决定不设审核关卡，直接入库）

**Files:**
- Modify: `server/src/quiz/bank/dynasty.ts`、`server/src/quiz/bank/figure.ts`

**出题规则（每题都要满足）：**
1. 只出中国古代史（先秦至清）里史学界有共识的事实；不出近现代政治人物与时事；不出有争议的说法（例如具体人物籍贯之争、传说是否真实）。
2. 4 个选项是同类事物（都是人名、都是朝代、都是年份），互不重复、只有一个正确，干扰项要合理、不能一眼排除。
3. 长度：题干 ≤ 36 字，每个选项 ≤ 8 字，解析 ≤ 40 字，冷知识 ≤ 48 字（可以为空字符串）。
4. 正确答案在 A/B/C/D 中均匀分布（每批里每个位置约占四分之一）。
5. 难度：易 = 大多数成年人知道（如「秦始皇统一六国」）；中 = 读过一些历史的人知道；难 = 需要较细的历史知识，但仍是公认事实。
6. 文案不出现「考试」「提分」「中考」「高考」等学科辅导字眼。

**数据格式示例（照此结构写，id 连续编号）：**

```ts
{
  id: 'dynasty-001',
  category: 'dynasty',
  difficulty: 'easy',
  stem: '“贞观之治”出现在哪位皇帝在位期间？',
  options: ['汉武帝', '唐太宗', '宋太祖', '明成祖'],
  answerIndex: 1,
  explanation: '贞观是唐太宗李世民的年号。',
  funFact: '唐太宗常以魏征为镜，留下“以人为镜，可以明得失”。',
},
```

- [ ] **Step 1：在 `dynasty.ts` 写满 23 题（易 9、中 9、难 5），id `dynasty-001` 到 `dynasty-023`**
- [ ] **Step 2：在 `figure.ts` 写满 18 题（易 7、中 7、难 4），id `figure-001` 到 `figure-018`**
- [ ] **Step 3：运行本批测试，确认这两类通过**

Run: `node --test --disable-warning=MODULE_TYPELESS_PACKAGE_JSON server/test/question-bank.test.ts`
Expected: `dynasty 题数、难度分布、长度上限` 和 `figure …` 两项通过；其余 3 类和整体测试仍失败（正常）。

- [ ] **Step 4：逐题自查事实**

逐题对照权威通识来源（如《中国大百科全书》、通行的中国通史教材）核对答案与解析，列出把握不足的题并替换掉。把自查结论记在交给创作者的消息里。

- [ ] **Step 5：打印审核表，交给创作者审核**

Run: `node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON server/test/print-bank.ts dynasty figure`

把输出的两张 Markdown 表原样发给创作者，请他逐题看：事实是否准确、难度是否合适、有没有想删改的题。**等创作者答复后再进行下一步。**

- [ ] **Step 6：按审核意见修改，重跑 Step 3 的测试直到这两类通过**
- [ ] **Step 7：检查点**

```bash
interest-card-cli push --message "题库第1批朝代人物" --caller-agent=claude-code --caller-model=claude-opus-5-5 --json
```

### Task 8：第 2 批题库——发明 15 + 成语 15（创作者决定不设审核关卡，直接入库）

**Files:**
- Modify: `server/src/quiz/bank/invention.ts`、`server/src/quiz/bank/idiom.ts`

出题规则与 Task 7 相同。补充：
- 发明与科技：限中国古代发明、科技成就、典籍与工程（如造纸术、《天工开物》、都江堰）；归属有争议的发明不出。
- 成语典故：题干问成语的出处人物、朝代或本义；选项为人名、朝代或释义；成语本身要常用。

- [ ] **Step 1：在 `invention.ts` 写满 15 题（易 6、中 6、难 3），id `invention-001` 到 `invention-015`**
- [ ] **Step 2：在 `idiom.ts` 写满 15 题（易 6、中 6、难 3），id `idiom-001` 到 `idiom-015`**
- [ ] **Step 3：运行测试，确认 `invention`、`idiom` 两项通过**

Run: `node --test --disable-warning=MODULE_TYPELESS_PACKAGE_JSON server/test/question-bank.test.ts`

- [ ] **Step 4：逐题自查事实（同 Task 7 Step 4）**
- [ ] **Step 5：打印审核表交给创作者，等待答复**

Run: `node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON server/test/print-bank.ts invention idiom`

- [ ] **Step 6：按审核意见修改并重跑测试**
- [ ] **Step 7：检查点**

```bash
interest-card-cli push --message "题库第2批发明成语" --caller-agent=claude-code --caller-model=claude-opus-5-5 --json
```

### Task 9：第 3 批题库——冷知识 19（创作者决定不设审核关卡，直接入库）

**Files:**
- Modify: `server/src/quiz/bank/trivia.ts`

出题规则与 Task 7 相同。补充：
- 主题是古人日常：计时（一炷香、一刻、更）、称谓、饮食、节日习俗、服饰、出行、官员休假等。
- 每题 `funFact` 必填，要有「原来如此」的趣味，且是公认说法（如「一炷香约半小时」这类有明确出处的说法；只有民间传说、无据可查的不收）。

- [ ] **Step 1：在 `trivia.ts` 写满 19 题（易 8、中 8、难 3），id `trivia-001` 到 `trivia-019`**
- [ ] **Step 2：运行全部题库测试，确认全部通过**

Run: `node --test --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "server/test/*.test.ts"`
Expected: `ℹ fail 0`（`question-bank.test.ts` 的 7 项和 `quiz-engine.test.ts` 的 18 项全部通过）。

- [ ] **Step 3：逐题自查事实（同 Task 7 Step 4）**
- [ ] **Step 4：打印审核表交给创作者，等待答复**

Run: `node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON server/test/print-bank.ts trivia`

- [ ] **Step 5：按审核意见修改并重跑全部测试**
- [ ] **Step 6：检查点**

```bash
interest-card-cli push --message "题库第3批冷知识" --caller-agent=claude-code --caller-model=claude-opus-5-5 --json
```

---

## M3 数据库与后端接口

### Task 10：开通数据库并做只读预检（交平台 Agent）

平台规范要求：建表前先对 DEV 和 PROD 做只读预检，开库只能由平台完成。本地没有项目数据库查询工具，所以交给平台 Agent。

**Files:**
- Create: `.tmp/database-preflight.md`（记录证据，`.tmp/` 已被 `.gitignore` 忽略）

- [ ] **Step 1：发一条 reply（放后台运行或把超时调大，常要 5–15 分钟）**

```bash
interest-card-cli reply "只处理数据库，不要读或改任何文件，不要调用 done，不要启动或校验项目。1. 为当前项目开通 MySQL 数据库资源（已开通就跳过），库名 myapp。2. 用项目数据库只读 SQL 查询工具分别对 DEV 和 PROD 执行只读预检：SHOW TABLES FROM \`myapp\`；如果存在 quiz_session 或 quiz_score_stats，再对它们执行 SHOW CREATE TABLE。3. 最后只回复一段 JSON，不要别的说明：{\"provisioned\":true,\"dev\":{\"tables\":[],\"createTables\":{}},\"prod\":{\"tables\":[],\"createTables\":{}}}。某一项失败就写 \"error\" 和原因，不要编结果。" --json
```

本地命令超时不代表平台失败，不要重发原消息；等几分钟后发「不要重做任何事，也不要调用工具，只把上一条消息里每一项的结果按约定的 JSON 列出来，没做完的项写 "error"。」

- [ ] **Step 2：记录预检证据**

把返回 JSON 按设计要求写进 `.tmp/database-preflight.md`：DEV / PROD 分开记录查询的库表、调用时间、结果摘要（成功且存在 / 成功且不存在 / 未知），以及决策：

```markdown
# 数据库预检（历史常识小考）

- 预检方式：平台 Agent 代为执行（本地无项目数据库查询工具）
- 时间：<北京时间>

| 环境 | myapp 现有表 | quiz_session | quiz_score_stats | 结论 |
|---|---|---|---|---|
| DEV | <列表> | 不存在 / 存在（附 SHOW CREATE TABLE） | 同左 | <新建 / 已存在且结构一致 / 结构不同需迁移> |
| PROD | <列表> | … | … | … |

决策：新增 `server/sql/002_create_quiz_tables.sql`，全部使用 `CREATE TABLE IF NOT EXISTS` 与 `INSERT IGNORE`，可重复执行。
```

- [ ] **Step 3：判断是否可以继续**

- 两边都「成功且不存在」：继续 Task 11。
- 某边已存在同名表且结构与 Task 11 不同：停下，把差异告诉创作者，不要直接覆盖。
- 某项为「未知」或开库失败：停下，把原因告诉创作者；不执行依赖这些事实的写库。

### Task 11：建表 SQL

**Files:**
- Create: `server/sql/002_create_quiz_tables.sql`

- [ ] **Step 1：写 SQL**

```sql
-- 历史常识小考：答卷表与得分分布表（可重复执行）
CREATE TABLE IF NOT EXISTS `quiz_session` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键',
  `paper_id` varchar(36) NOT NULL COMMENT '试卷 ID（UUID），即对外的 sessionId',
  `question_ids` json NOT NULL COMMENT '本局 10 个题号，按展示顺序',
  `answers` json NOT NULL COMMENT '本局 10 个作答选项下标',
  `score` tinyint unsigned NOT NULL DEFAULT 0 COMMENT '得分 0-10',
  `title` varchar(8) NOT NULL DEFAULT '' COMMENT '科举称号',
  `rank_type` varchar(16) NOT NULL DEFAULT '' COMMENT '排名类型：ordinal 或 percentile',
  `rank_value` int unsigned NOT NULL DEFAULT 0 COMMENT '名次序号或百分比',
  `user_key` varchar(128) NOT NULL DEFAULT '' COMMENT '匿名用户标识，取不到为空串',
  `create_time` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间（交卷时间）',
  `update_time` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '最后更新时间',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_paper_id` (`paper_id`),
  KEY `idx_user_key_create_time` (`user_key`, `create_time`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='历史常识小考答卷';

CREATE TABLE IF NOT EXISTS `quiz_score_stats` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键',
  `score` tinyint unsigned NOT NULL COMMENT '得分 0-10',
  `cnt` int unsigned NOT NULL DEFAULT 0 COMMENT '该得分的已交卷答卷数',
  `create_time` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  `update_time` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '最后更新时间',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_score` (`score`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='历史常识小考得分分布（11 行静态表）';

INSERT IGNORE INTO `quiz_score_stats` (`score`, `cnt`) VALUES
  (0, 0), (1, 0), (2, 0), (3, 0), (4, 0), (5, 0), (6, 0), (7, 0), (8, 0), (9, 0), (10, 0);
```

- [ ] **Step 2：push 并校验（verify 的静态阶段会执行 init-mysql-db，在 DEV 建表）**

```bash
interest-card-cli push --message "新增答卷表与分布表" --caller-agent=claude-code --caller-model=claude-opus-5-5 --json
interest-card-cli verify --json
```

Expected: `ok: true`。失败时先 `interest-card-cli logs --errors --json` 看是 SQL 错误（修 SQL 后重跑）还是 `RESOURCE_INIT_*` / `DATABASE_INIT_*`（平台开通问题，告诉创作者，不当业务 bug 修）。

### Task 12：数据访问层 `QuizSessionRepository`

**Files:**
- Create: `server/src/quiz/quiz-session.repository.ts`

- [ ] **Step 1：写实现**

```ts
import { Injectable } from '@nestjs/common';
import type { ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { getConnection } from '../lib/db';
import { MAX_SCORE, type RankInfo } from './quiz-engine';

export interface NewSession {
  paperId: string;
  questionIds: string[];
  answers: number[];
  score: number;
  title: string;
  userKey: string;
}

export interface SessionRecord {
  paperId: string;
  questionIds: string[];
  answers: number[];
  score: number;
  title: string;
  rank: RankInfo;
  createdAt: Date;
}

interface SessionRow extends RowDataPacket {
  paper_id: string;
  question_ids: unknown;
  answers: unknown;
  score: number;
  title: string;
  rank_type: string;
  rank_value: number;
  create_time: Date;
}

interface StatsRow extends RowDataPacket {
  score: number;
  cnt: number;
}

const SESSION_COLUMNS = 'paper_id, question_ids, answers, score, title, rank_type, rank_value, create_time';

function parseJsonArray<T>(value: unknown): T[] {
  if (Array.isArray(value)) {
    return value as T[];
  }
  if (typeof value === 'string') {
    const parsed: unknown = JSON.parse(value);
    if (Array.isArray(parsed)) {
      return parsed as T[];
    }
  }
  throw new Error('答卷 JSON 字段格式错误');
}

function toRecord(row: SessionRow): SessionRecord {
  const rank: RankInfo =
    row.rank_type === 'percentile'
      ? { type: 'percentile', value: Number(row.rank_value) }
      : { type: 'ordinal', value: Number(row.rank_value) };
  return {
    paperId: row.paper_id,
    questionIds: parseJsonArray<string>(row.question_ids),
    answers: parseJsonArray<number>(row.answers),
    score: Number(row.score),
    title: row.title,
    rank,
    createdAt: row.create_time,
  };
}

function isDuplicateEntry(error: unknown): boolean {
  return typeof error === 'object' && error !== null && (error as { code?: string }).code === 'ER_DUP_ENTRY';
}

@Injectable()
export class QuizSessionRepository {
  /**
   * 交卷事务：读取分布（加锁）→ 计算排名 → 分布计数 +1 → 写入答卷。
   * 同一 paperId 已存在时直接返回，不重复计数。
   */
  async saveSubmission(input: NewSession, rankOf: (countsBefore: number[]) => RankInfo): Promise<void> {
    const pool = await getConnection();
    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();
      const [existing] = await conn.execute<RowDataPacket[]>('SELECT id FROM quiz_session WHERE paper_id = ?', [
        input.paperId,
      ]);
      if (existing.length > 0) {
        await conn.commit();
        return;
      }
      const [stats] = await conn.execute<StatsRow[]>('SELECT score, cnt FROM quiz_score_stats FOR UPDATE');
      const counts = Array.from({ length: MAX_SCORE + 1 }, () => 0);
      for (const row of stats) {
        counts[Number(row.score)] = Number(row.cnt);
      }
      const rank = rankOf(counts);
      const [updated] = await conn.execute<ResultSetHeader>(
        'UPDATE quiz_score_stats SET cnt = cnt + 1 WHERE score = ?',
        [input.score],
      );
      if (updated.affectedRows !== 1) {
        throw new Error(`得分分布表缺少 score=${input.score} 的行`);
      }
      await conn.execute(
        'INSERT INTO quiz_session (paper_id, question_ids, answers, score, title, rank_type, rank_value, user_key) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        [
          input.paperId,
          JSON.stringify(input.questionIds),
          JSON.stringify(input.answers),
          input.score,
          input.title,
          rank.type,
          rank.value,
          input.userKey,
        ],
      );
      await conn.commit();
    } catch (error: unknown) {
      await conn.rollback();
      if (isDuplicateEntry(error)) {
        return;
      }
      throw error;
    } finally {
      conn.release();
    }
  }

  async findByPaperId(paperId: string): Promise<SessionRecord | null> {
    const pool = await getConnection();
    const [rows] = await pool.execute<SessionRow[]>(`SELECT ${SESSION_COLUMNS} FROM quiz_session WHERE paper_id = ?`, [
      paperId,
    ]);
    return rows.length > 0 ? toRecord(rows[0]) : null;
  }
}
```

（`quiz_score_stats` 只有 11 行，属于规范允许全表读取的小静态表；其余语句都走唯一键。）

- [ ] **Step 2：检查点（编译校验放到 Task 13 一起做）**

```bash
interest-card-cli push --message "新增答卷数据访问层" --caller-agent=claude-code --caller-model=claude-opus-5-5 --json
```

### Task 13：`QuizService`、`QuizController`、`QuizModule`

**Files:**
- Create: `server/src/quiz/quiz.types.ts`、`quiz.service.ts`、`quiz.controller.ts`、`quiz.module.ts`
- Modify: `server/src/app.module.ts`

- [ ] **Step 1：写 `server/src/quiz/quiz.types.ts`**

```ts
import type { PublicQuestion, TitleTier } from './quiz-engine';

export interface PaperPayload {
  paperId: string;
  questions: PublicQuestion[];
  titleTiers: TitleTier[];
}

export interface SubmitBody {
  paperId?: unknown;
  questionIds?: unknown;
  answers?: unknown;
  source?: unknown;
}

export interface SubmitIdentity {
  openid?: string;
  anonymousOpenid?: string;
}

export interface SubmitResponse {
  success: true;
  sessionId: string;
}

export interface CardResult {
  sessionId: string;
  score: number;
  title: string;
  rankText: string;
}

export interface ReportItem {
  question: PublicQuestion;
  chosenIndex: number;
  correct: boolean;
}

export interface SessionReport {
  sessionId: string;
  score: number;
  total: number;
  title: string;
  rankText: string;
  items: ReportItem[];
}
```

- [ ] **Step 2：写 `server/src/quiz/quiz.service.ts`**

```ts
import { randomUUID } from 'node:crypto';
import { Injectable, OnModuleInit } from '@nestjs/common';
import { QUESTION_BANK } from './question-bank';
import {
  PAPER_SIZE,
  QuizInputError,
  TITLE_TIERS,
  computeRank,
  drawPaper,
  indexBank,
  rankText,
  scorePaper,
  titleForScore,
  toPublicQuestion,
  validateBank,
  type PublicQuestion,
} from './quiz-engine';
import { QuizSessionRepository } from './quiz-session.repository';
import type {
  CardResult,
  PaperPayload,
  ReportItem,
  SessionReport,
  SubmitBody,
  SubmitIdentity,
  SubmitResponse,
} from './quiz.types';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** 卡片读接口在 Feed 关键路径上，查成绩限时。 */
const CARD_RESULT_TIMEOUT_MS = 1500;

function withTimeout<T>(task: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`查询超时（${ms}ms）`)), ms);
    task.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error: unknown) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

function tail(value?: string): string {
  return value ? value.slice(-6) : '-';
}

@Injectable()
export class QuizService implements OnModuleInit {
  private readonly bankById = indexBank(QUESTION_BANK);

  constructor(private readonly repository: QuizSessionRepository) {}

  onModuleInit(): void {
    const errors = validateBank(QUESTION_BANK);
    if (errors.length > 0) {
      throw new Error(`题库校验失败：${errors.join('；')}`);
    }
    drawPaper(QUESTION_BANK);
  }

  newPaper(): PaperPayload {
    return {
      paperId: randomUUID(),
      questions: drawPaper(QUESTION_BANK).map(toPublicQuestion),
      titleTiers: TITLE_TIERS.map((tier) => ({ ...tier })),
    };
  }

  async submit(body: SubmitBody, identity: SubmitIdentity): Promise<SubmitResponse> {
    const paperId = body.paperId;
    if (typeof paperId !== 'string' || !UUID_PATTERN.test(paperId)) {
      throw new QuizInputError('试卷 ID 不合法');
    }
    const scored = scorePaper(this.bankById, body.questionIds, body.answers);
    const title = titleForScore(scored.score);
    const source = body.source === 'card' || body.source === 'landing' ? body.source : 'unknown';
    // 待验证项 7.1：对比卡面与落地页注入的用户标识（只打印末 6 位）。
    console.log(
      `[quiz] submit source=${source} openidTail=${tail(identity.openid)} anonymousTail=${tail(identity.anonymousOpenid)}`,
    );
    await this.repository.saveSubmission(
      {
        paperId,
        questionIds: scored.questions.map((question) => question.id),
        answers: scored.answers,
        score: scored.score,
        title,
        userKey: identity.openid || identity.anonymousOpenid || '',
      },
      (countsBefore) => computeRank(countsBefore, scored.score),
    );
    return { success: true, sessionId: paperId };
  }

  /** 卡片读接口使用：查不到、超时或出错都返回 null，由卡面显示重试。 */
  async getCardResult(sessionId: string): Promise<CardResult | null> {
    if (!UUID_PATTERN.test(sessionId)) {
      return null;
    }
    try {
      const record = await withTimeout(this.repository.findByPaperId(sessionId), CARD_RESULT_TIMEOUT_MS);
      if (!record) {
        return null;
      }
      return { sessionId: record.paperId, score: record.score, title: record.title, rankText: rankText(record.rank) };
    } catch (error: unknown) {
      console.error('[quiz] card result lookup failed', error);
      return null;
    }
  }

  async getReport(sessionId: string): Promise<SessionReport | null> {
    if (!UUID_PATTERN.test(sessionId)) {
      return null;
    }
    const record = await this.repository.findByPaperId(sessionId);
    if (!record) {
      return null;
    }
    const items: ReportItem[] = [];
    record.questionIds.forEach((id, index) => {
      const question = this.bankById.get(id);
      if (!question) {
        console.error(`[quiz] report skipped missing question ${id}`);
        return;
      }
      const publicQuestion: PublicQuestion = toPublicQuestion(question);
      const chosenIndex = record.answers[index];
      items.push({ question: publicQuestion, chosenIndex, correct: chosenIndex === question.answerIndex });
    });
    return {
      sessionId: record.paperId,
      score: record.score,
      total: PAPER_SIZE,
      title: record.title,
      rankText: rankText(record.rank),
      items,
    };
  }
}
```

- [ ] **Step 3：写 `server/src/quiz/quiz.controller.ts`**

```ts
import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  NotFoundException,
  Param,
  Post,
} from '@nestjs/common';
import { QuizInputError } from './quiz-engine';
import { QuizService } from './quiz.service';
import type { PaperPayload, SessionReport, SubmitBody, SubmitResponse } from './quiz.types';

@Controller('api/quiz')
export class QuizController {
  constructor(private readonly quiz: QuizService) {}

  /** 落地页考场取一局新试卷。卡面的题目走 /api/dy_card/data。 */
  @Get('paper')
  getPaper(): PaperPayload {
    return this.quiz.newPaper();
  }

  /** 交卷（mutation）：只返回 sessionId，不返回界面字段。 */
  @Post('submit')
  @HttpCode(200)
  async submit(
    @Body() body: SubmitBody,
    @Headers('x-tt-openid') openid?: string,
    @Headers('x-tt-anonymous-openid') anonymousOpenid?: string,
  ): Promise<SubmitResponse> {
    try {
      return await this.quiz.submit(body ?? {}, { openid, anonymousOpenid });
    } catch (error: unknown) {
      if (error instanceof QuizInputError) {
        throw new BadRequestException(error.message);
      }
      throw error;
    }
  }

  @Get('session/:id')
  async getSession(@Param('id') id: string): Promise<SessionReport> {
    const report = await this.quiz.getReport(id);
    if (!report) {
      throw new NotFoundException('成绩单不存在');
    }
    return report;
  }
}
```

- [ ] **Step 4：写 `server/src/quiz/quiz.module.ts`**

```ts
import { Module } from '@nestjs/common';
import { QuizController } from './quiz.controller';
import { QuizSessionRepository } from './quiz-session.repository';
import { QuizService } from './quiz.service';

@Module({
  controllers: [QuizController],
  providers: [QuizService, QuizSessionRepository],
  exports: [QuizService],
})
export class QuizModule {}
```

- [ ] **Step 5：在 `server/src/app.module.ts` 注册**

把文件改为：

```ts
import { Module, NestModule, MiddlewareConsumer } from '@nestjs/common';
import { AppController, HealthController } from './app.controller';
import { AppService } from './app.service';
import { LoggerMiddleware } from './logger.middleware';
import { CardDataModule } from './card-data/card-data.module';
import { QuizModule } from './quiz/quiz.module';

@Module({
  imports: [QuizModule, CardDataModule],
  controllers: [AppController, HealthController],
  providers: [AppService],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(LoggerMiddleware).forRoutes('*');
  }
}
```

- [ ] **Step 6：push、校验、看日志**

```bash
interest-card-cli push --message "新增答题后端接口" --caller-agent=claude-code --caller-model=claude-opus-5-5 --json
interest-card-cli verify --json
interest-card-cli logs --errors --json
```

Expected: `verify` 返回 `ok: true`；日志里没有 `题库校验失败` 或 TypeScript 编译错误。有错按 `error.details.stdout/stderr` 修代码后重来。

### Task 14：卡片读接口 CardData

**Files:**
- Modify: `server/src/card-data/card-data.types.ts`（整体替换）
- Modify: `opencard/card-data/types.ts`（整体替换，内容与服务端一致）
- Modify: `server/src/card-data/card-data.service.ts`（整体替换）
- Modify: `server/src/card-data/card-data.controller.ts`（整体替换）
- Modify: `server/src/card-data/card-data.module.ts`（整体替换）

- [ ] **Step 1：两份类型文件写成相同内容**

`server/src/card-data/card-data.types.ts` 与 `opencard/card-data/types.ts`（opencard 那份保留顶部「SSOT」注释，其余相同）：

```ts
/**
 * 历史常识小考 CardData（与 opencard/card-data/types.ts、server/src/card-data/card-data.types.ts 两处保持一致）。
 * 卡面全部可见业务数据都来自这里；交卷等 mutation 不返回界面字段。
 */

export interface CardQuestion {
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

/** 封面态文案。 */
export interface CoverView {
  subtitle: string;
  rule: string;
  startLabel: string;
}

/** 本局试卷：每次请求都新抽一局。 */
export interface PaperView {
  paperId: string;
  questions: CardQuestion[];
  titleTiers: TitleTier[];
}

/** 带 sessionId 请求时返回的成绩；不带或查不到时为 null。 */
export interface ResultView {
  sessionId: string;
  score: number;
  title: string;
  rankText: string;
}

export interface CardDataViews {
  cover: CoverView;
  paper: PaperView;
  result: ResultView | null;
}

export interface CardData {
  contractVersion: string;
  displayMode: string;
  views: CardDataViews;
  meta?: {
    source?: string;
  };
}

/** 平台 dy_card/data 外层响应壳（固定） */
export interface DyCardApiResponse {
  success: boolean;
  data: string;
  message?: string;
}
```

- [ ] **Step 2：替换 `server/src/card-data/card-data.service.ts`**

```ts
import { HttpException, Injectable } from '@nestjs/common';
import { QuizService } from '../quiz/quiz.service';
import type { CardData, CoverView } from './card-data.types';

const COVER_VIEW: CoverView = {
  subtitle: '十题定功名',
  rule: '易 4 · 中 4 · 难 2 · 答对盖章',
  startLabel: '开考',
};

@Injectable()
export class CardDataService {
  constructor(private readonly quiz: QuizService) {}

  /**
   * 组装 CardData。不带 sessionId 时不访问数据库（只从内存题库抽题）；
   * 带 sessionId 时按唯一键读一行成绩，限时 1.5 秒。
   */
  async buildCardData(_openId?: string, _delegateToken?: string, sessionId?: string): Promise<CardData> {
    const paper = this.quiz.newPaper();
    const result = sessionId ? await this.quiz.getCardResult(sessionId) : null;
    return {
      contractVersion: '1.0.0',
      displayMode: result ? 'result' : 'cover',
      views: { cover: COVER_VIEW, paper, result },
      meta: { source: 'history-quiz' },
    };
  }

  async buildDyCardResponse(
    openId?: string,
    delegateToken?: string,
    sessionId?: string,
  ): Promise<{ success: boolean; data: string }> {
    try {
      const payload = await this.buildCardData(openId, delegateToken, sessionId);
      return {
        success: true,
        data: JSON.stringify(payload),
      };
    } catch (error: unknown) {
      if (error instanceof HttpException && error.getStatus() === 503) throw error;
      const message = error instanceof Error ? error.message : '获取卡片数据失败';
      console.error('[CardData] build failed:', error);
      return {
        success: false,
        data: JSON.stringify({ error: message }),
      };
    }
  }
}
```

- [ ] **Step 3：替换 `server/src/card-data/card-data.controller.ts`**

```ts
import { All, Controller, Headers, HttpCode, Query } from '@nestjs/common';
import { CardDataService } from './card-data.service';

/**
 * 平台 Feed 卡 / OpenCard 唯一渲染读接口。
 * 返回体 data 为 JSON.stringify(CardData)，须符合 opencard/card-data/types.ts。
 * 这是 Feed 分发关键路径，只允许轻量、有界读取。
 */
@Controller('api')
export class CardDataController {
  constructor(private readonly cardDataService: CardDataService) {}

  @All('dy_card/data')
  @HttpCode(200)
  getDyCardData(
    @Headers('x-tt-openid') openId?: string,
    @Headers('x-dy-delegatetoken') delegateToken?: string,
    @Query('sessionId') sessionId?: string,
  ): Promise<{ success: boolean; data: string }> {
    return this.cardDataService.buildDyCardResponse(openId, delegateToken, sessionId);
  }
}
```

- [ ] **Step 4：替换 `server/src/card-data/card-data.module.ts`**

```ts
import { Module } from '@nestjs/common';
import { QuizModule } from '../quiz/quiz.module';
import { CardDataController } from './card-data.controller';
import { CardDataService } from './card-data.service';

@Module({
  imports: [QuizModule],
  controllers: [CardDataController],
  providers: [CardDataService],
  exports: [CardDataService],
})
export class CardDataModule {}
```

- [ ] **Step 5：push、校验**

```bash
interest-card-cli push --message "卡片数据改为下发试卷" --caller-agent=claude-code --caller-model=claude-opus-5-5 --json
interest-card-cli verify --json
```

Expected: `ok: true`。`server/src/card-data/card-data.mutation.example.ts` 是模板示例，保持不动。卡面此时还在用旧的 `initialView` 字段，`verify` 若因卡面类型报错，先继续 Task 15–19，在 Task 20 统一校验。

---

## M4 卡面

### Task 15：DESIGN.md

**Files:**
- Create: `DESIGN.md`

- [ ] **Step 1：读规范**

读 `.agents/skills/douyin-interest-card-design/SKILL.md`、`references/system.md`、`references/widget.md`，再从 `references/layout.md` 选一个答题类（Test）Layout 参考，读它的 `example.tsx` / `example.css`。

- [ ] **Step 2：写 `DESIGN.md`**

```markdown
# DESIGN — 历史常识小考

Surface: both（兴趣卡 + 兴趣卡落地页）

## 视觉方向

- 主视觉：封面是一枚朱砂红方印，印面一个衬线粗体「考」字，约占卡面宽度三分之一；答题时主视觉是 2×2 的宣纸色选项纸条；揭榜时是暗金描边的金榜和 44px 暗金称号大字。
- 构图：中心聚焦。封面印章居中偏上，副文案与规则在其下方；答题态题干在上、选项纸条在中、反馈在下；揭榜态金榜居中。印章「中」字小章叠在答对的纸条右上角，墨迹横线压在答错的纸条中线上。
- 背景利用：9:16 背景为夜色贡院号舍与暖黄灯笼，底部 30% 素净深色。底板保持模板的 8% 白色半透明，不在底板内再套大面板，信息直接落在底板上。
- 标题与关键字：题干、称号、印章字用 serif 加粗；称号用暗金 #E0B55A；按钮字用墨色 #2B2118 压在暗金底上。
- 高光动效：① 盖章：scale 1.6→1、opacity 0→1，保持 rotate(−12deg)，200ms；② 墨迹：scaleX 0→1，transform-origin 左侧，250ms；③ 揭榜：金榜 scaleY 0→1、opacity 0→1，600ms；称号大字 1.2s 内后半段淡入。
- 记忆点：答对的纸条盖上朱砂「中」字章，揭榜时显示「盖章 N 枚」。

## 主题 token（追加到 opencard/src/app.css 的 :root）

| token | 值 | 用途 |
|---|---|---|
| --paper | #F1E4C3 | 选项纸条底色 |
| --paper-ink | #2B2118 | 纸条与按钮上的墨色字 |
| --cinnabar | #C8322B | 印章、选项字母 |
| --gold | #E0B55A | 主操作底色、金榜、称号 |
| --wrong | #FF8A7A | 答错提示字 |

## 兴趣卡分区（槽高 300 / 436 验收）

| 状态 | Header | Body | Footer |
|---|---|---|---|
| 加载 | 无 | `widget-body widget-adaptive` + 「考卷分发中…」 | 无 |
| 失败 | 无 | 「考卷没送到」+ 「点此重试」小按钮 | 无 |
| 封面 | 无（宿主已有标题） | 居中：朱砂「考」印章 112px、副文案 22px、规则 13px | 主 CTA「开考」 |
| 答题 | 左「第 n/10 题 · 类别」13px，右「中 N」暗金 13px | 题干 17px/24px；选项两行，每行两张纸条（高 9vh）；作答后反馈：标题 14px + 正文 13px/18px | 主 CTA「下一题」/「交卷」，未作答为 is-disabled |
| 揭榜 | 无 | 金榜（「金榜」13px、称号 44px、「8/10 · 盖章 8 枚」15px）+ 排名文案 14px 或重试胶囊 | 两个并排按钮：「查看成绩单」（暗金，未就绪 is-disabled）、「再考一次」（半透明描边） |

高度预算（300 槽高，答题态作答后）：上下 padding ≈ 19 + Header 18 + 间距 9 + 题干 48 + 间距 10 + 选项 2×27+6 + 反馈 20+36+5 + Footer 30+11 ≈ 266 ≤ 300。

| 交互区 | 动作 | 反馈 |
|---|---|---|
| 「开考」 | 点击 | 进入第 1 题 |
| 选项纸条 | 点击 | 答对盖章 / 答错划墨迹并高亮正确项，出现反馈文字，选项锁定 |
| 「下一题」/「交卷」 | 点击（作答后） | 进入下一题 / 金榜展开 |
| 排名重试胶囊 | 点击 | 重新交卷并刷新排名 |
| 「查看成绩单」 | 点击（排名就绪后） | 跳转落地页成绩单 `pages/report/index?sessionId=` |
| 「再考一次」 | 点击 | 换一局新题，从第 1 题开始 |

卡内落地页入口说明：宿主底部按钮「进入考场」进落地页首页；卡内「查看成绩单」是已确认玩法需要的、携带本局状态的入口，二者语义不同。

## 落地页

- 深色底 #15110D，正文色 #F1E4C3；主按钮暗金底墨色字；纸条和成绩单条目用宣纸色底。
- 首页：「考」字大印章 + 标题「历史常识小考」+ 两行说明 + 「开考」+ 称号分段说明。
- 考场页：进度行、题干、四个整行选项纸条、反馈、底部「下一题」/「交卷」。
- 成绩单页：金榜卡（称号、得分、排名）+「逐题回顾」列表（错题朱砂描边）+「换一组题再考」。
```

- [ ] **Step 3：检查点**

```bash
interest-card-cli push --message "新增设计说明" --caller-agent=claude-code --caller-model=claude-opus-5-5 --json
```

### Task 16：卡面数据与交卷服务

**Files:**
- Modify: `opencard/src/services/card-data.ts`（只替换 `fetchCardData`）
- Create: `opencard/src/services/quiz.ts`

- [ ] **Step 1：替换 `fetchCardData`**

```ts
/**
 * 平台 Feed / OpenCard 网络读接口封装（优先级最低）。
 * 传 sessionId 时服务端会在 views.result 中带回该局成绩（用于交卷后刷新排名）。
 */
export async function fetchCardData(taro: openCardTaro, sessionId?: string): Promise<CardData | null> {
  const query = sessionId ? `?sessionId=${encodeURIComponent(sessionId)}` : ''
  try {
    const res = await Network.request<DyCardApiResponse>(taro, {
      url: `/api/dy_card/data${query}`,
      method: 'GET',
    })

    const body = res?.data as DyCardApiResponse | null
    if (!body?.success || typeof body.data !== 'string') {
      return null
    }

    return parseCardDataPayload(body.data)
  } catch (error) {
    console.error('[fetchCardData] request failed', error)
    return null
  }
}
```

- [ ] **Step 2：创建 `opencard/src/services/quiz.ts`**

```ts
import { Network } from '@/network'

export interface SubmitPaperInput {
  paperId: string
  questionIds: string[]
  answers: number[]
}

interface SubmitPaperResponse {
  success?: boolean
  sessionId?: string
}

/** 交卷（mutation，只返回 sessionId）。失败时抛错，由调用方显示重试。 */
export async function submitPaper(taro: openCardTaro, input: SubmitPaperInput): Promise<string> {
  const res = await Network.request<SubmitPaperResponse>(taro, {
    url: '/api/quiz/submit',
    method: 'POST',
    data: { ...input, source: 'card' },
  })
  const body = res?.data as SubmitPaperResponse | null
  if (!body?.success || typeof body.sessionId !== 'string') {
    throw new Error('交卷失败')
  }
  return body.sessionId
}
```

### Task 17：卡面主题 token 与样式

**Files:**
- Modify: `opencard/src/app.css`（文件末尾追加）
- Modify: `opencard/src/pages/index/index.css`（文件末尾追加，保留原有壳层规则）

- [ ] **Step 1：在 `opencard/src/app.css` 末尾追加**

```css
:root {
  --paper: #f1e4c3;
  --paper-ink: #2b2118;
  --cinnabar: #c8322b;
  --gold: #e0b55a;
  --wrong: #ff8a7a;
}
```

- [ ] **Step 2：在 `opencard/src/pages/index/index.css` 末尾追加**

```css
/* ===== 历史常识小考：业务配方 ===== */

.is-disabled {
  opacity: 0.4;
}

.quiz-cta {
  background: var(--gold);
}

.quiz-cta-text {
  color: var(--paper-ink);
  font-weight: 600;
}

/* 状态（加载 / 失败） */
.state-retry {
  display: flex;
  align-items: center;
  justify-content: center;
  margin-top: 1.6vh;
  padding: 0.8vh 4vw;
  border-radius: 999px;
  background: var(--gold);
  flex-shrink: 0;
}

.state-retry-text {
  color: var(--paper-ink);
  font-size: 14px;
  line-height: 20px;
  font-weight: 600;
}

/* 印章 */
.seal {
  display: flex;
  align-items: center;
  justify-content: center;
  border: 2px solid var(--cinnabar);
  border-radius: 6px;
  transform: rotate(-12deg);
  flex-shrink: 0;
}

.seal-cover {
  width: 112px;
  height: 112px;
  border-width: 4px;
  background: rgba(200, 50, 43, 0.16);
  margin-bottom: 2.4vh;
}

.seal-cover-text {
  color: var(--cinnabar);
  font-family: serif;
  font-size: 64px;
  line-height: 112px;
  font-weight: 700;
}

.seal-mark {
  position: absolute;
  top: 0.6vh;
  right: 1.6vw;
  width: 30px;
  height: 30px;
  background: rgba(200, 50, 43, 0.12);
}

.seal-mark-text {
  color: var(--cinnabar);
  font-family: serif;
  font-size: 18px;
  line-height: 30px;
  font-weight: 700;
}

.seal-enter {
  animation: seal-drop 0.2s ease-out;
}

@keyframes seal-drop {
  from {
    opacity: 0;
    transform: scale(1.6) rotate(-12deg);
  }
  to {
    opacity: 1;
    transform: scale(1) rotate(-12deg);
  }
}

/* 墨迹 */
.ink-strike {
  position: absolute;
  left: 2.4vw;
  right: 2.4vw;
  top: 4.3vh;
  height: 3px;
  border-radius: 2px;
  background: rgba(43, 33, 24, 0.85);
  transform-origin: left center;
}

.ink-enter {
  animation: ink-draw 0.25s ease-out;
}

@keyframes ink-draw {
  from {
    transform: scaleX(0);
  }
  to {
    transform: scaleX(1);
  }
}

/* 封面 */
.cover-subtitle {
  color: var(--text-primary);
  font-family: serif;
  font-size: 22px;
  line-height: 30px;
  font-weight: 700;
  flex-shrink: 0;
}

.cover-rule {
  color: var(--text-secondary);
  font-size: 13px;
  line-height: 18px;
  margin-top: 0.8vh;
  flex-shrink: 0;
}

/* 答题 */
.quiz-header {
  flex-direction: row;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 1.6vh;
}

.quiz-progress {
  color: var(--text-secondary);
  font-size: 13px;
  line-height: 18px;
  flex-shrink: 0;
}

.quiz-tally {
  color: var(--gold);
  font-size: 13px;
  line-height: 18px;
  font-weight: 600;
  flex-shrink: 0;
}

.quiz-body {
  justify-content: flex-start;
}

.quiz-stem {
  color: var(--text-primary);
  font-family: serif;
  font-size: 17px;
  line-height: 24px;
  font-weight: 600;
  flex-shrink: 0;
  margin-bottom: 0.6vh;
}

.quiz-option-row {
  display: flex;
  flex-direction: row;
  gap: 2.4vw;
  margin-top: 1.2vh;
  flex-shrink: 0;
}

.quiz-option {
  position: relative;
  display: flex;
  flex-direction: row;
  align-items: center;
  box-sizing: border-box;
  height: 9vh;
  padding: 0 2.4vw;
  border-radius: 6px;
  background: var(--paper);
  overflow: hidden;
  flex-grow: 1;
  flex-shrink: 1;
  flex-basis: 0;
  min-width: 0;
  transition: opacity 0.2s ease;
}

.quiz-option-correct {
  border: 2px solid var(--cinnabar);
}

.quiz-option-wrong {
  opacity: 0.85;
}

.quiz-option-dim {
  opacity: 0.45;
}

.quiz-option-key {
  color: var(--cinnabar);
  font-family: serif;
  font-size: 14px;
  line-height: 20px;
  font-weight: 700;
  margin-right: 1.6vw;
  flex-shrink: 0;
}

.quiz-option-text {
  color: var(--paper-ink);
  font-family: serif;
  font-size: 15px;
  line-height: 20px;
  font-weight: 600;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  flex-shrink: 1;
}

.quiz-feedback {
  display: flex;
  flex-direction: column;
  margin-top: 1.6vh;
  flex-shrink: 0;
}

.quiz-feedback-title {
  font-size: 14px;
  line-height: 20px;
  font-weight: 700;
  flex-shrink: 0;
}

.is-correct {
  color: var(--gold);
}

.is-wrong {
  color: var(--wrong);
}

.quiz-feedback-text {
  color: var(--text-secondary);
  font-size: 13px;
  line-height: 18px;
  margin-top: 0.4vh;
  flex-shrink: 0;
}

/* 揭榜 */
.bang {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 2.4vh 6vw;
  border: 1px solid rgba(224, 181, 90, 0.6);
  border-radius: 8px;
  background: rgba(224, 181, 90, 0.12);
  transform-origin: center top;
  flex-shrink: 0;
}

.bang-enter {
  animation: bang-unroll 0.6s ease-out;
}

@keyframes bang-unroll {
  from {
    opacity: 0;
    transform: scaleY(0);
  }
  to {
    opacity: 1;
    transform: scaleY(1);
  }
}

.bang-label {
  color: var(--gold);
  font-size: 13px;
  line-height: 18px;
  flex-shrink: 0;
}

.bang-title {
  color: var(--gold);
  font-family: serif;
  font-size: 44px;
  line-height: 56px;
  font-weight: 700;
  margin-top: 0.8vh;
  flex-shrink: 0;
}

.title-enter {
  animation: title-fade 1.2s ease-out;
}

@keyframes title-fade {
  0% {
    opacity: 0;
  }
  50% {
    opacity: 0;
  }
  100% {
    opacity: 1;
  }
}

.bang-score {
  color: var(--text-primary);
  font-size: 15px;
  line-height: 22px;
  margin-top: 0.8vh;
  flex-shrink: 0;
}

.rank-text {
  color: var(--text-secondary);
  font-size: 14px;
  line-height: 20px;
  margin-top: 1.8vh;
  flex-shrink: 0;
}

.rank-retry {
  display: flex;
  align-items: center;
  justify-content: center;
  margin-top: 1.8vh;
  padding: 0.8vh 3.2vw;
  border: 1px solid var(--line-primary);
  border-radius: 999px;
  flex-shrink: 0;
}

.rank-retry-text {
  color: var(--text-primary);
  font-size: 13px;
  line-height: 18px;
}

.result-footer {
  flex-direction: row;
  gap: 2.4vw;
}

.result-action {
  display: flex;
  align-items: center;
  justify-content: center;
  height: 10vh;
  border-radius: var(--radius-xl);
  flex-grow: 1;
  flex-shrink: 1;
  flex-basis: 0;
  min-width: 0;
}

.result-action-primary {
  background: var(--gold);
}

.result-action-secondary {
  background: var(--bg-primary);
  border: 1px solid var(--line-primary);
}

.result-action-text-primary {
  color: var(--paper-ink);
  font-size: 15px;
  line-height: 22px;
  font-weight: 600;
}

.result-action-text-secondary {
  color: var(--text-primary);
  font-size: 15px;
  line-height: 22px;
  font-weight: 600;
}
```

### Task 18：卡面三态组件

**Files:**
- Create: `opencard/src/components/cover-panel.tsx`
- Create: `opencard/src/components/question-panel.tsx`
- Create: `opencard/src/components/result-panel.tsx`

每个组件返回 Fragment，直接产出 `widget-header` / `widget-body` / `widget-footer` 作为 `widget-root` 的直接子节点。

- [ ] **Step 1：`cover-panel.tsx`**

```tsx
import { View, Text } from '@tarojs/components'
import type { CoverView } from '@/services/card-data'

interface CoverPanelProps {
  cover: CoverView
  onStart: () => void
}

export function CoverPanel({ cover, onStart }: CoverPanelProps) {
  return (
    <>
      <View className="widget-body widget-adaptive" __lynx_timing_flag="__lynx_timing_actual_fmp">
        <View className="seal seal-cover">
          <Text className="seal-cover-text">考</Text>
        </View>
        <Text className="cover-subtitle">{cover.subtitle}</Text>
        <Text className="cover-rule">{cover.rule}</Text>
      </View>
      <View className="widget-footer">
        <View className="widget-primary-cta quiz-cta" onClick={onStart}>
          <Text className="widget-primary-cta-text quiz-cta-text">{cover.startLabel}</Text>
        </View>
      </View>
    </>
  )
}
```

- [ ] **Step 2：`question-panel.tsx`**

```tsx
import { View, Text } from '@tarojs/components'
import type { CardQuestion } from '@/services/card-data'

const OPTION_KEYS = ['A', 'B', 'C', 'D']
const OPTION_ROWS = [
  [0, 1],
  [2, 3],
]

type OptionState = 'idle' | 'correct' | 'wrong' | 'dim'

interface QuestionPanelProps {
  question: CardQuestion
  index: number
  total: number
  correctCount: number
  chosen: number | undefined
  onChoose: (optionIndex: number) => void
  onNext: () => void
}

function optionState(question: CardQuestion, optionIndex: number, chosen: number | undefined): OptionState {
  if (chosen === undefined) return 'idle'
  if (optionIndex === question.answerIndex) return 'correct'
  if (optionIndex === chosen) return 'wrong'
  return 'dim'
}

export function QuestionPanel(props: QuestionPanelProps) {
  const { question, index, total, correctCount, chosen, onChoose, onNext } = props
  const answered = chosen !== undefined
  const isCorrect = answered && chosen === question.answerIndex
  const isLast = index === total - 1
  const feedbackText = isCorrect ? question.explanation : question.funFact || question.explanation

  return (
    <>
      <View className="widget-header quiz-header">
        <Text className="quiz-progress">{`第 ${index + 1}/${total} 题 · ${question.categoryLabel}`}</Text>
        <Text className="quiz-tally">{`中 ${correctCount}`}</Text>
      </View>
      <View className="widget-body quiz-body" __lynx_timing_flag="__lynx_timing_actual_fmp">
        <Text className="quiz-stem">{question.stem}</Text>
        {OPTION_ROWS.map((row) => (
          <View key={row.join('-')} className="quiz-option-row">
            {row.map((optionIndex) => {
              const state = optionState(question, optionIndex, chosen)
              const isChosen = optionIndex === chosen
              return (
                <View
                  key={question.options[optionIndex]}
                  className={`quiz-option quiz-option-${state}`}
                  onClick={() => onChoose(optionIndex)}
                >
                  <Text className="quiz-option-key">{OPTION_KEYS[optionIndex]}</Text>
                  <Text className="quiz-option-text">{question.options[optionIndex]}</Text>
                  {isChosen && isCorrect ? (
                    <View className="seal seal-mark seal-enter">
                      <Text className="seal-mark-text">中</Text>
                    </View>
                  ) : null}
                  {isChosen && !isCorrect ? <View className="ink-strike ink-enter" /> : null}
                </View>
              )
            })}
          </View>
        ))}
        {answered ? (
          <View className="quiz-feedback">
            <Text className={isCorrect ? 'quiz-feedback-title is-correct' : 'quiz-feedback-title is-wrong'}>
              {isCorrect ? '答对了！' : `正确答案：${question.options[question.answerIndex]}`}
            </Text>
            <Text className="quiz-feedback-text">{feedbackText}</Text>
          </View>
        ) : null}
      </View>
      <View className="widget-footer">
        <View
          className={answered ? 'widget-primary-cta quiz-cta' : 'widget-primary-cta quiz-cta is-disabled'}
          onClick={answered ? onNext : undefined}
        >
          <Text className="widget-primary-cta-text quiz-cta-text">{isLast ? '交卷' : '下一题'}</Text>
        </View>
      </View>
    </>
  )
}
```

- [ ] **Step 3：`result-panel.tsx`**

```tsx
import { View, Text } from '@tarojs/components'

export type RankState = 'pending' | 'ready' | 'failed'

interface ResultPanelProps {
  score: number
  total: number
  title: string
  rankState: RankState
  rankText: string
  onViewReport: () => void
  onRetryRank: () => void
  onRestart: () => void
}

export function ResultPanel(props: ResultPanelProps) {
  const { score, total, title, rankState, rankText, onViewReport, onRetryRank, onRestart } = props
  const canViewReport = rankState === 'ready'

  return (
    <>
      <View className="widget-body widget-adaptive" __lynx_timing_flag="__lynx_timing_actual_fmp">
        <View className="bang bang-enter">
          <Text className="bang-label">金榜</Text>
          <Text className="bang-title title-enter">{title}</Text>
          <Text className="bang-score">{`${score}/${total} · 盖章 ${score} 枚`}</Text>
        </View>
        {rankState === 'failed' ? (
          <View className="rank-retry" onClick={onRetryRank}>
            <Text className="rank-retry-text">排名统计暂不可用，点击重试</Text>
          </View>
        ) : (
          <Text className="rank-text">{rankState === 'ready' ? rankText : '阅卷中…'}</Text>
        )}
      </View>
      <View className="widget-footer result-footer">
        <View
          className={canViewReport ? 'result-action result-action-primary' : 'result-action result-action-primary is-disabled'}
          onClick={canViewReport ? onViewReport : undefined}
        >
          <Text className="result-action-text-primary">查看成绩单</Text>
        </View>
        <View className="result-action result-action-secondary" onClick={onRestart}>
          <Text className="result-action-text-secondary">再考一次</Text>
        </View>
      </View>
    </>
  )
}
```

### Task 19：卡面状态机 `index.tsx`

**Files:**
- Modify: `opencard/src/pages/index/index.tsx`（整体替换）

- [ ] **Step 1：替换为**

```tsx
import { useCallback, useEffect, useRef, useState } from 'react'
import { View, Text } from '@tarojs/components'
import { useLoad, useCardTaro } from '@tarojs/taro'
import { navigateToMiniProgram } from '@open-dy/vibecoding-sdk-opencard/interest-card/runtime/opencard'
import {
  extractOpenCardLoadData,
  fetchCardData,
  resolveCardData,
  type CardData,
  type OpenCardLoadData,
  type PaperView,
} from '@/services/card-data'
import { submitPaper } from '@/services/quiz'
import { CoverPanel } from '@/components/cover-panel'
import { QuestionPanel } from '@/components/question-panel'
import { ResultPanel, type RankState } from '@/components/result-panel'
import './index.css'

type Phase = 'loading' | 'error' | 'cover' | 'question' | 'result'

function pickTitle(paper: PaperView, score: number): string {
  const tier = paper.titleTiers.find((item) => score >= item.min && score <= item.max)
  return tier ? tier.title : ''
}

function countCorrect(paper: PaperView, answers: number[]): number {
  return answers.reduce((sum, answer, i) => sum + (answer === paper.questions[i]?.answerIndex ? 1 : 0), 0)
}

export default function IndexPage() {
  const taroRef = useRef<openCardTaro>()
  const mountedRef = useRef(true)
  const bootstrappedRef = useRef(false)
  const loadDataRef = useRef<OpenCardLoadData>()
  const nextPaperRef = useRef<PaperView | null>(null)

  const [cardData, setCardData] = useState<CardData | null>(null)
  const [paper, setPaper] = useState<PaperView | null>(null)
  const [phase, setPhase] = useState<Phase>('loading')
  const [index, setIndex] = useState(0)
  const [answers, setAnswers] = useState<number[]>([])
  const [sessionId, setSessionId] = useState<string | null>(null)
  const [rankText, setRankText] = useState('')
  const [rankState, setRankState] = useState<RankState>('pending')

  useEffect(() => {
    return () => {
      mountedRef.current = false
    }
  }, [])

  const resetRound = useCallback((nextPaper: PaperView) => {
    setPaper(nextPaper)
    setIndex(0)
    setAnswers([])
    setSessionId(null)
    setRankText('')
    setRankState('pending')
  }, [])

  const applyCardData = useCallback(
    (data: CardData | null) => {
      if (!mountedRef.current) return
      if (!data) {
        setPhase('error')
        return
      }
      setCardData(data)
      resetRound(data.views.paper)
      setPhase('cover')
    },
    [resetRound],
  )

  const bootstrapCardData = useCallback(async () => {
    const taro = taroRef.current
    if (!taro) return
    applyCardData(await resolveCardData(taro, loadDataRef.current))
  }, [applyCardData])

  const tryBootstrapCardData = useCallback(() => {
    if (bootstrappedRef.current || !taroRef.current) return
    bootstrappedRef.current = true
    void bootstrapCardData()
  }, [bootstrapCardData])

  useLoad((...args: unknown[]) => {
    const query = args[0] as Record<string, unknown> | undefined
    const data = args[1] as OpenCardLoadData | undefined
    loadDataRef.current = extractOpenCardLoadData(query, data)
    tryBootstrapCardData()
  })

  useCardTaro((taro) => {
    taroRef.current = taro
    tryBootstrapCardData()
  })

  /** 失败重试走网络，不复用初始化快照。 */
  const handleReload = useCallback(async () => {
    const taro = taroRef.current
    if (!taro) return
    setPhase('loading')
    applyCardData(await fetchCardData(taro))
  }, [applyCardData])

  const handleStart = useCallback(() => {
    if (!paper) return
    setPhase('question')
  }, [paper])

  const handleChoose = useCallback(
    (optionIndex: number) => {
      setAnswers((prev) => {
        if (prev[index] !== undefined) return prev
        const next = prev.slice()
        next[index] = optionIndex
        return next
      })
    },
    [index],
  )

  const submitAndFetchRank = useCallback(async (currentPaper: PaperView, finalAnswers: number[]) => {
    const taro = taroRef.current
    if (!taro) return
    setRankState('pending')
    try {
      const id = await submitPaper(taro, {
        paperId: currentPaper.paperId,
        questionIds: currentPaper.questions.map((question) => question.id),
        answers: finalAnswers,
      })
      if (!mountedRef.current) return
      setSessionId(id)
      const refreshed = await fetchCardData(taro, id)
      if (!mountedRef.current) return
      if (refreshed) nextPaperRef.current = refreshed.views.paper
      const result = refreshed?.views.result
      if (result && result.sessionId === id) {
        setRankText(result.rankText)
        setRankState('ready')
      } else {
        setRankState('failed')
      }
    } catch (error) {
      console.error('[quiz] submit failed', error)
      if (mountedRef.current) setRankState('failed')
    }
  }, [])

  const handleNext = useCallback(() => {
    if (!paper || answers[index] === undefined) return
    if (index < paper.questions.length - 1) {
      setIndex(index + 1)
      return
    }
    setPhase('result')
    void submitAndFetchRank(paper, answers)
  }, [paper, answers, index, submitAndFetchRank])

  const handleRetryRank = useCallback(() => {
    if (paper) void submitAndFetchRank(paper, answers)
  }, [paper, answers, submitAndFetchRank])

  const handleViewReport = useCallback(() => {
    const taro = taroRef.current
    if (!taro || !sessionId) return
    void navigateToMiniProgram(taro, {
      path: `pages/report/index?sessionId=${encodeURIComponent(sessionId)}`,
    })
  }, [sessionId])

  const handleRestart = useCallback(async () => {
    const prepared = nextPaperRef.current
    nextPaperRef.current = null
    if (prepared && prepared.paperId !== paper?.paperId) {
      resetRound(prepared)
      setPhase('question')
      return
    }
    const taro = taroRef.current
    if (!taro) return
    setPhase('loading')
    const data = await fetchCardData(taro)
    if (!mountedRef.current) return
    if (!data) {
      setPhase('error')
      return
    }
    setCardData(data)
    resetRound(data.views.paper)
    setPhase('question')
  }, [paper, resetRound])

  const correctCount = paper ? countCorrect(paper, answers) : 0
  const question = paper?.questions[index]

  return (
    <View className="widget-root">
      {phase === 'loading' ? (
        <View className="widget-body widget-adaptive" __lynx_timing_flag="__lynx_timing_actual_fmp">
          <Text className="widget-state-message">考卷分发中…</Text>
        </View>
      ) : null}
      {phase === 'error' ? (
        <View className="widget-body widget-adaptive" __lynx_timing_flag="__lynx_timing_actual_fmp">
          <Text className="widget-state-message">考卷没送到</Text>
          <View className="state-retry" onClick={handleReload}>
            <Text className="state-retry-text">点此重试</Text>
          </View>
        </View>
      ) : null}
      {phase === 'cover' && cardData ? <CoverPanel cover={cardData.views.cover} onStart={handleStart} /> : null}
      {phase === 'question' && paper && question ? (
        <QuestionPanel
          key={question.id}
          question={question}
          index={index}
          total={paper.questions.length}
          correctCount={correctCount}
          chosen={answers[index]}
          onChoose={handleChoose}
          onNext={handleNext}
        />
      ) : null}
      {phase === 'result' && paper ? (
        <ResultPanel
          score={correctCount}
          total={paper.questions.length}
          title={pickTitle(paper, correctCount)}
          rankState={rankState}
          rankText={rankText}
          onViewReport={handleViewReport}
          onRetryRank={handleRetryRank}
          onRestart={handleRestart}
        />
      ) : null}
    </View>
  )
}
```

- [ ] **Step 2：检查点**

```bash
interest-card-cli push --message "实现卡面答题三态" --caller-agent=claude-code --caller-model=claude-opus-5-5 --json
```

### Task 20：卡面校验与截图验收（落地页尚未完成，跳转先不测）

- [ ] **Step 1：校验**

```bash
interest-card-cli verify --json
```

`ok: false` 时按 `error.details.stdout/stderr` 修。常见：Lynx CSS lint 拦截的写法（按 `rendering.md` 替代方案改）、`__lynx_timing_flag` 类型、`openCardTaro` 类型。修完 push 再 verify，直到通过。

- [ ] **Step 2：截图三张并逐张看图**

```bash
interest-card-cli browser open --shot card
interest-card-cli browser shot --area face --name cover
interest-card-cli browser act click --target text:开考 --expect stable --shot q1
interest-card-cli browser read map
```

用 `read map` 找到一个选项坐标，分别点出「答对」和「答错」两种状态并截图（`--target text:<选项文字>`，每次点击后 `browser shot --area face --name <名>`）。连续答完 10 题用 `browser run --steps steps.json` 一次跑完，最后截揭榜图 `--name result`。全部完成后 `interest-card-cli browser close`，再 `interest-card-cli browser read console --level error`。

逐张打开 `artifacts[].path` 的 PNG 检查：
- 封面：印章、副文案、规则、「开考」完整；宿主标题此时仍是「初始兴趣卡」（Task 27 再改）。
- 答题：题干、4 张纸条、反馈、「下一题」在 300 和 436 槽高都无重叠、无裁边（用 `--viewport 375x667` 再截一次小屏）。
- 答对有「中」章，答错有墨迹和正确项描边。
- 揭榜：称号、得分、排名文案（或重试胶囊）完整。

- [ ] **Step 3：不过就改**

在 `index.css` 或组件里改，回到 Step 1。同一处问题改 3 轮仍在，停下，把截图和问题告诉创作者。

- [ ] **Step 4：检查点**

```bash
interest-card-cli push --message "卡面截图验收修正" --caller-agent=claude-code --caller-model=claude-opus-5-5 --json
```

---

## M5 落地页

### Task 21：页面注册、接口封装、动画样式

**Files:**
- Modify: `src/app.config.ts`
- Modify: `src/app.css`（末尾追加）
- Create: `src/services/quiz.ts`
- Create: `src/pages/exam/index.config.ts`、`src/pages/report/index.config.ts`

- [ ] **Step 1：`src/app.config.ts`**

```ts
export default defineAppConfig({
  pages: ['pages/index/index', 'pages/exam/index', 'pages/report/index'],
  window: {
    backgroundTextStyle: 'light',
    navigationStyle: 'custom',
    navigationBarBackgroundColor: '#15110d',
    navigationBarTitleText: '历史常识小考',
    navigationBarTextStyle: 'white',
  },
})
```

- [ ] **Step 2：两个新页面配置**

`src/pages/exam/index.config.ts`：

```ts
export default definePageConfig({
  navigationStyle: 'custom',
  navigationBarTitleText: '考场',
  navigationBarTextStyle: 'white',
})
```

`src/pages/report/index.config.ts`：

```ts
export default definePageConfig({
  navigationStyle: 'custom',
  navigationBarTitleText: '成绩单',
  navigationBarTextStyle: 'white',
})
```

同时把 `src/pages/index/index.config.ts` 的 `navigationBarTextStyle` 改为 `'white'`、`navigationBarTitleText` 改为 `'历史常识小考'`。

- [ ] **Step 3：`src/app.css` 末尾追加（Tailwind 表达不了的动画）**

```css
@keyframes seal-drop {
  from {
    opacity: 0;
    transform: scale(1.6) rotate(-12deg);
  }
  to {
    opacity: 1;
    transform: scale(1) rotate(-12deg);
  }
}

@keyframes ink-draw {
  from {
    transform: scaleX(0);
  }
  to {
    transform: scaleX(1);
  }
}

.seal-enter {
  animation: seal-drop 0.2s ease-out;
}

.ink-enter {
  transform-origin: left center;
  animation: ink-draw 0.25s ease-out;
}
```

- [ ] **Step 4：`src/services/quiz.ts`**

```ts
import { Network } from '@/network'

export interface PublicQuestion {
  id: string
  categoryLabel: string
  stem: string
  options: string[]
  answerIndex: number
  explanation: string
  funFact: string
}

export interface TitleTier {
  min: number
  max: number
  title: string
}

export interface PaperPayload {
  paperId: string
  questions: PublicQuestion[]
  titleTiers: TitleTier[]
}

export interface ReportItem {
  question: PublicQuestion
  chosenIndex: number
  correct: boolean
}

export interface SessionReport {
  sessionId: string
  score: number
  total: number
  title: string
  rankText: string
  items: ReportItem[]
}

export async function fetchPaper(): Promise<PaperPayload> {
  const res = await Network.request({ url: '/api/quiz/paper', method: 'GET' })
  const body = res.data as PaperPayload | undefined
  if (!body || !Array.isArray(body.questions) || body.questions.length === 0) {
    throw new Error('取题失败')
  }
  return body
}

export async function submitPaper(paper: PaperPayload, answers: number[]): Promise<string> {
  const res = await Network.request({
    url: '/api/quiz/submit',
    method: 'POST',
    data: {
      paperId: paper.paperId,
      questionIds: paper.questions.map((question) => question.id),
      answers,
      source: 'landing',
    },
  })
  const body = res.data as { success?: boolean; sessionId?: string } | undefined
  if (!body?.success || typeof body.sessionId !== 'string') {
    throw new Error('交卷失败')
  }
  return body.sessionId
}

/** 查不到（404）返回 null；其他失败抛错。 */
export async function fetchReport(sessionId: string): Promise<SessionReport | null> {
  const res = await Network.request({ url: `/api/quiz/session/${encodeURIComponent(sessionId)}`, method: 'GET' })
  if (res.statusCode === 404) {
    return null
  }
  const body = res.data as SessionReport | undefined
  if (!body || !Array.isArray(body.items)) {
    throw new Error('成绩单加载失败')
  }
  return body
}
```

### Task 22：落地页组件

**Files:**
- Create: `src/components/state-message.tsx`
- Create: `src/components/question-card.tsx`

- [ ] **Step 1：`state-message.tsx`**

```tsx
import { View, Text } from '@tarojs/components'

interface StateMessageProps {
  text: string
  actionText?: string
  onAction?: () => void
}

export function StateMessage({ text, actionText, onAction }: StateMessageProps) {
  return (
    <View className="flex flex-1 flex-col items-center justify-center py-24">
      <Text className="block text-base text-[#f1e4c3]/70">{text}</Text>
      {actionText && onAction ? (
        <View className="mt-4 rounded-full bg-[#e0b55a] px-6 py-2" onClick={onAction}>
          <Text className="block text-sm font-semibold text-[#2b2118]">{actionText}</Text>
        </View>
      ) : null}
    </View>
  )
}
```

- [ ] **Step 2：`question-card.tsx`**

```tsx
import { View, Text } from '@tarojs/components'
import type { PublicQuestion } from '@/services/quiz'

const OPTION_KEYS = ['A', 'B', 'C', 'D']

interface QuestionCardProps {
  question: PublicQuestion
  chosen: number | undefined
  onChoose: (optionIndex: number) => void
}

function optionTone(question: PublicQuestion, optionIndex: number, chosen: number | undefined): string {
  if (chosen === undefined) return 'bg-[#f1e4c3]'
  if (optionIndex === question.answerIndex) return 'bg-[#f1e4c3] border-2 border-[#c8322b]'
  if (optionIndex === chosen) return 'bg-[#f1e4c3] opacity-80'
  return 'bg-[#f1e4c3] opacity-40'
}

export function QuestionCard({ question, chosen, onChoose }: QuestionCardProps) {
  const answered = chosen !== undefined
  const isCorrect = answered && chosen === question.answerIndex

  return (
    <View className="flex flex-col">
      <Text className="mb-4 block font-serif text-lg font-bold leading-7 text-[#f1e4c3]">{question.stem}</Text>
      <View className="flex flex-col gap-3">
        {question.options.map((option, optionIndex) => {
          const isChosen = optionIndex === chosen
          return (
            <View
              key={option}
              className={`relative flex items-center rounded-lg px-4 py-3 ${optionTone(question, optionIndex, chosen)}`}
              onClick={() => {
                if (!answered) onChoose(optionIndex)
              }}
            >
              <Text className="mr-3 font-serif text-base font-bold text-[#c8322b]">{OPTION_KEYS[optionIndex]}</Text>
              <Text className="font-serif text-base font-semibold text-[#2b2118]">{option}</Text>
              {isChosen && isCorrect ? (
                <View className="seal-enter absolute right-3 flex h-9 w-9 -rotate-12 items-center justify-center rounded-md border-2 border-[#c8322b] bg-[#c8322b]/10">
                  <Text className="font-serif text-lg font-bold text-[#c8322b]">中</Text>
                </View>
              ) : null}
              {isChosen && !isCorrect ? (
                <View className="ink-enter absolute left-4 right-4 top-1/2 h-1 rounded-full bg-[#2b2118]/80" />
              ) : null}
            </View>
          )
        })}
      </View>
      {answered ? (
        <View className="mt-4 flex flex-col">
          <Text className={`block text-base font-bold ${isCorrect ? 'text-[#e0b55a]' : 'text-[#ff8a7a]'}`}>
            {isCorrect ? '答对了！' : `正确答案：${question.options[question.answerIndex]}`}
          </Text>
          <Text className="mt-1 block text-sm leading-6 text-[#f1e4c3]/80">{question.explanation}</Text>
          {question.funFact ? (
            <Text className="mt-1 block text-sm leading-6 text-[#f1e4c3]/80">{`冷知识：${question.funFact}`}</Text>
          ) : null}
        </View>
      ) : null}
    </View>
  )
}
```

### Task 23：落地页首页

**Files:**
- Modify: `src/pages/index/index.tsx`（整体替换）

- [ ] **Step 1：替换为**

```tsx
/**
 * 落地页首页：宿主底部按钮「进入考场」进入这里。
 * 样式约束：静态视觉用 Tailwind className，不写固定 px 任意值。
 */
import { View, Text } from '@tarojs/components'
import Taro from '@tarojs/taro'
import { CustomNavSpace } from '@/components/custom-nav-space'

const TITLE_LINES = ['0–3 题 · 白丁', '4–5 题 · 秀才', '6–7 题 · 举人', '8–9 题 · 进士', '10 题 · 状元']

export default function Index() {
  const startExam = () => {
    void Taro.navigateTo({ url: '/pages/exam/index' })
  }

  return (
    <View className="flex min-h-screen flex-col bg-[#15110d] px-6 pb-10">
      <CustomNavSpace />
      <View className="flex flex-1 flex-col items-center justify-center">
        <View className="mb-6 flex h-32 w-32 -rotate-12 items-center justify-center rounded-xl border-4 border-[#c8322b] bg-[#c8322b]/15">
          <Text className="font-serif text-6xl font-bold text-[#c8322b]">考</Text>
        </View>
        <Text className="mb-2 block font-serif text-2xl font-bold text-[#f1e4c3]">历史常识小考</Text>
        <Text className="mb-1 block text-sm text-[#f1e4c3]/70">10 道中国古代史与古代冷知识题</Text>
        <Text className="mb-8 block text-sm text-[#f1e4c3]/70">答对盖章 · 答错看解析 · 交卷揭榜</Text>
        <View className="w-full rounded-xl bg-[#e0b55a] py-3" onClick={startExam}>
          <Text className="block text-center text-base font-semibold text-[#2b2118]">开考</Text>
        </View>
        <View className="mt-8 w-full rounded-xl border border-[#e0b55a]/40 p-4">
          <Text className="mb-2 block text-sm font-semibold text-[#e0b55a]">金榜称号</Text>
          {TITLE_LINES.map((line) => (
            <Text key={line} className="block text-sm leading-6 text-[#f1e4c3]/80">
              {line}
            </Text>
          ))}
        </View>
      </View>
    </View>
  )
}
```

### Task 24：考场页

**Files:**
- Create: `src/pages/exam/index.tsx`

- [ ] **Step 1：写页面**

```tsx
import { View, Text } from '@tarojs/components'
import Taro, { useLoad } from '@tarojs/taro'
import { useCallback, useState } from 'react'
import { CustomNavSpace } from '@/components/custom-nav-space'
import { QuestionCard } from '@/components/question-card'
import { StateMessage } from '@/components/state-message'
import { fetchPaper, submitPaper, type PaperPayload } from '@/services/quiz'

type Phase = 'loading' | 'error' | 'answering' | 'submitting' | 'submitError'

export default function ExamPage() {
  const [paper, setPaper] = useState<PaperPayload | null>(null)
  const [phase, setPhase] = useState<Phase>('loading')
  const [index, setIndex] = useState(0)
  const [answers, setAnswers] = useState<number[]>([])

  const load = useCallback(async () => {
    setPhase('loading')
    try {
      const next = await fetchPaper()
      setPaper(next)
      setIndex(0)
      setAnswers([])
      setPhase('answering')
    } catch (error) {
      console.error('[exam] fetch paper failed', error)
      setPhase('error')
    }
  }, [])

  useLoad(() => {
    void load()
  })

  const choose = useCallback(
    (optionIndex: number) => {
      setAnswers((prev) => {
        if (prev[index] !== undefined) return prev
        const next = prev.slice()
        next[index] = optionIndex
        return next
      })
    },
    [index],
  )

  const submit = useCallback(async () => {
    if (!paper) return
    setPhase('submitting')
    try {
      const sessionId = await submitPaper(paper, answers)
      void Taro.redirectTo({ url: `/pages/report/index?sessionId=${encodeURIComponent(sessionId)}` })
    } catch (error) {
      console.error('[exam] submit failed', error)
      setPhase('submitError')
    }
  }, [paper, answers])

  const next = useCallback(() => {
    if (!paper || answers[index] === undefined || phase === 'submitting') return
    if (index < paper.questions.length - 1) {
      setIndex(index + 1)
      return
    }
    void submit()
  }, [paper, answers, index, phase, submit])

  const question = paper?.questions[index]
  const chosen = answers[index]
  const isLast = paper ? index === paper.questions.length - 1 : false
  const correctCount = paper ? answers.filter((answer, i) => answer === paper.questions[i].answerIndex).length : 0
  const nextDisabled = chosen === undefined || phase === 'submitting'

  return (
    <View className="flex min-h-screen flex-col bg-[#15110d] px-6 pb-10">
      <CustomNavSpace />
      {phase === 'loading' ? <StateMessage text="考卷分发中…" /> : null}
      {phase === 'error' ? <StateMessage text="考卷没送到" actionText="点此重试" onAction={() => void load()} /> : null}
      {phase !== 'loading' && phase !== 'error' && paper && question ? (
        <View className="flex flex-1 flex-col pt-4">
          <View className="mb-4 flex items-center justify-between">
            <Text className="text-sm text-[#f1e4c3]/70">
              {`第 ${index + 1}/${paper.questions.length} 题 · ${question.categoryLabel}`}
            </Text>
            <Text className="text-sm font-semibold text-[#e0b55a]">{`中 ${correctCount}`}</Text>
          </View>
          <QuestionCard key={question.id} question={question} chosen={chosen} onChoose={choose} />
          <View className="mt-auto pt-8">
            {phase === 'submitError' ? (
              <Text className="mb-3 block text-center text-sm text-[#ff8a7a]">交卷失败，请再点一次</Text>
            ) : null}
            <View className={`rounded-xl py-3 ${nextDisabled ? 'bg-[#e0b55a]/40' : 'bg-[#e0b55a]'}`} onClick={next}>
              <Text className="block text-center text-base font-semibold text-[#2b2118]">
                {phase === 'submitting' ? '阅卷中…' : isLast ? '交卷' : '下一题'}
              </Text>
            </View>
          </View>
        </View>
      ) : null}
    </View>
  )
}
```

### Task 25：成绩单页

**Files:**
- Create: `src/pages/report/index.tsx`

- [ ] **Step 1：写页面**

```tsx
import { View, Text } from '@tarojs/components'
import Taro, { useLoad, useRouter } from '@tarojs/taro'
import { useCallback, useState } from 'react'
import { CustomNavSpace } from '@/components/custom-nav-space'
import { StateMessage } from '@/components/state-message'
import { fetchReport, type SessionReport } from '@/services/quiz'

type Phase = 'loading' | 'error' | 'ready'

export default function ReportPage() {
  const router = useRouter()
  const sessionId = typeof router.params.sessionId === 'string' ? router.params.sessionId : ''
  const [report, setReport] = useState<SessionReport | null>(null)
  const [phase, setPhase] = useState<Phase>('loading')

  const goHome = useCallback(() => {
    void Taro.redirectTo({ url: '/pages/index/index' })
  }, [])

  const load = useCallback(async () => {
    if (!sessionId) {
      goHome()
      return
    }
    setPhase('loading')
    try {
      const next = await fetchReport(sessionId)
      if (!next) {
        goHome()
        return
      }
      setReport(next)
      setPhase('ready')
    } catch (error) {
      console.error('[report] load failed', error)
      setPhase('error')
    }
  }, [sessionId, goHome])

  useLoad(() => {
    void load()
  })

  const retake = () => {
    void Taro.redirectTo({ url: '/pages/exam/index' })
  }

  return (
    <View className="flex min-h-screen flex-col bg-[#15110d] px-6 pb-10">
      <CustomNavSpace />
      {phase === 'loading' ? <StateMessage text="成绩单誊写中…" /> : null}
      {phase === 'error' ? <StateMessage text="成绩单没取到" actionText="点此重试" onAction={() => void load()} /> : null}
      {phase === 'ready' && report ? (
        <View className="flex flex-col pt-4">
          <View className="flex flex-col items-center rounded-xl border border-[#e0b55a]/60 bg-[#e0b55a]/10 px-6 py-6">
            <Text className="block text-sm text-[#e0b55a]">金榜</Text>
            <Text className="mt-2 block font-serif text-5xl font-bold text-[#e0b55a]">{report.title}</Text>
            <Text className="mt-3 block text-base text-[#f1e4c3]">
              {`${report.score}/${report.total} · 盖章 ${report.score} 枚`}
            </Text>
            <Text className="mt-2 block text-sm text-[#f1e4c3]/70">{report.rankText}</Text>
          </View>
          <Text className="mb-3 mt-8 block font-serif text-lg font-bold text-[#f1e4c3]">逐题回顾</Text>
          <View className="flex flex-col gap-4">
            {report.items.map((item, i) => (
              <View
                key={item.question.id}
                className={`rounded-xl bg-[#f1e4c3] p-4 ${item.correct ? '' : 'border-2 border-[#c8322b]'}`}
              >
                <View className="mb-2 flex items-center justify-between">
                  <Text className="text-xs text-[#2b2118]/60">{`第 ${i + 1} 题 · ${item.question.categoryLabel}`}</Text>
                  <Text className={`text-xs font-bold ${item.correct ? 'text-[#2f7d4f]' : 'text-[#c8322b]'}`}>
                    {item.correct ? '答对' : '答错'}
                  </Text>
                </View>
                <Text className="mb-2 block font-serif text-base font-bold leading-6 text-[#2b2118]">
                  {item.question.stem}
                </Text>
                <Text className="block text-sm leading-6 text-[#2b2118]">
                  {`你的答案：${item.question.options[item.chosenIndex] ?? '未作答'}`}
                </Text>
                {!item.correct ? (
                  <Text className="block text-sm leading-6 text-[#c8322b]">
                    {`正确答案：${item.question.options[item.question.answerIndex]}`}
                  </Text>
                ) : null}
                <Text className="mt-2 block text-sm leading-6 text-[#2b2118]/80">{`解析：${item.question.explanation}`}</Text>
                {item.question.funFact ? (
                  <Text className="mt-1 block text-sm leading-6 text-[#2b2118]/80">{`冷知识：${item.question.funFact}`}</Text>
                ) : null}
              </View>
            ))}
          </View>
          <View className="mt-8 rounded-xl bg-[#e0b55a] py-3" onClick={retake}>
            <Text className="block text-center text-base font-semibold text-[#2b2118]">换一组题再考</Text>
          </View>
        </View>
      ) : null}
    </View>
  )
}
```

### Task 26：落地页校验与截图验收

- [ ] **Step 1：push、校验**

```bash
interest-card-cli push --message "实现落地页三个页面" --caller-agent=claude-code --caller-model=claude-opus-5-5 --json
interest-card-cli verify --json
```

`ok: false` 按报错修（常见：`check-routes` 要求前端用到的 `/api/quiz/*` 在服务端存在；Tailwind 不允许的任意值）。

- [ ] **Step 2：截图**

```bash
interest-card-cli browser open --page landing --shot landing
interest-card-cli browser act click --target text:开考 --expect stable --shot exam-q1
```

在考场页答完 10 题（用 `browser run --steps steps.json`），交卷后截成绩单整页：`interest-card-cli browser shot --full --name report-full`。再回卡片验证跳转：`interest-card-cli browser open`，答完 10 题，点「查看成绩单」后截图，确认进入的是同一局成绩单。最后 `browser close`，`browser read console --level error`。

逐张看图：首页、考场（答对 / 答错）、成绩单（称号与卡面一致、错题描边、解析与冷知识）都完整；底部没有页面切换导航条；按钮都有反馈。

- [ ] **Step 3：不过就改，回到 Step 1；同一处 3 轮仍不过就停下告诉创作者**
- [ ] **Step 4：检查点**

```bash
interest-card-cli push --message "落地页截图验收修正" --caller-agent=claude-code --caller-model=claude-opus-5-5 --json
```

---

## M6 素材与外壳

### Task 27：feed-card.json、Schema 与名称简介

**Files:**
- Modify: `feed/custom-card-schema.json`（只同步 `BgmConfig` 字段定义）
- Modify: `feed/feed-card.json`（只改目标字段，保留其他字段）

- [ ] **Step 1：同步 Schema 的 `BgmConfig`**

从 `.agents/skills/douyin-interest-card-generate/templates/taro/feed/custom-card-schema.json` 把 `properties.BgmConfig` 原样复制到 `feed/custom-card-schema.json` 的 `properties` 下，不改其他字段。

- [ ] **Step 2：局部更新 `feed/feed-card.json`**

读取当前文件，用 JSON 解析后只改这些字段，再写回（不要整段覆盖）：

| 字段 | 新值 |
|---|---|
| `PlanName` | `信息流推荐 - 历史常识小考投放计划` |
| `Button` | `进入考场` |
| `RecommendReasonPrefix` | `十题测测` |
| `RecommendReasonSuffix` | `历史常识` |
| `BgmConfig` | `{ "auto_play": true, "landing_behavior": "pause", "bgm_ducking_volume": 0.2 }` |

`CardBackgroundUrl`、`BgMusicUrl`、`PrimaryColor`、`ContentInfoList[0].PageURL` 在 Task 28 拿到平台地址后再改。写后回读确认。

- [ ] **Step 3：保存名称与简介**

```bash
interest-card-cli publish config --name "测测你的历史常识" --summary "10 道中国古代史与趣味冷知识题，答对盖章、答错看解析，测测你能考中秀才、举人还是状元。" --json
```

确认回读的名称和简介一致。

- [ ] **Step 4：push、校验**

```bash
interest-card-cli push --message "更新卡片外壳配置" --caller-agent=claude-code --caller-model=claude-opus-5-5 --json
interest-card-cli verify --json
```

`validate-feed-card` 若只报 `PageURL` 为空，属于预期，Task 28 处理；其他错误按报错修。

### Task 28：一条 reply 交平台生成素材与保存资料

- [ ] **Step 1：读规范**

读 `~/.agents/skills/douyin-interest-card-cli/references/platform-batch.md`、`card-background.md`、`basic-info.md`，以及工程内 `douyin-interest-card-generate/references/opencard/bgm-pe.md`。核对下面配乐说明里的风格名在 `bgm-pe.md` 文末「30 个常用风格速查」里；不在就换成速查表里最接近的风格。

- [ ] **Step 2：发 reply（放后台运行，常要 5–15 分钟；超时不要重发原消息）**

```text
这条消息里有几件互不相关的事，按编号各做一次。它们互不依赖，能同时调用工具就同时调用，不要一件做完再开始下一件。不要读或改项目代码和任何文件（包括 feed/feed-card.json），不要调用 done，不要启动或校验项目。
1. 兴趣卡背景图：按 design skill 的 widget.md「背景图四步」完整执行，第①步按下面的画面描述生成 16:9 横图，只生成一次。画面描述：夜色中的古代贡院号舍，一排排木质考棚向远处延伸，檐下挂着暖黄色灯笼，墨色远山与薄雾，青石板地面泛着微光，整体为墨黑与暖金色调，安静庄重；画面中没有文字、没有人物正脸。
2. 配乐：按下面的配乐说明生成一首纯器乐，不要歌词，曲名用「金榜题名」，只生成一次。配乐说明：Gentle Chinese traditional ambient for a light quiz card, 80 BPM, D major pentatonic. Guzheng plays the lead melody with soft plucked phrases, guqin adds low warm notes, bamboo dizi gives brief airy answers, a warm string pad holds the bed, light wooden hand percussion keeps a laid-back groove. Calm, curious and slightly festive, low to medium energy, never covering voices or sound effects. Warm, clean, airy mix with wide stereo pad. 16 bars, about 48.0 seconds, loop-friendly ending that flows back into the start.
3. 基础信息：用 microapp_get_data_info 读取当前 AppID 的资料；按下面的描述生成一张方形图标，只生成一次，用它的地址作为 appIcon。图标描述：深墨色背景正中一枚朱砂红方形古印章，印面是抽象的回纹图案，不含任何文字，印泥质感、边缘略有斑驳，主体占画面七成，构图简洁，缩小到 200×200 仍清晰可辨。然后用 microapp_save_data_info 保存 appIcon 和下面两项，不要改写内容：
   searchAlias：["历史常识测试","中国历史问答","古代历史小考","历史知识答题","科举答题挑战"]
   searchTag：["测试历史常识","答题考取功名","了解古代冷知识","挑战历史问答","查看答题解析"]
   保存后再读取一次。
4. 分享链接：用获取小程序分享链接工具生成落地页链接，AppId 为 ttabdddd6035adbd8401，Query 为 pages/index/index，ShareChannel 和 Channel 都为 "copy"，返回结果中的 UgUrl。
全部做完后，最后只回复一段 JSON，不要别的说明。某一项失败就在该项写 "error" 和原因，不要编地址，也不要拿别的素材顶替：
{"background":{"url":"https://...","baseColor":"#RRGGBB"},"bgm":{"url":"https://...","title":"..."},"basicInfo":{"appIcon":"https://...","searchAlias":[...],"searchTag":[...]},"pageUrl":"..."}
```

执行：

```bash
interest-card-cli reply "<上面整段文字>" --json
```

- [ ] **Step 3：核对返回并写入**

- `background.url` → `CardBackgroundUrl`，`background.baseColor` → `PrimaryColor`（原样）。
- `bgm.url` → `BgMusicUrl`。
- `pageUrl` → `ContentInfoList[0].PageURL`（`PageIndex` 保持 `pages/index/index`）。
- `basicInfo` 读回值与拟定值逐项一致；只说「已保存」没有读回值不算成功。
- 有失败项：只把失败项按同一模板再合成一条补发一次。配乐仍失败就从 `bgm-catalog.json` 按古风 / 古筝相关的 `summary`、`tags` 选一条兜底，并告诉创作者；背景图、图标、分享链接仍失败就停下告诉创作者。

- [ ] **Step 4：push、校验**

```bash
interest-card-cli push --message "写入背景图配乐与链接" --caller-agent=claude-code --caller-model=claude-opus-5-5 --json
interest-card-cli verify --full --json
```

Expected: `ok: true`。

---

## M7 验收、预览、送审

### Task 29：整卡截图与审美评审

- [ ] **Step 1：截图**

```bash
interest-card-cli browser open --shot card
interest-card-cli browser shot --area face --name face
interest-card-cli browser open --page landing --shot landing
```

加上 Task 20 / 26 的关键状态图（答对、答错、揭榜、成绩单）。检查：宿主标题显示「十题测测历史常识」，底部按钮「进入考场」，背景图与卡面主视觉衔接，按钮在背景上清晰可见。

- [ ] **Step 2：审美评审（子 Agent）**

开一个只做评审的子 Agent，只给它：所有截图的绝对路径、`DESIGN.md` 的「视觉方向」一节、设计文档第 2 节用户流程。不给代码。请它按 7 项（主视觉、主题氛围、背景利用、层次与质感、文字处理、交互反馈、记忆点）各打 1–5 分，每项先写图上证据再给分，并指出最该改的三处。

- [ ] **Step 3：任一项低于 4 分就改，重新截图评审，最多 3 轮**

第 3 轮仍有低于 4 分的项，停下，把评分表和截图交给创作者决定。称号「文字处理」若不过，可在下一轮把称号改成平台生成的书法字图（走 Task 28 同样的 reply 流程）。

- [ ] **Step 4：检查点并把项目链接给创作者**

```bash
interest-card-cli push --message "审美评审修正" --caller-agent=claude-code --caller-model=claude-opus-5-5 --json
interest-card-cli open --print-only --json
```

把 `data.url` 和最后一轮评分表发给创作者。

### Task 30：真机预览与待验证项 7.1

- [ ] **Step 1：生成预览二维码**

```bash
interest-card-cli preview --json
```

把 `data.qrImagePath` 的 PNG 发给创作者（不要只贴链接），写明过期时间 `data.expiresAtText`。请创作者用抖音 App 扫码：在卡面答完一局并点「查看成绩单」；再从宿主底部「进入考场」进落地页答完一局。

- [ ] **Step 2：对比两次交卷的用户标识**

```bash
interest-card-cli logs --json
```

找两行 `[quiz] submit source=card …` 和 `[quiz] submit source=landing …`，比较 `openidTail` / `anonymousTail`：

- 同一字段两边都非 `-` 且相同：7.1 可行，执行 Task 31。
- 不同或为 `-`：7.1 不可行，跳过 Task 31，在设计文档第 7.1 节记录结论（首页保持开考入口）。

- [ ] **Step 3：收集创作者的真机反馈，按反馈修改后重新走 Task 29**

### Task 31（仅 7.1 可行时）：落地页首页恢复最近一局

**Files:**
- Modify: `server/src/quiz/quiz-session.repository.ts`、`quiz.service.ts`、`quiz.controller.ts`
- Modify: `src/services/quiz.ts`、`src/pages/index/index.tsx`

- [ ] **Step 1：repository 增加查询（`LIMIT 1` 写死，不用占位符）**

```ts
  async findLatestByUserKey(userKey: string): Promise<SessionRecord | null> {
    const pool = await getConnection();
    const [rows] = await pool.execute<SessionRow[]>(
      `SELECT ${SESSION_COLUMNS} FROM quiz_session WHERE user_key = ? ORDER BY create_time DESC LIMIT 1`,
      [userKey],
    );
    return rows.length > 0 ? toRecord(rows[0]) : null;
  }
```

- [ ] **Step 2：service 增加方法**

```ts
  async getLatestSessionId(identity: SubmitIdentity): Promise<string | null> {
    const userKey = identity.openid || identity.anonymousOpenid || '';
    if (!userKey) {
      return null;
    }
    const record = await this.repository.findLatestByUserKey(userKey);
    return record ? record.paperId : null;
  }
```

- [ ] **Step 3：controller 增加路由**

```ts
  @Get('latest')
  async getLatest(
    @Headers('x-tt-openid') openid?: string,
    @Headers('x-tt-anonymous-openid') anonymousOpenid?: string,
  ): Promise<{ sessionId: string | null }> {
    return { sessionId: await this.quiz.getLatestSessionId({ openid, anonymousOpenid }) };
  }
```

- [ ] **Step 4：落地页接口与首页**

`src/services/quiz.ts` 追加：

```ts
export async function fetchLatestSessionId(): Promise<string | null> {
  const res = await Network.request({ url: '/api/quiz/latest', method: 'GET' })
  const body = res.data as { sessionId?: string | null } | undefined
  return typeof body?.sessionId === 'string' ? body.sessionId : null
}
```

`src/pages/index/index.tsx`：在组件内加入加载逻辑（导入 `useLoad`、`useState`、`fetchLatestSessionId`），有最近一局就跳成绩单，否则展示原首页；加载期间显示 `StateMessage text="考场开门中…"`：

```tsx
  const [checking, setChecking] = useState(true)

  useLoad(() => {
    fetchLatestSessionId()
      .then((sessionId) => {
        if (sessionId) {
          void Taro.redirectTo({ url: `/pages/report/index?sessionId=${encodeURIComponent(sessionId)}` })
          return
        }
        setChecking(false)
      })
      .catch((error) => {
        console.error('[index] latest lookup failed', error)
        setChecking(false)
      })
  })
```

在返回的 JSX 里，`checking` 为 `true` 时只渲染 `<CustomNavSpace />` 和 `<StateMessage text="考场开门中…" />`。

- [ ] **Step 5：push、verify、真机复测宿主按钮进入时落到成绩单**

```bash
interest-card-cli push --message "首页恢复最近一局" --caller-agent=claude-code --caller-model=claude-opus-5-5 --json
interest-card-cli verify --json
```

### Task 32：提交前检查、征得同意、送审

- [ ] **Step 1：读 `~/.agents/skills/douyin-interest-card-cli/references/publish.md`**
- [ ] **Step 2：提交前检查**

```bash
interest-card-cli push --message "送审前同步" --caller-agent=claude-code --caller-model=claude-opus-5-5 --json
interest-card-cli verify --json
interest-card-cli publish check --json
```

逐项修到 `data.canSubmit` 为 `true`。

- [ ] **Step 3：对照官方审核规则自查**

逐条核对 `.agents/skills/douyin-interest-card-generate/references/microapp/audit-compliance.md`：禁入领域、禁入服务、加载性能、虚假交互、长按、结果客观、命名、素材、音乐、卡面与落地页关联、状态互通。把核对结论列给创作者。

- [ ] **Step 4：征得同意**

把 `data.codeVersion`（如 V24）、名称「测测你的历史常识」、简介、投放场景（推荐流、侧边栏、搜索）告诉创作者，**等创作者明确同意**。

- [ ] **Step 5：提交送审**

```bash
interest-card-cli publish submit --type card --code-version <版本号> --scenes sidebar,feed,search --json
```

把 `data.projectUrl` 和版本号告诉创作者。

- [ ] **Step 6：跟进审核**

`interest-card-cli review status --watch --json`（放后台）。驳回时把 `audit.scenes`、`audit.baseIssues`、`failDetail` 原样转述，按原因修改后回到 Step 2。

- [ ] **Step 7：上线后提醒活动报名**

审核通过、卡片上线后，提醒创作者在 2026-12-18 23:59 前填写活动作品提交问卷：https://bytedance.larkoffice.com/share/base/form/shrcnBc3uGPfcI1JKjVfWMdeeSh 。之后可用 `interest-card-cli data metrics --json` 查看收藏率、分享率是否达到活动门槛（任一 > 0.5% 或收藏 / 分享用户数 > 5000）。
