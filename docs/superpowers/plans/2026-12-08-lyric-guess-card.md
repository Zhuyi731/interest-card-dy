# 「逐字猜歌名」兴趣卡 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 新建并跑通一张抖音兴趣卡「逐字猜歌名」：歌名、歌手、歌词遮成方块，用户逐字猜，猜出歌名即成功；卡面开局，落地页全屏续玩同一局；先用随机汉字测试歌跑通全流程，歌词题库由创作者随后替换。

**Architecture:** 工程由 `interest-card-cli` 管理，代码运行在平台沙箱：`opencard/`（卡面，Taro + Lynx）、`src/`（落地页，Taro + Tailwind）、`server/`（NestJS + MySQL）。歌词只在服务端；纯规则集中在 `server/src/lyrics/lyric-engine.ts`（遮字、开局、猜字、提示、胜负、排名、视图），用 Node 原生 TS 在本地测试。对局状态存 MySQL，每次猜字在事务中锁行更新；卡面通过 `/api/dy_card/data?sessionId=` 读视图，写接口只返回 sessionId。

**Tech Stack:** interest-card-cli（≥0.1.5）、Taro 4 + React 18、Lynx（卡面）、TailwindCSS 4（落地页）、NestJS 11 + Fastify、mysql2、Node 24 `node:test`。

**设计文档：** `docs/superpowers/specs/2026-12-08-lyric-guess-card-design.md`（下称「设计文档」）。**参考实现：** `E:\codes\dy-interest-card\history-quiz`（下称「历史卡」），平台相关写法以它为准。

---

## 0. 执行约定（每个任务都适用）

- **APP_ROOT**：`E:\codes\dy-interest-card\lyric-guess`。除 Task 1 外，命令都在 APP_ROOT 执行，路径都相对 APP_ROOT。
- **会话开始先检查 CLI 版本**：`interest-card-cli upgrade --check --json`；`data.updateAvailable` 为 `true` 时先 `interest-card-cli upgrade --json`，再重新读取 `~/.agents/skills/douyin-interest-card-cli/SKILL.md`。
- **必读 skill**：`douyin-interest-card-cli`（全局）、工程内 `.agents/skills/douyin-interest-card-generate`、`douyin-interest-card-design`、`douyin-interest-card-capability`、`douyin-interest-card-browser`、`douyin-interest-card-optimize`。本计划与 skill 冲突时，以 `douyin-interest-card-cli` 的本地执行规则为准，并把冲突报告给控制者。
- **检查点（代替 git commit）**：目录不是 git 仓库。每个任务结束执行：
  ```bash
  interest-card-cli push --message "<16 字以内中文摘要>" --caller-agent=claude-code --caller-model=claude-opus-5-5 --json
  ```
  确认 `ok: true`。`data.committed` 为 `false` 且有 `data.commitError` 时如实记录，不要重复 push。
- **单元测试命令**（本地执行）：
  ```bash
  node --test --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "server/test/*.test.ts" "opencard/test/*.test.ts"
  ```
- **Node 原生 TS 的语法限制**：被测试直接运行的文件（`server/src/lyrics/lyric-engine.ts`、`server/src/lyrics/bank/songs.ts`、`opencard/src/lib/*.ts`）只能用可擦除语法：不用 `enum`、`namespace`、构造函数参数属性；不写运行时的相对路径 import（`import type` 可以）。
- **禁止事项**：不运行 `pnpm install/dev/verify`、`init.sh` 或沙箱 shell；不改 `scripts/`、`server/scripts/` 下的模板脚本；不编辑 `.dycard/`；不创建 `.env*`；不请求外站；卡面不用 SVG、长按、纵向滚动；**不写任何真实流行歌词**（题库只放随机测试歌）。
- **临时文件**放 `.tmp/`，不要放工程根目录。
- **对创作者的用语**：只说「兴趣卡」「兴趣卡落地页」。
- **送审**：`publish submit` 必须先得到创作者对「版本 + 名称简介」的明确同意，且题库中测试歌为 0。

## 1. 文件结构

| 文件 | 职责 | 动作 |
|---|---|---|
| `server/src/lyrics/lyric-engine.ts` | 类型、常量、遮字、校验、开局揭字、日期轮换、猜字、提示、放弃、视图、排名（纯函数） | 新建 |
| `server/src/lyrics/bank/songs.ts` | 题库 `SONGS`（先放 10 首测试歌） | 新建（脚本生成） |
| `server/src/lyrics/README.md` | 创作者替换题库的说明 | 新建 |
| `server/src/lyrics/lyric.types.ts` | 接口出入参类型 | 新建 |
| `server/src/lyrics/lyric-session.repository.ts` | MySQL 读写（建局、锁行更新、猜出统计） | 新建 |
| `server/src/lyrics/lyric.service.ts` | 编排：今日开局、卡片视图、落地页视图、猜字、提示、放弃、随机 | 新建 |
| `server/src/lyrics/lyric.controller.ts` | `/api/lyric/*` 路由 | 新建 |
| `server/src/lyrics/lyric.module.ts` | Nest 模块 | 新建 |
| `server/src/app.module.ts` | 注册模块，去掉模板示例 | 修改 |
| `server/src/lib/db.ts`、`server/src/logger.middleware.ts` | 换成历史卡已修好的版本 | 替换 |
| `server/src/card-data/card-data.{types,service,controller,module}.ts` | CardData 读接口 | 修改 |
| `server/sql/002_create_lyric_tables.sql` | 建表 | 新建 |
| `server/test/lyric-engine.test.ts` | 纯逻辑测试 | 新建 |
| `server/test/song-bank.test.ts` | 题库校验测试 | 新建 |
| `server/test/generate-test-songs.ts` | 生成测试歌 | 新建 |
| `opencard/card-data/types.ts` | CardData 类型（与服务端同步） | 修改 |
| `opencard/src/lib/guess-input.ts` | 输入取字（与服务端规则一致） | 新建 |
| `opencard/src/lib/board-layout.ts` | 歌词折行、按测量结果算行数 | 新建 |
| `opencard/src/lib/mock-board.ts` | 键盘原型用的静态视图（Task 8 后删除） | 新建 |
| `opencard/test/{guess-input,board-layout}.test.ts` | 卡面纯逻辑测试 | 新建 |
| `opencard/src/services/card-data.ts` | 取卡片数据（支持 sessionId） | 修改 |
| `opencard/src/services/lyric.ts` | 卡面写接口 | 新建 |
| `opencard/src/services/session-store.ts` | 卡片本地保存 sessionId | 新建 |
| `opencard/src/components/{cell-row,guess-bar,board-header,result-panel}.tsx` | 卡面组件 | 新建 |
| `opencard/src/pages/index/index.tsx`、`index.css` | 卡面页面与样式 | 重写 / 修改 |
| `opencard/src/app.css` | 主题 token（追加） | 修改 |
| `DESIGN.md` | 视觉规范 | 新建 |
| `src/services/lyric.ts`、`src/lib/session-store.ts` | 落地页接口与本地存储 | 新建 |
| `src/components/{lyric-board,guess-dock}.tsx` | 落地页组件 | 新建 |
| `src/pages/index/index.tsx`、`src/app.config.ts` | 落地页 | 重写 / 修改 |
| `feed/feed-card.json`、`feed/custom-card-schema.json` | 外壳配置 | 修改 |

---

## M0 新建工程

### Task 1：升级 CLI、新建并拉取工程、改名

在 `E:\codes\dy-interest-card` 执行。

- [ ] **Step 1：升级 CLI**

```bash
interest-card-cli upgrade --check --json
interest-card-cli upgrade --json
```

确认 `ok: true`、`data.updatedCli` 为 `true`（已是最新则跳过第二条），然后重新读取 `~/.agents/skills/douyin-interest-card-cli/SKILL.md`，若「新建一张卡」流程与本任务不同，以 skill 为准。

- [ ] **Step 2：新建空工程并拉取**

```bash
interest-card-cli create --blank --json
interest-card-cli pull <data.projectId> lyric-guess --caller-agent=claude-code --caller-model=claude-opus-5-5 --json
```

确认 `create` 返回 `data.status` 为 `seeded`，把 `projectId` 记下来。

- [ ] **Step 3：改名**（在 APP_ROOT）

```bash
interest-card-cli rename --name "逐字猜歌名" --json
```

- [ ] **Step 4：读工程结构，核对与历史卡一致**

列出 `server/src`、`server/src/card-data`、`opencard/src`、`src`、`feed`。与历史卡对比（历史卡的模板版本较旧），把差异记在 `.tmp/template-diff.md`，后续任务涉及的文件若与本计划不符，以实际模板为准并报告控制者。

- [ ] **Step 5：替换两个模板文件为历史卡修好的版本**

把历史卡的 `server/src/lib/db.ts`（单次初始化、失败时关闭连接池，不再等待 2 分钟）和 `server/src/logger.middleware.ts`（日志只打印用户标识末 6 位）整文件复制到新工程同路径。复制前先 diff：若新模板这两个文件已有同等修复，保留新模板。

- [ ] **Step 6：push**

```bash
interest-card-cli push --message "新建工程并替换模板" --caller-agent=claude-code --caller-model=claude-opus-5-5 --json
```

### Task 2：开通数据库并做只读预检（交平台 Agent，放后台）

**Files:** Create `.tmp/database-preflight.md`

- [ ] **Step 1：发 reply（常要 5–15 分钟；本地超时不要重发原消息）**

```bash
interest-card-cli reply "只处理数据库，不要读或改任何文件，不要调用 done，不要启动或校验项目。1. 为当前项目开通 MySQL 数据库资源（已开通就跳过），库名 myapp。2. 用项目数据库只读 SQL 查询工具分别对 DEV 和 PROD 执行只读预检：SHOW TABLES FROM \`myapp\`；如果存在 lyric_session 或 lyric_solve_stats，再对它们执行 SHOW CREATE TABLE。3. 最后只回复一段 JSON，不要别的说明：{\"provisioned\":true,\"dev\":{\"tables\":[],\"createTables\":{}},\"prod\":{\"tables\":[],\"createTables\":{}}}。某一项失败就写 \"error\" 和原因，不要编结果。" --json
```

超时后几分钟再发：「不要重做任何事，也不要调用工具，只把上一条消息里每一项的结果按约定的 JSON 列出来，没做完的项写 "error"。」

- [ ] **Step 2：把结果写进 `.tmp/database-preflight.md`**（格式同历史卡的同名文件）。PROD 实例在首次发布前不存在属于预期。
- [ ] **Step 3：DEV 成功且两张表不存在 → 继续；已有同名表且结构不同 → 停下报告控制者。**

---

## M1 后端纯逻辑（TDD）

### Task 3：`lyric-engine.ts` 与单元测试

**Files:**
- Create: `server/src/lyrics/lyric-engine.ts`
- Test: `server/test/lyric-engine.test.ts`

- [ ] **Step 1：写失败的测试 `server/test/lyric-engine.test.ts`**

```ts
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  GameOverError,
  HINTS_PER_GAME,
  LyricInputError,
  applyGuess,
  applyHint,
  beijingDateKey,
  buildBoard,
  computeRank,
  dateLabel,
  dayNumber,
  extractGuessChars,
  giveUp,
  isMaskable,
  parseSong,
  pickDailySong,
  pickInitialChars,
  pickRandomSong,
  puzzleKey,
  rankText,
  seededRandom,
  solvedCountText,
  validateSongs,
} from '../src/lyrics/lyric-engine.ts';
import type { BoardView, GameState, Song } from '../src/lyrics/lyric-engine.ts';

// 测试用的自编歌词，不是任何真实歌曲。
const SONG: Song = {
  id: 'fixture-01',
  title: '月光海',
  artist: '林小舟',
  lyrics: `海边的风吹过，
月光落在我的窗。

我们一起走过长长的路，
你说明天会更好。
Hello 海，Hello 月光！`,
};
const SINGLES = '边风吹落在窗们一起走路你说明天会更好';

function startState(initialChars: string[] = []): GameState {
  return { song: parseSong(SONG), initialChars, actions: [], status: 'playing' };
}
const META = { sessionId: 's-1', mode: 'daily' as const, dateKey: '2026-12-08', rank: null };

function errorsOf(patch: Partial<Song>): string {
  return validateSongs([{ ...SONG, ...patch }]).join('；');
}

describe('遮字与解析', () => {
  test('汉字、字母、数字可遮，标点和空格不可遮', () => {
    for (const ch of ['我', 'a', 'Z', '7', '𠀀']) assert.equal(isMaskable(ch), true, ch);
    for (const ch of ['，', '。', ' ', '!', '…', '-', '']) assert.equal(isMaskable(ch), false, ch);
  });

  test('parseSong 去掉首尾空白和空行', () => {
    const parsed = parseSong({ ...SONG, title: ' 月光海 ', lyrics: '  第一行  \n\n第二行\r\n  ' });
    assert.equal(parsed.title, '月光海');
    assert.deepEqual(parsed.lines, ['第一行', '第二行']);
  });
});

describe('validateSongs', () => {
  test('合法题库没有错误', () => {
    assert.deepEqual(validateSongs([SONG]), []);
  });
  test('空题库报错', () => {
    assert.deepEqual(validateSongs([]), ['题库为空']);
  });
  test('id 重复、格式错误', () => {
    assert.match(validateSongs([SONG, SONG]).join('；'), /id 重复/);
    assert.match(errorsOf({ id: 'Song 1' }), /id 只能用/);
  });
  test('歌名、歌手至少 1 个可遮字符', () => {
    assert.match(errorsOf({ title: '！！' }), /歌名/);
    assert.match(errorsOf({ artist: '' }), /歌手/);
  });
  test('歌词行数、可遮字数、单行长度', () => {
    assert.match(errorsOf({ lyrics: '一二三四五六七\n一二三四五六七\n一二三四五六七' }), /至少 4 行/);
    assert.match(errorsOf({ lyrics: 'a\nb\nc\nd' }), /可遮字符至少 20 个/);
    assert.match(errorsOf({ lyrics: `${SONG.lyrics}\n${'长'.repeat(61)}` }), /超过 60 个字符/);
  });
});

describe('开局揭字', () => {
  test('揭 2–6 个不重复的字，不含歌名和歌手的字，优先只出现一次的字', () => {
    for (let i = 0; i < 50; i += 1) {
      const chars = pickInitialChars(parseSong(SONG), seededRandom(`seed-${i}`));
      assert.ok(chars.length >= 2 && chars.length <= 6, `长度 ${chars.length}`);
      assert.equal(new Set(chars).size, chars.length);
      for (const ch of chars) assert.ok(SINGLES.includes(ch), `${ch} 不是只出现一次的字`);
    }
  });
  test('同一种子结果相同', () => {
    const song = parseSong(SONG);
    assert.deepEqual(
      pickInitialChars(song, seededRandom('2026-12-08:fixture-01')),
      pickInitialChars(song, seededRandom('2026-12-08:fixture-01')),
    );
  });
  test('只出现一次的字不够时，按出现次数从少到多补足', () => {
    const song = { id: 'x', title: '甲', artist: '乙', lines: ['丙丙丁丁', '丙丁戊戊', '戊己己己', '庚庚庚辛'] };
    assert.deepEqual(pickInitialChars(song, () => 0.99), ['辛', '丙', '丁', '戊', '己', '庚']);
  });
});

describe('日期与轮换', () => {
  test('按北京时间取日期', () => {
    assert.equal(beijingDateKey(new Date('2026-12-07T16:30:00Z')), '2026-12-08');
    assert.equal(beijingDateKey(new Date('2026-12-07T15:59:59Z')), '2026-12-07');
    assert.equal(dateLabel('2026-12-08'), '12/08');
  });
  test('dayNumber 与非法日期', () => {
    assert.equal(dayNumber('1970-01-02'), 1);
    assert.throws(() => dayNumber('bad'), RangeError);
  });
  test('每日一首按天轮换并循环', () => {
    const songs = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
    assert.equal(pickDailySong(songs, '1970-01-01').id, 'a');
    assert.equal(pickDailySong(songs, '1970-01-02').id, 'b');
    assert.equal(pickDailySong(songs, '1970-01-04').id, 'a');
  });
  test('随机一首排除今日歌曲；只有一首时返回它', () => {
    const songs = [{ id: 'a' }, { id: 'b' }];
    for (const r of [0, 0.5, 0.99]) assert.equal(pickRandomSong(songs, 'a', () => r).id, 'b');
    assert.equal(pickRandomSong([{ id: 'a' }], 'a', () => 0.5).id, 'a');
  });
});

describe('extractGuessChars', () => {
  test('去重、字母转小写、跳过标点和已知字', () => {
    assert.deepEqual(extractGuessChars('Hh风，风海！', new Set(['海'])), ['h', '风']);
    assert.deepEqual(extractGuessChars('，。', new Set()), []);
  });
  test('空输入或超过 10 个字报错', () => {
    assert.throws(() => extractGuessChars('  ', new Set()), LyricInputError);
    assert.throws(() => extractGuessChars('一二三四五六七八九十百', new Set()), /最多猜 10 个字/);
  });
});

describe('applyGuess', () => {
  test('猜中、猜错的字都记进同一次', () => {
    const state = applyGuess(startState(), '风雪');
    assert.deepEqual(state.actions, [{ type: 'guess', chars: ['风', '雪'] }]);
    assert.equal(state.status, 'playing');
  });
  test('没有新字时报错，开局字也算已知', () => {
    const state = applyGuess(startState(), '风');
    assert.throws(() => applyGuess(state, '风！'), (e: unknown) => e instanceof LyricInputError && e.message === '这些字都猜过了');
    assert.throws(() => applyGuess(startState(['边']), '边'), LyricInputError);
  });
  test('歌名全部揭开即猜出', () => {
    const half = applyGuess(startState(), '月光');
    assert.equal(half.status, 'playing');
    assert.equal(applyGuess(half, '海').status, 'solved');
  });
  test('直接输入歌名一次猜出', () => {
    const state = applyGuess(startState(), '月光海');
    assert.equal(state.status, 'solved');
    assert.equal(state.actions.length, 1);
  });
  test('结束后不能再猜', () => {
    assert.throws(() => applyGuess(applyGuess(startState(), '月光海'), '风'), GameOverError);
  });
});

describe('applyHint', () => {
  test('揭开一个不在歌名里的歌词字，记一次', () => {
    const state = applyHint(startState(), () => 0);
    assert.equal(state.actions.length, 1);
    assert.equal(state.actions[0].type, 'hint');
    assert.equal(state.actions[0].chars.length, 1);
    assert.ok(!'月光海'.includes(state.actions[0].chars[0]));
  });
  test(`每局最多 ${HINTS_PER_GAME} 次`, () => {
    let state = startState();
    for (let i = 0; i < HINTS_PER_GAME; i += 1) state = applyHint(state, () => 0.5);
    assert.throws(() => applyHint(state, () => 0.5), /提示已经用完了/);
  });
  test('没有可提示的字时报错', () => {
    const state: GameState = {
      song: { id: 'x', title: '月光', artist: '甲', lines: ['月光月光', '光月'] },
      initialChars: [],
      actions: [],
      status: 'playing',
    };
    assert.throws(() => applyHint(state, () => 0), /没有可以提示的字了/);
  });
});

describe('giveUp', () => {
  test('放弃后状态为 given_up，不能再操作', () => {
    const state = giveUp(startState());
    assert.equal(state.status, 'given_up');
    assert.throws(() => applyGuess(state, '风'), GameOverError);
    assert.throws(() => giveUp(state), GameOverError);
  });
});

describe('buildBoard', () => {
  test('进行中：未知字遮住、标点原样、已知字揭开、最近一次标 fresh', () => {
    const board = buildBoard(applyGuess(startState(['边']), '风'), META);
    assert.deepEqual(board.lines[0], { role: 'title', cells: [{ t: 'h' }, { t: 'h' }, { t: 'h' }] });
    assert.deepEqual(board.lines[2].cells, [
      { t: 'h' },
      { t: 'c', ch: '边' },
      { t: 'h' },
      { t: 'c', ch: '风', fresh: true },
      { t: 'h' },
      { t: 'h' },
      { t: 'p', ch: '，' },
    ]);
    assert.equal(board.status, 'playing');
    assert.equal(board.result, null);
    assert.equal(board.dateLabel, '12/08');
  });
  test('lastGuess、wrongChars、次数与揭开计数', () => {
    const board = buildBoard(applyGuess(applyGuess(startState(), '雪'), '的l'), META);
    assert.deepEqual(board.lastGuess, { hits: [{ ch: '的', count: 3 }, { ch: 'l', count: 4 }], misses: [] });
    assert.deepEqual(board.wrongChars, ['雪']);
    assert.equal(board.guessCount, 2);
    assert.equal(board.revealedCount, 7);
    assert.equal(board.totalCount, 43);
    assert.deepEqual([...board.knownChars].sort(), ['l', '的', '雪'].sort());
  });
  test('字母揭开后保留原大小写', () => {
    const board = buildBoard(applyGuess(startState(), 'h'), META);
    assert.deepEqual(board.lines[6].cells[0], { t: 'c', ch: 'H', fresh: true });
  });
  test('猜出后整首揭开并给出排名文案', () => {
    const board: BoardView = buildBoard(applyGuess(startState(), '月光海'), { ...META, rank: { type: 'ordinal', value: 3 } });
    assert.ok(board.lines.every((line) => line.cells.every((cell) => cell.t !== 'h')));
    assert.equal(board.revealedCount, board.totalCount);
    assert.deepEqual(board.result, { title: '月光海', artist: '林小舟', guessCount: 1, rankText: '你是今天第 3 个猜出的' });
    assert.equal(board.canHint, false);
  });
  test('放弃后整首揭开，没有排名文案和 fresh', () => {
    const board = buildBoard(giveUp(applyGuess(startState(), '风')), META);
    assert.equal(board.result?.rankText, '');
    assert.ok(board.lines.every((line) => line.cells.every((cell) => cell.t !== 'h' && !(cell.t === 'c' && cell.fresh))));
  });
  test('提示用完后 hintsLeft 为 0、canHint 为 false；随机模式没有日期', () => {
    let state = startState();
    for (let i = 0; i < HINTS_PER_GAME; i += 1) state = applyHint(state, () => 0);
    const board = buildBoard(state, { ...META, mode: 'random', dateKey: '' });
    assert.equal(board.hintsLeft, 0);
    assert.equal(board.canHint, false);
    assert.equal(board.dateLabel, '');
  });
});

describe('排名与文案', () => {
  test('样本不足 30 时给序号', () => {
    assert.deepEqual(computeRank([], 5), { type: 'ordinal', value: 1 });
    assert.deepEqual(computeRank([{ guessCount: 4, cnt: 28 }], 5), { type: 'ordinal', value: 29 });
  });
  test('样本满 30 时给百分比：猜测次数严格多于本局的占比', () => {
    const counts = [{ guessCount: 3, cnt: 10 }, { guessCount: 8, cnt: 19 }];
    assert.deepEqual(computeRank(counts, 5), { type: 'percentile', value: 65 });
  });
  test('非法输入抛 RangeError', () => {
    assert.throws(() => computeRank([{ guessCount: 3, cnt: -1 }], 5), RangeError);
    assert.throws(() => computeRank([{ guessCount: 1.5, cnt: 1 }], 5), RangeError);
    assert.throws(() => computeRank([], 0), RangeError);
  });
  test('文案按模式区分', () => {
    assert.equal(rankText({ type: 'ordinal', value: 3 }, 'daily'), '你是今天第 3 个猜出的');
    assert.equal(rankText({ type: 'ordinal', value: 3 }, 'random'), '你是第 3 个猜出这首歌的');
    assert.equal(rankText({ type: 'percentile', value: 65 }, 'daily'), '超过了 65% 的猜歌人');
    assert.equal(solvedCountText(12, 'daily'), '今日已有 12 人猜出');
    assert.equal(solvedCountText(12, 'random'), '这首歌已被 12 人猜出');
  });
  test('统计口径', () => {
    assert.equal(puzzleKey('daily', '2026-12-08', 'x'), 'daily:2026-12-08');
    assert.equal(puzzleKey('random', '', 'song-1'), 'song:song-1');
  });
});
```

- [ ] **Step 2：运行确认失败**

Run: `node --test --disable-warning=MODULE_TYPELESS_PACKAGE_JSON server/test/lyric-engine.test.ts`
Expected: FAIL（找不到模块 `lyric-engine.ts`）。

- [ ] **Step 3：实现 `server/src/lyrics/lyric-engine.ts`**

```ts
/** 逐字猜歌名的纯规则。被 Node 原生 TS 直接测试，只用可擦除语法，不写运行时相对 import。 */

export type Mode = 'daily' | 'random';
export type Status = 'playing' | 'solved' | 'given_up';
export type ActionType = 'guess' | 'hint';

export interface Song {
  id: string;
  title: string;
  artist: string;
  lyrics: string;
}

export interface ParsedSong {
  id: string;
  title: string;
  artist: string;
  lines: string[];
}

export interface Action {
  type: ActionType;
  chars: string[];
}

export interface GameState {
  song: ParsedSong;
  initialChars: string[];
  actions: Action[];
  status: Status;
}

export interface RankInfo {
  type: 'ordinal' | 'percentile';
  value: number;
}

export interface StatCount {
  guessCount: number;
  cnt: number;
}

export type Cell = { t: 'h' } | { t: 'c'; ch: string; fresh?: boolean } | { t: 'p'; ch: string };

export interface BoardLine {
  role: 'title' | 'artist' | 'lyric';
  cells: Cell[];
}

export interface LastGuess {
  hits: { ch: string; count: number }[];
  misses: string[];
}

export interface BoardResult {
  title: string;
  artist: string;
  guessCount: number;
  rankText: string;
}

export interface BoardView {
  sessionId: string | null;
  mode: Mode;
  dateLabel: string;
  status: Status;
  lines: BoardLine[];
  guessCount: number;
  hintsLeft: number;
  canHint: boolean;
  wrongChars: string[];
  knownChars: string[];
  revealedCount: number;
  totalCount: number;
  lastGuess: LastGuess | null;
  result: BoardResult | null;
}

export interface BoardMeta {
  sessionId: string | null;
  mode: Mode;
  dateKey: string;
  rank: RankInfo | null;
}

export const MAX_GUESS_CHARS = 10;
export const HINTS_PER_GAME = 3;
export const INITIAL_REVEAL_MIN = 2;
export const INITIAL_REVEAL_MAX = 6;
export const RANK_MIN_SAMPLE = 30;
export const LYRIC_LINE_MAX = 60;
export const MIN_LYRIC_LINES = 4;
export const MIN_LYRIC_MASKABLE = 20;
export const SONG_ID_PATTERN = /^[a-z0-9-]{1,32}$/;
export const TEST_SONG_PREFIX = 'test-';

const BEIJING_OFFSET_MS = 8 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

export class LyricInputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'LyricInputError';
  }
}

export class GameOverError extends Error {
  constructor(message = '这一局已经结束') {
    super(message);
    this.name = 'GameOverError';
  }
}

/** 汉字（含扩展区与兼容区）、拉丁字母、数字可遮。卡面 guess-input.ts 用同一套区间。 */
export function isMaskable(ch: string): boolean {
  if (Array.from(ch).length !== 1) return false;
  const code = ch.codePointAt(0) ?? 0;
  return (
    (code >= 0x30 && code <= 0x39) ||
    (code >= 0x41 && code <= 0x5a) ||
    (code >= 0x61 && code <= 0x7a) ||
    (code >= 0x3400 && code <= 0x4dbf) ||
    (code >= 0x4e00 && code <= 0x9fff) ||
    (code >= 0xf900 && code <= 0xfaff) ||
    (code >= 0x20000 && code <= 0x2ebef)
  );
}

export function normalizeChar(ch: string): string {
  return ch.toLowerCase();
}

function maskableSet(text: string): Set<string> {
  const set = new Set<string>();
  for (const ch of Array.from(text)) {
    if (isMaskable(ch)) set.add(normalizeChar(ch));
  }
  return set;
}

function countInto(counts: Map<string, number>, text: string): void {
  for (const ch of Array.from(text)) {
    if (!isMaskable(ch)) continue;
    const key = normalizeChar(ch);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
}

/** 歌词中各字的出现次数，插入顺序即首次出现顺序。 */
function lyricCounts(song: ParsedSong): Map<string, number> {
  const counts = new Map<string, number>();
  for (const line of song.lines) countInto(counts, line);
  return counts;
}

/** 歌名、歌手、歌词中各字的出现次数。 */
function songCounts(song: ParsedSong): Map<string, number> {
  const counts = new Map<string, number>();
  countInto(counts, song.title);
  countInto(counts, song.artist);
  for (const line of song.lines) countInto(counts, line);
  return counts;
}

export function parseSong(song: Song): ParsedSong {
  return {
    id: song.id,
    title: song.title.trim(),
    artist: song.artist.trim(),
    lines: song.lyrics
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line.length > 0),
  };
}

export function validateSongs(songs: readonly Song[]): string[] {
  if (songs.length === 0) return ['题库为空'];
  const errors: string[] = [];
  const seen = new Set<string>();
  for (const song of songs) {
    const id = typeof song.id === 'string' ? song.id : '';
    const label = `歌曲 ${id.slice(0, 40) || '(无 id)'}`;
    if (!SONG_ID_PATTERN.test(id)) {
      errors.push(`${label}：id 只能用小写字母、数字和连字符，长度 1-32`);
    } else if (seen.has(id)) {
      errors.push(`${label}：id 重复`);
    }
    seen.add(id);
    const title = typeof song.title === 'string' ? song.title : '';
    const artist = typeof song.artist === 'string' ? song.artist : '';
    if (maskableSet(title).size === 0) errors.push(`${label}：歌名至少要有 1 个可遮字符`);
    if (maskableSet(artist).size === 0) errors.push(`${label}：歌手至少要有 1 个可遮字符`);
    if (typeof song.lyrics !== 'string') {
      errors.push(`${label}：缺少歌词`);
      continue;
    }
    const parsed = parseSong({ id, title, artist, lyrics: song.lyrics });
    if (parsed.lines.length < MIN_LYRIC_LINES) errors.push(`${label}：歌词至少 ${MIN_LYRIC_LINES} 行`);
    let maskable = 0;
    parsed.lines.forEach((line, index) => {
      const chars = Array.from(line);
      maskable += chars.filter(isMaskable).length;
      if (chars.length > LYRIC_LINE_MAX) errors.push(`${label}：第 ${index + 1} 行超过 ${LYRIC_LINE_MAX} 个字符`);
    });
    if (maskable < MIN_LYRIC_MASKABLE) errors.push(`${label}：歌词可遮字符至少 ${MIN_LYRIC_MASKABLE} 个`);
  }
  return errors;
}

/** FNV-1a 散列做种子的 mulberry32 伪随机数，返回 [0, 1)。 */
export function seededRandom(seed: string): () => number {
  let hash = 2166136261;
  for (const ch of seed) {
    hash ^= ch.codePointAt(0) ?? 0;
    hash = Math.imul(hash, 16777619);
  }
  let state = hash >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle<T>(items: T[], random: () => number): T[] {
  const out = items.slice();
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    const tmp = out[i];
    out[i] = out[j];
    out[j] = tmp;
  }
  return out;
}

/** 开局揭字：k 个（2–6）只在歌词出现一次、且不在歌名歌手中的字；不足时按出现次数从少到多补。 */
export function pickInitialChars(song: ParsedSong, random: () => number): string[] {
  const k = INITIAL_REVEAL_MIN + Math.floor(random() * (INITIAL_REVEAL_MAX - INITIAL_REVEAL_MIN + 1));
  const excluded = new Set([...maskableSet(song.title), ...maskableSet(song.artist)]);
  const candidates = [...lyricCounts(song).entries()].filter(([ch]) => !excluded.has(ch));
  const singles = shuffle(
    candidates.filter(([, count]) => count === 1).map(([ch]) => ch),
    random,
  );
  const picked = singles.slice(0, k);
  if (picked.length < k) {
    const rest = candidates
      .filter(([, count]) => count > 1)
      .sort((a, b) => a[1] - b[1])
      .map(([ch]) => ch);
    picked.push(...rest.slice(0, k - picked.length));
  }
  return picked;
}

export function beijingDateKey(now: Date): string {
  return new Date(now.getTime() + BEIJING_OFFSET_MS).toISOString().slice(0, 10);
}

export function dayNumber(dateKey: string): number {
  const ms = Date.parse(`${dateKey}T00:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey) || Number.isNaN(ms)) {
    throw new RangeError(`日期格式错误：${dateKey}`);
  }
  return Math.floor(ms / DAY_MS);
}

export function dateLabel(dateKey: string): string {
  return `${dateKey.slice(5, 7)}/${dateKey.slice(8, 10)}`;
}

/** sortedSongs 须已按 id 排序。 */
export function pickDailySong<T extends { id: string }>(sortedSongs: readonly T[], dateKey: string): T {
  if (sortedSongs.length === 0) throw new RangeError('题库为空');
  const n = sortedSongs.length;
  return sortedSongs[((dayNumber(dateKey) % n) + n) % n];
}

export function pickRandomSong<T extends { id: string }>(songs: readonly T[], excludeId: string, random: () => number): T {
  if (songs.length === 0) throw new RangeError('题库为空');
  const pool = songs.length > 1 ? songs.filter((song) => song.id !== excludeId) : songs;
  return pool[Math.min(pool.length - 1, Math.floor(random() * pool.length))];
}

export function knownChars(state: GameState): Set<string> {
  const set = new Set(state.initialChars);
  for (const action of state.actions) {
    for (const ch of action.chars) set.add(ch);
  }
  return set;
}

/** 取出输入里的新字：可遮、转小写、去重、去掉已知字。输入为空或超过 10 个字符时报错。 */
export function extractGuessChars(text: string, known: ReadonlySet<string>): string[] {
  const raw = Array.from(typeof text === 'string' ? text.trim() : '');
  if (raw.length === 0) throw new LyricInputError('请输入要猜的字');
  if (raw.length > MAX_GUESS_CHARS) throw new LyricInputError(`一次最多猜 ${MAX_GUESS_CHARS} 个字`);
  const out: string[] = [];
  for (const ch of raw) {
    if (!isMaskable(ch)) continue;
    const key = normalizeChar(ch);
    if (known.has(key) || out.includes(key)) continue;
    out.push(key);
  }
  return out;
}

export function isTitleSolved(song: ParsedSong, known: ReadonlySet<string>): boolean {
  return [...maskableSet(song.title)].every((ch) => known.has(ch));
}

function assertPlaying(state: GameState): void {
  if (state.status !== 'playing') throw new GameOverError();
}

function settle(state: GameState): GameState {
  return isTitleSolved(state.song, knownChars(state)) ? { ...state, status: 'solved' } : state;
}

export function applyGuess(state: GameState, text: string): GameState {
  assertPlaying(state);
  const fresh = extractGuessChars(text, knownChars(state));
  if (fresh.length === 0) throw new LyricInputError('这些字都猜过了');
  return settle({ ...state, actions: [...state.actions, { type: 'guess', chars: fresh }] });
}

export function hintsUsed(state: GameState): number {
  return state.actions.filter((action) => action.type === 'hint').length;
}

export function hintCandidates(state: GameState): string[] {
  const known = knownChars(state);
  const title = maskableSet(state.song.title);
  return [...lyricCounts(state.song).keys()].filter((ch) => !known.has(ch) && !title.has(ch));
}

export function applyHint(state: GameState, random: () => number): GameState {
  assertPlaying(state);
  if (hintsUsed(state) >= HINTS_PER_GAME) throw new LyricInputError('提示已经用完了');
  const candidates = hintCandidates(state);
  if (candidates.length === 0) throw new LyricInputError('没有可以提示的字了');
  const ch = candidates[Math.min(candidates.length - 1, Math.floor(random() * candidates.length))];
  return settle({ ...state, actions: [...state.actions, { type: 'hint', chars: [ch] }] });
}

export function giveUp(state: GameState): GameState {
  assertPlaying(state);
  return { ...state, status: 'given_up' };
}

export function puzzleKey(mode: Mode, puzzleDate: string, songId: string): string {
  return mode === 'daily' ? `daily:${puzzleDate}` : `song:${songId}`;
}

/** countsBefore 为本局计入之前的分布。N < 30 给序号；否则给「猜测次数严格多于本局」的百分比。 */
export function computeRank(countsBefore: readonly StatCount[], guessCount: number): RankInfo {
  if (!Number.isInteger(guessCount) || guessCount < 1) throw new RangeError(`猜测次数不合法：${guessCount}`);
  let before = 0;
  let worse = 0;
  for (const row of countsBefore) {
    if (!Number.isInteger(row.guessCount) || row.guessCount < 1 || !Number.isInteger(row.cnt) || row.cnt < 0) {
      throw new RangeError('猜出分布数据不合法');
    }
    before += row.cnt;
    if (row.guessCount > guessCount) worse += row.cnt;
  }
  const n = before + 1;
  if (n < RANK_MIN_SAMPLE) return { type: 'ordinal', value: n };
  return { type: 'percentile', value: Math.floor((worse / (n - 1)) * 100) };
}

export function rankText(rank: RankInfo, mode: Mode): string {
  if (rank.type === 'percentile') return `超过了 ${rank.value}% 的猜歌人`;
  return mode === 'daily' ? `你是今天第 ${rank.value} 个猜出的` : `你是第 ${rank.value} 个猜出这首歌的`;
}

export function solvedCountText(count: number, mode: Mode): string {
  return mode === 'daily' ? `今日已有 ${count} 人猜出` : `这首歌已被 ${count} 人猜出`;
}

export function buildBoard(state: GameState, meta: BoardMeta): BoardView {
  const { song } = state;
  const finished = state.status !== 'playing';
  const known = knownChars(state);
  const last = state.actions.length > 0 ? state.actions[state.actions.length - 1] : null;
  const fresh = new Set(state.status === 'given_up' || !last ? [] : last.chars);
  const toCells = (text: string): Cell[] =>
    Array.from(text).map((ch): Cell => {
      if (!isMaskable(ch)) return { t: 'p', ch };
      const key = normalizeChar(ch);
      if (!finished && !known.has(key)) return { t: 'h' };
      return fresh.has(key) ? { t: 'c', ch, fresh: true } : { t: 'c', ch };
    });
  const lines: BoardLine[] = [
    { role: 'title', cells: toCells(song.title) },
    { role: 'artist', cells: toCells(song.artist) },
    ...song.lines.map((line): BoardLine => ({ role: 'lyric', cells: toCells(line) })),
  ];
  let revealedCount = 0;
  let totalCount = 0;
  for (const line of lines) {
    if (line.role !== 'lyric') continue;
    for (const cell of line.cells) {
      if (cell.t === 'p') continue;
      totalCount += 1;
      if (cell.t === 'c') revealedCount += 1;
    }
  }
  const counts = songCounts(song);
  const wrongChars: string[] = [];
  for (const action of state.actions) {
    for (const ch of action.chars) {
      if (!counts.has(ch)) wrongChars.push(ch);
    }
  }
  const lastGuess: LastGuess | null = last
    ? {
        hits: last.chars.filter((ch) => counts.has(ch)).map((ch) => ({ ch, count: counts.get(ch) ?? 0 })),
        misses: last.chars.filter((ch) => !counts.has(ch)),
      }
    : null;
  const hintsLeft = Math.max(0, HINTS_PER_GAME - hintsUsed(state));
  return {
    sessionId: meta.sessionId,
    mode: meta.mode,
    dateLabel: meta.mode === 'daily' && meta.dateKey ? dateLabel(meta.dateKey) : '',
    status: state.status,
    lines,
    guessCount: state.actions.length,
    hintsLeft,
    canHint: !finished && hintsLeft > 0 && hintCandidates(state).length > 0,
    wrongChars,
    knownChars: [...known],
    revealedCount,
    totalCount,
    lastGuess,
    result: finished
      ? {
          title: song.title,
          artist: song.artist,
          guessCount: state.actions.length,
          rankText: state.status === 'solved' && meta.rank ? rankText(meta.rank, meta.mode) : '',
        }
      : null,
  };
}
```

- [ ] **Step 4：运行确认通过**

Run: `node --test --disable-warning=MODULE_TYPELESS_PACKAGE_JSON server/test/lyric-engine.test.ts`
Expected: 全部 PASS。失败时先核对测试里的计数注释（歌词可遮字符 6+7+10+7+13=43；「的」3 处；「l」4 处），不要为了让测试通过而改测试的期望值，除非确认是测试本身算错并报告控制者。

- [ ] **Step 5：push**

```bash
interest-card-cli push --message "新增猜歌规则引擎" --caller-agent=claude-code --caller-model=claude-opus-5-5 --json
```

### Task 4：测试歌生成脚本、题库文件、题库测试与说明

**Files:**
- Create: `server/test/generate-test-songs.ts`
- Create: `server/src/lyrics/bank/songs.ts`（由脚本生成）
- Create: `server/test/song-bank.test.ts`
- Create: `server/src/lyrics/README.md`

- [ ] **Step 1：写生成脚本 `server/test/generate-test-songs.ts`**

```ts
/** 生成随机汉字测试歌。用法：node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON server/test/generate-test-songs.ts > server/src/lyrics/bank/songs.ts */
import { seededRandom } from '../src/lyrics/lyric-engine.ts';

const POOL = Array.from(
  '春夏秋冬风花雪月山水云天星光海河湖雨雾晴阳晨夜梦心爱念想忘等走来去回望听看说笑哭唱跳飞跑停留远近高低深浅长短新旧早晚明暗冷暖甜苦轻重快慢小大多少白黑红蓝绿黄金银城街路桥门窗灯火车站船岛林树叶草鸟鱼猫狗歌琴鼓舞诗书信纸笔画影声音时光年岁日子今朝昨天明后前方里外左右东西南北上下你我他她们的了着过在是有和也都还又就再才只很最更一二三两千万',
);
const ENDINGS = ['', '', '', '，', '。', '？', '！'];

function pick<T>(random: () => number, items: readonly T[]): T {
  return items[Math.floor(random() * items.length)];
}

function word(random: () => number, min: number, max: number): string {
  const length = min + Math.floor(random() * (max - min + 1));
  let out = '';
  for (let i = 0; i < length; i += 1) out += pick(random, POOL);
  return out;
}

function lines(random: () => number, min: number, max: number): string[] {
  const count = min + Math.floor(random() * (max - min + 1));
  return Array.from({ length: count }, () => word(random, 5, 12) + pick(random, ENDINGS));
}

const songs = Array.from({ length: 10 }, (_, index) => {
  const n = index + 1;
  const random = seededRandom(`test-song-${n}`);
  const title = word(random, 2, 5);
  const artist = word(random, 2, 3);
  const chorus = [
    `${random() < 0.3 ? 'Oh ' : ''}${title}${pick(random, ['，', ' '])}${word(random, 3, 6)}`,
    ...lines(random, 3, 3),
  ];
  const body = [...lines(random, 8, 12), ...chorus, ...lines(random, 6, 9), ...chorus];
  return { id: `test-${String(n).padStart(3, '0')}`, title, artist, lyrics: body.join('\n') };
});

const header = `import type { Song } from '../lyric-engine';

/**
 * 歌词题库。每首歌一个对象：id（小写字母、数字、连字符，不可重复）、title 歌名、artist 歌手、lyrics 歌词（反引号包住，一行一句）。
 * 下面 test- 开头的是随机汉字生成的测试歌，送审前必须全部删除并换成真实歌词。替换方法见同目录上一级的 README.md。
 */
export const SONGS: readonly Song[] = [
`;
const body = songs
  .map((song) => `  {\n    id: '${song.id}',\n    title: '${song.title}',\n    artist: '${song.artist}',\n    lyrics: \`${song.lyrics}\`,\n  },\n`)
  .join('');
process.stdout.write(`${header}${body}];\n`);
```

- [ ] **Step 2：生成题库**

```bash
mkdir -p server/src/lyrics/bank
node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON server/test/generate-test-songs.ts > server/src/lyrics/bank/songs.ts
```

打开文件确认：10 首、`id` 为 `test-001`…`test-010`、文件 UTF-8、无乱码。

- [ ] **Step 3：写题库测试 `server/test/song-bank.test.ts`**

```ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseSong, pickInitialChars, seededRandom, validateSongs } from '../src/lyrics/lyric-engine.ts';
import { SONGS } from '../src/lyrics/bank/songs.ts';

test('题库通过校验', () => {
  assert.deepEqual(validateSongs(SONGS), []);
});

test('每首歌开局至少能揭 2 个字', () => {
  for (const song of SONGS) {
    const chars = pickInitialChars(parseSong(song), seededRandom(`check:${song.id}`));
    assert.ok(chars.length >= 2, `${song.id} 开局只能揭 ${chars.length} 个字`);
  }
});
```

- [ ] **Step 4：运行全部后端测试**

Run: `node --test --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "server/test/*.test.ts"`
Expected: 全部 PASS。

- [ ] **Step 5：写 `server/src/lyrics/README.md`**

```markdown
# 歌词题库说明

题库在 `bank/songs.ts`。每首歌一个对象：

    {
      id: 'song-001',
      title: '歌名',
      artist: '歌手',
      lyrics: `第一句歌词
    第二句歌词，标点原样保留`,
    },

规则：

- `id` 只用小写字母、数字、连字符，不能重复，上线后不要改（对局记录用它找歌）。
- 歌词一行一句，空行会被忽略；至少 4 行、至少 20 个可遮字符，单行不超过 60 个字符。
- 汉字、英文字母、数字会被遮住；标点和空格原样显示。
- 每日一首按 `id` 排序后按日期轮换，新增歌曲会改变之后的轮换顺序。
- 送审前删除全部 `test-` 开头的测试歌。
```

- [ ] **Step 6：push**

```bash
interest-card-cli push --message "新增测试歌题库" --caller-agent=claude-code --caller-model=claude-opus-5-5 --json
```

---

## M2 卡面键盘原型（真机验证设计文档 8.1）

### Task 5：卡面纯逻辑：取字与折行

**Files:**
- Create: `opencard/src/lib/guess-input.ts`、`opencard/src/lib/board-layout.ts`
- Test: `opencard/test/guess-input.test.ts`、`opencard/test/board-layout.test.ts`
- Modify: `opencard/card-data/types.ts`

- [ ] **Step 1：在 `opencard/card-data/types.ts` 定义 CardData**

保留模板里的 `DyCardApiResponse`，把模板的 CardData 定义替换为：

```ts
export type Mode = 'daily' | 'random'
export type Status = 'playing' | 'solved' | 'given_up'
export type Cell = { t: 'h' } | { t: 'c'; ch: string; fresh?: boolean } | { t: 'p'; ch: string }
export interface BoardLine {
  role: 'title' | 'artist' | 'lyric'
  cells: Cell[]
}
export interface BoardView {
  sessionId: string | null
  mode: Mode
  dateLabel: string
  status: Status
  lines: BoardLine[]
  guessCount: number
  hintsLeft: number
  canHint: boolean
  wrongChars: string[]
  knownChars: string[]
  revealedCount: number
  totalCount: number
  lastGuess: { hits: { ch: string; count: number }[]; misses: string[] } | null
  result: { title: string; artist: string; guessCount: number; rankText: string } | null
}
export interface Notice {
  kind: 'missing' | 'unavailable'
  text: string
}
export interface CardData {
  contractVersion: 'lyric-guess/1'
  views: { board: BoardView; notice: Notice | null }
  meta: { source: string }
}
```

字段必须与 `server/src/lyrics/lyric-engine.ts` 的 `BoardView` 一致。

- [ ] **Step 2：写失败的测试**

`opencard/test/guess-input.test.ts`：

```ts
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { MAX_GUESS_CHARS, inputLength, isMaskable, newGuessChars } from '../src/lib/guess-input.ts'

test('与服务端一致：汉字、字母、数字可遮', () => {
  for (const ch of ['我', 'a', 'Z', '7']) assert.equal(isMaskable(ch), true)
  for (const ch of ['，', ' ', '!']) assert.equal(isMaskable(ch), false)
})

test('newGuessChars 去重、转小写、去掉已知字', () => {
  assert.deepEqual(newGuessChars('Hh风，风海！', ['海']), ['h', '风'])
  assert.deepEqual(newGuessChars('海', ['海']), [])
})

test('inputLength 按字符计、忽略首尾空白', () => {
  assert.equal(inputLength('  月光海 '), 3)
  assert.equal(MAX_GUESS_CHARS, 10)
})
```

`opencard/test/board-layout.test.ts`：

```ts
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fitCount, measureLayout, toDisplayRows, wrapCells } from '../src/lib/board-layout.ts'

const h = { t: 'h' as const }

test('wrapCells 按每行格数折行，空行保留一行', () => {
  assert.deepEqual(wrapCells([h, h, h, h, h], 2), [[h, h], [h, h], [h]])
  assert.deepEqual(wrapCells([], 4), [[]])
})

test('toDisplayRows 给每行稳定的 key 和角色', () => {
  const rows = toDisplayRows([{ role: 'lyric', cells: [h, h, h] }, { role: 'lyric', cells: [h] }], 2)
  assert.deepEqual(rows.map((row) => row.key), ['0-0', '0-1', '1-0'])
})

test('fitCount 计算能完整放下的个数', () => {
  assert.equal(fitCount(100, 16, 2), 5)
  assert.equal(fitCount(0, 16, 2), 0)
})

test('measureLayout 用实测的一行高度换算缩放后再算', () => {
  // 设计稿格子 16、间距 2、行距 3；设备上一行实测 20（缩放 1.25）→ 设计宽 240、设计高 92
  // 每行格数 ⌊(240+2)/18⌋=13；行数 ⌊(92+3)/19⌋=5
  assert.deepEqual(measureLayout({ width: 300, height: 115 }, { height: 20 }), { perRow: 13, rows: 5 })
  assert.equal(measureLayout({ width: 300, height: 115 }, { height: 0 }), null)
})
```

- [ ] **Step 3：运行确认失败**

Run: `node --test --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "opencard/test/*.test.ts"`
Expected: FAIL（模块不存在）。

- [ ] **Step 4：实现 `opencard/src/lib/guess-input.ts`**

```ts
/** 与 server/src/lyrics/lyric-engine.ts 的 isMaskable / extractGuessChars 规则一致。 */
export const MAX_GUESS_CHARS = 10

export function isMaskable(ch: string): boolean {
  if (Array.from(ch).length !== 1) return false
  const code = ch.codePointAt(0) ?? 0
  return (
    (code >= 0x30 && code <= 0x39) ||
    (code >= 0x41 && code <= 0x5a) ||
    (code >= 0x61 && code <= 0x7a) ||
    (code >= 0x3400 && code <= 0x4dbf) ||
    (code >= 0x4e00 && code <= 0x9fff) ||
    (code >= 0xf900 && code <= 0xfaff) ||
    (code >= 0x20000 && code <= 0x2ebef)
  )
}

export function inputLength(text: string): number {
  return Array.from(text.trim()).length
}

export function newGuessChars(text: string, known: readonly string[]): string[] {
  const knownSet = new Set(known)
  const out: string[] = []
  for (const ch of Array.from(text.trim())) {
    if (!isMaskable(ch)) continue
    const key = ch.toLowerCase()
    if (knownSet.has(key) || out.includes(key)) continue
    out.push(key)
  }
  return out
}
```

- [ ] **Step 5：实现 `opencard/src/lib/board-layout.ts`**

```ts
import type { BoardLine, Cell } from '../../card-data/types'

/** 设计稿尺寸（px，与 index.css 一致）。运行时 px 会按屏宽缩放，所以行数要用实测行高换算。 */
export const LYRIC_CELL_PX = 16
export const LYRIC_GAP_PX = 2
export const LYRIC_ROW_GAP_PX = 3
export const FALLBACK_PER_ROW = 16
export const FALLBACK_ROWS = 3

export interface DisplayRow {
  key: string
  role: BoardLine['role']
  cells: Cell[]
}

export function wrapCells(cells: Cell[], perRow: number): Cell[][] {
  const size = Math.max(1, Math.floor(perRow))
  if (cells.length === 0) return [[]]
  const rows: Cell[][] = []
  for (let i = 0; i < cells.length; i += size) rows.push(cells.slice(i, i + size))
  return rows
}

export function toDisplayRows(lines: BoardLine[], perRow: number): DisplayRow[] {
  const rows: DisplayRow[] = []
  lines.forEach((line, lineIndex) => {
    wrapCells(line.cells, perRow).forEach((cells, rowIndex) => {
      rows.push({ key: `${lineIndex}-${rowIndex}`, role: line.role, cells })
    })
  })
  return rows
}

export function fitCount(available: number, item: number, gap: number): number {
  if (!(available > 0) || !(item > 0)) return 0
  return Math.max(0, Math.floor((available + gap) / (item + gap)))
}

/** windowRect 为歌词窗口实测尺寸，rowRect 为第一行歌词实测尺寸（行高 = 格子高）。 */
export function measureLayout(
  windowRect: { width: number; height: number },
  rowRect: { height: number },
): { perRow: number; rows: number } | null {
  if (!(rowRect.height > 0)) return null
  const scale = rowRect.height / LYRIC_CELL_PX
  const perRow = fitCount(windowRect.width / scale, LYRIC_CELL_PX, LYRIC_GAP_PX)
  const rows = fitCount(windowRect.height / scale, LYRIC_CELL_PX, LYRIC_ROW_GAP_PX)
  return perRow > 0 && rows > 0 ? { perRow, rows } : null
}
```

- [ ] **Step 6：运行确认通过**

Run: `node --test --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "opencard/test/*.test.ts"`
Expected: 全部 PASS。

- [ ] **Step 7：push**

```bash
interest-card-cli push --message "新增卡面取字与折行" --caller-agent=claude-code --caller-model=claude-opus-5-5 --json
```

### Task 6：DESIGN.md 与卡面主题

**Files:**
- Create: `DESIGN.md`
- Modify: `opencard/src/app.css`（追加 token）

- [ ] **Step 1：读 `douyin-interest-card-design` skill，按它的流程产出 `DESIGN.md`**，视觉方向固定为下面这段（skill 要求的其他章节按 skill 补齐）：

```markdown
## 视觉方向：KTV 字幕屏

- 深色夜场底：卡片背景是霓虹灯下的 KTV 包厢屏幕光晕，底部 30% 为素净深紫黑。
- 未揭开的字：圆角暗格（白 10% 底、白 16% 描边、圆角 3px），像未亮起的字幕。
- 揭开的字：暖黄字幕色 #FFE27A；刚揭开的字用青色 #5CF2E8，并做一次 0→1 透明度、1.3→1 缩放的亮起（约 220ms，只用 transform / opacity）。
- 错字：玫红 #FF6B8B 小签，半透明底。
- 主按钮：洋红 #FF4FA3 实底白字；次按钮：白 12% 底。
- 文字：歌名格 22px，歌手、歌词格 16px，正文 13–14px，全部 px。
- 记忆点：猜中时整首歌里同一个字同时亮起，像字幕被点亮。
- 不使用参考产品的白底黑块样式和其名称。

## 主题 token（追加到 opencard/src/app.css 的 :root）

--ktv-cell-hidden: rgba(255, 255, 255, 0.10);
--ktv-cell-border: rgba(255, 255, 255, 0.16);
--ktv-lit: #FFE27A;
--ktv-fresh: #5CF2E8;
--ktv-miss: #FF6B8B;
--ktv-accent: #FF4FA3;
--ktv-muted: rgba(255, 255, 255, 0.55);
--ktv-surface: rgba(255, 255, 255, 0.12);

## 兴趣卡分区（槽高 300 / 436 验收）

顶栏（固定）→ 歌名行（固定）→ 歌手行（固定）→ 歌词窗口（伸缩，按实测行数显示整行，不滚动）→ 揭开进度（固定）→ 反馈行（固定）→ 输入栏（固定）。
结束态：歌词窗口和输入区换成成绩区。

## 落地页

同色系全屏页：顶部状态栏 → 整首方块（页面自然滚动）→ 底部固定输入栏。Tailwind 近似色：未揭开 bg-white/10 + border-white/15，揭开 text-amber-200，刚揭开 text-cyan-300，错字 text-rose-400，主按钮 bg-fuchsia-500。
```

- [ ] **Step 2：把 token 追加到 `opencard/src/app.css` 的 `:root`**（只追加，不改模板已有内容）。

- [ ] **Step 3：push**

```bash
interest-card-cli push --message "新增设计规范" --caller-agent=claude-code --caller-model=claude-opus-5-5 --json
```

### Task 7：卡面组件 `CellRow`、`GuessBar` 与样式

**Files:**
- Create: `opencard/src/components/cell-row.tsx`、`opencard/src/components/guess-bar.tsx`
- Modify: `opencard/src/pages/index/index.css`（在模板壳层样式之后追加）

- [ ] **Step 1：`opencard/src/components/cell-row.tsx`**

```tsx
import { View, Text } from '@tarojs/components'
import type { Cell } from '../../card-data/types'

export type CellSize = 'title' | 'artist' | 'lyric'

export function CellRow({ cells, size, id }: { cells: Cell[]; size: CellSize; id?: string }) {
  return (
    <View id={id} className={`cell-row cell-row--${size}`}>
      {cells.map((cell, index) => {
        if (cell.t === 'h') {
          return <View key={index} className={`cell cell--${size} cell--hidden`} />
        }
        const state = cell.t === 'p' ? 'cell--punct' : cell.fresh ? 'cell--shown cell--fresh' : 'cell--shown'
        return (
          <View key={index} className={`cell cell--${size} ${state}`}>
            <Text
              className={`cell-text cell-text--${size}${cell.t === 'c' && cell.fresh ? ' cell-text--fresh' : ''}${cell.t === 'p' ? ' cell-text--punct' : ''}`}
            >
              {cell.ch}
            </Text>
          </View>
        )
      })}
    </View>
  )
}
```

- [ ] **Step 2：`opencard/src/components/guess-bar.tsx`**

输入框 `maxlength` 设 40（不是 10）：中文输入法组字时拼音字母会先进入输入框，限制太小会截断拼音；10 个字的限制在提交时检查。

```tsx
import { View, Text, Input } from '@tarojs/components'

export type Feedback =
  | { kind: 'result'; hits: { ch: string; count: number }[]; misses: string[] }
  | { kind: 'info' | 'error'; text: string }

interface GuessBarProps {
  value: string
  busy: boolean
  feedback: Feedback | null
  wrongChars: string[]
  onInput: (value: string) => void
  onSubmit: () => void
  onFeedbackTap: () => void
}

function FeedbackLine({ feedback, wrongChars }: { feedback: Feedback | null; wrongChars: string[] }) {
  if (!feedback) {
    if (wrongChars.length === 0) return <Text className="feedback-text feedback-text--muted">每次可以猜 1～10 个字</Text>
    return <Text className="feedback-text feedback-text--muted">{`猜错过：${wrongChars.slice(-8).join(' ')}`}</Text>
  }
  if (feedback.kind !== 'result') {
    return <Text className={`feedback-text feedback-text--${feedback.kind}`}>{feedback.text}</Text>
  }
  return (
    <View className="feedback-chips">
      {feedback.hits.map((hit) => (
        <View key={`hit-${hit.ch}`} className="chip chip--hit">
          <Text className="chip-text chip-text--hit">{`${hit.ch} ×${hit.count}`}</Text>
        </View>
      ))}
      {feedback.misses.map((ch) => (
        <View key={`miss-${ch}`} className="chip chip--miss">
          <Text className="chip-text chip-text--miss">{ch}</Text>
        </View>
      ))}
    </View>
  )
}

export function GuessBar({ value, busy, feedback, wrongChars, onInput, onSubmit, onFeedbackTap }: GuessBarProps) {
  return (
    <View className="guess-bar">
      <View className="guess-feedback" onClick={onFeedbackTap}>
        <FeedbackLine feedback={feedback} wrongChars={wrongChars} />
      </View>
      <View className="guess-row">
        <Input
          className="guess-input"
          value={value}
          type="text"
          maxlength={40}
          placeholder="输入 1～10 个字"
          placeholderStyle="color: rgba(255,255,255,0.45); font-size: 14px"
          confirmType="send"
          confirmHold
          holdKeyboard
          onInput={(event) => onInput(event.detail.value)}
          onConfirm={onSubmit}
        />
        <View className={`guess-button${busy ? ' guess-button--busy' : ''}`} onClick={onSubmit}>
          <Text className="guess-button-text">{busy ? '判定中' : '猜'}</Text>
        </View>
      </View>
    </View>
  )
}
```

- [ ] **Step 3：在 `opencard/src/pages/index/index.css` 末尾追加业务样式**

先读模板壳层样式（`.widget-root`、`.widget-body` 等）和 `douyin-interest-card-generate/references/opencard/rendering.md` 的 CSS 支持表。约束：不用伪类、`@media`、`flex: 1` 简写；每个 flex 子项显式写 `flex-shrink`；字号 px；颜色用 Task 6 的 token。

```css
.board {
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
  min-height: 0;
}

.cell-row {
  display: flex;
  flex-direction: row;
  flex-wrap: wrap;
  flex-shrink: 0;
  width: 100%;
}
.cell-row--title { margin-bottom: 1vh; }
.cell-row--artist { margin-bottom: 1.2vh; }
.cell-row--lyric { margin-bottom: 3px; }

.cell {
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  margin-right: 2px;
  border-radius: 3px;
}
.cell--title { width: 22px; height: 22px; margin-bottom: 2px; }
.cell--artist,
.cell--lyric { width: 16px; height: 16px; }
.cell--hidden {
  background-color: var(--ktv-cell-hidden);
  border: 1px solid var(--ktv-cell-border);
}
.cell--fresh { animation: cell-lit 220ms ease-out; }

.cell-text { color: var(--ktv-lit); font-weight: 600; }
.cell-text--title { font-size: 18px; line-height: 22px; }
.cell-text--artist,
.cell-text--lyric { font-size: 13px; line-height: 16px; }
.cell-text--fresh { color: var(--ktv-fresh); }
.cell-text--punct { color: var(--ktv-muted); }

@keyframes cell-lit {
  0% { opacity: 0; transform: scale(1.3); }
  100% { opacity: 1; transform: scale(1); }
}

.lyric-window {
  flex-grow: 1;
  flex-shrink: 1;
  flex-basis: 0;
  min-height: 0;
  overflow: hidden;
  width: 100%;
}

.lyric-progress {
  flex-shrink: 0;
  font-size: 12px;
  line-height: 16px;
  color: var(--ktv-muted);
  margin-top: 0.6vh;
}

.guess-bar { flex-shrink: 0; width: 100%; margin-top: 0.8vh; }
.guess-feedback { min-height: 22px; display: flex; flex-direction: row; align-items: center; margin-bottom: 0.6vh; }
.feedback-text { font-size: 13px; line-height: 18px; }
.feedback-text--muted { color: var(--ktv-muted); }
.feedback-text--info { color: #FFFFFF; }
.feedback-text--error { color: var(--ktv-miss); }
.feedback-chips { display: flex; flex-direction: row; flex-wrap: wrap; }
.chip { flex-shrink: 0; padding: 2px 6px; margin-right: 4px; border-radius: 4px; }
.chip--hit { background-color: rgba(92, 242, 232, 0.16); }
.chip--miss { background-color: rgba(255, 107, 139, 0.16); }
.chip-text { font-size: 12px; line-height: 16px; }
.chip-text--hit { color: var(--ktv-fresh); }
.chip-text--miss { color: var(--ktv-miss); }

.guess-row { display: flex; flex-direction: row; align-items: center; width: 100%; }
.guess-input {
  flex-grow: 1;
  flex-shrink: 1;
  flex-basis: 0;
  height: 36px;
  padding: 0 10px;
  border-radius: 8px;
  background-color: var(--ktv-surface);
  color: #FFFFFF;
  font-size: 15px;
}
.guess-button {
  flex-shrink: 0;
  width: 64px;
  height: 36px;
  margin-left: 8px;
  border-radius: 8px;
  background-color: var(--ktv-accent);
  display: flex;
  align-items: center;
  justify-content: center;
}
.guess-button--busy { opacity: 0.6; }
.guess-button-text { color: #FFFFFF; font-size: 15px; font-weight: 600; }
```

`opencard` 的 lint 若报某条写法不支持，按 rendering.md 的替代写法改，不要删掉功能。

- [ ] **Step 4：push**

```bash
interest-card-cli push --message "新增方块行与输入栏" --caller-agent=claude-code --caller-model=claude-opus-5-5 --json
```

### Task 8：键盘原型页、真机扫码验证

**Files:**
- Create: `opencard/src/lib/mock-board.ts`
- Modify: `opencard/src/pages/index/index.tsx`（临时原型，Task 15 重写）

- [ ] **Step 1：`opencard/src/lib/mock-board.ts`**

```ts
import type { BoardLine, Cell } from '../../card-data/types'

function toCells(text: string, shown: string): Cell[] {
  return Array.from(text).map((ch): Cell => {
    if (/[，。！？\s]/.test(ch)) return { t: 'p', ch }
    return shown.includes(ch) ? { t: 'c', ch } : { t: 'h' }
  })
}

/** 键盘原型用的静态方块（随机字，不是歌词）。Task 15 后删除本文件。 */
export const MOCK_LINES: BoardLine[] = [
  { role: 'title', cells: toCells('云灯远岛', '') },
  { role: 'artist', cells: toCells('林白', '') },
  ...['风起时街灯亮了，', '我们走过桥边的雨。', '城里的歌声很远很远，', '你笑着说再见。', '星光落在旧窗台，', '梦里还有海。'].map(
    (line): BoardLine => ({ role: 'lyric', cells: toCells(line, '的我你') }),
  ),
]
```

- [ ] **Step 2：原型页 `opencard/src/pages/index/index.tsx`**

保留模板里的 `useCardTaro` / `useReady` / `useDidShow` 预加载写法（照历史卡 `opencard/src/pages/index/index.tsx` 的 `tryPreloadMiniApps`），页面内容换成：

```tsx
  const [text, setText] = useState('')
  const [feedback, setFeedback] = useState<Feedback | null>(null)

  const handleSubmit = useCallback(() => {
    const value = text.trim()
    console.log('[spike] submit', JSON.stringify(value))
    setFeedback({ kind: 'info', text: value ? `收到：${value}（${inputLength(value)} 个字）` : '先输入要猜的字' })
    setText('')
  }, [text])

  return (
    <View className="widget-root" __lynx_timing_flag="__lynx_timing_actual_fmp">
      <View className="widget-body board">
        {MOCK_LINES.map((line, index) => (
          <CellRow key={index} cells={line.cells} size={line.role} />
        ))}
        <GuessBar
          value={text}
          busy={false}
          feedback={feedback}
          wrongChars={[]}
          onInput={(value) => {
            console.log('[spike] input', JSON.stringify(value))
            setText(value)
          }}
          onSubmit={handleSubmit}
          onFeedbackTap={() => undefined}
        />
      </View>
    </View>
  )
```

- [ ] **Step 3：push、校验、截图**

```bash
interest-card-cli push --message "键盘原型" --caller-agent=claude-code --caller-model=claude-opus-5-5 --json
interest-card-cli verify --json
interest-card-cli browser open --shot card
```

看截图：方块整齐、输入栏可见、没有溢出。

- [ ] **Step 4：生成预览二维码交给控制者（不要阻塞，继续 M3）**

```bash
interest-card-cli preview --json
```

把 `data.qrImagePath` 和 `data.expiresAtText` 报告给控制者，由控制者请创作者扫码并确认设计文档 8.1 的三条：键盘弹起后输入框和歌名行仍可见；中文输入法上屏后能提交；收起键盘后布局恢复。**控制者收到创作者反馈前，继续执行 Task 9 起的后端任务。** 若 8.1 不通过，控制者会追加「候选字盘」任务替换 `GuessBar`。

---

## M3 数据库与后端接口

### Task 9：建表 SQL

**Files:** Create `server/sql/002_create_lyric_tables.sql`

- [ ] **Step 1：写 SQL**

```sql
-- 逐字猜歌名：对局表与猜出分布表（可重复执行）
CREATE TABLE IF NOT EXISTS `lyric_session` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键',
  `session_id` varchar(36) NOT NULL COMMENT '对局 ID（UUID）',
  `mode` varchar(8) NOT NULL COMMENT '模式：daily 或 random',
  `puzzle_date` varchar(10) NOT NULL DEFAULT '' COMMENT '每日一首的北京时间日期 YYYY-MM-DD，随机模式为空串',
  `song_id` varchar(32) NOT NULL COMMENT '歌曲 id',
  `initial_chars` json NOT NULL COMMENT '开局揭开的字',
  `actions` json NOT NULL COMMENT '按先后记录的猜字与提示：[{type, chars}]',
  `guess_count` int unsigned NOT NULL DEFAULT 0 COMMENT '猜测次数（含提示）',
  `status` varchar(16) NOT NULL DEFAULT 'playing' COMMENT '状态：playing / solved / given_up',
  `rank_type` varchar(16) NOT NULL DEFAULT '' COMMENT '猜出时的排名类型：ordinal 或 percentile',
  `rank_value` int unsigned NOT NULL DEFAULT 0 COMMENT '名次序号或百分比',
  `user_key` varchar(128) NOT NULL DEFAULT '' COMMENT '平台用户标识，取不到为空串',
  `create_time` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  `update_time` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '最后更新时间',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_session_id` (`session_id`),
  KEY `idx_user_key_create_time` (`user_key`, `create_time`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='逐字猜歌名对局';

CREATE TABLE IF NOT EXISTS `lyric_solve_stats` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键',
  `puzzle_key` varchar(48) NOT NULL COMMENT '统计口径：daily:YYYY-MM-DD 或 song:<id>',
  `guess_count` int unsigned NOT NULL COMMENT '猜出所用次数',
  `cnt` int unsigned NOT NULL DEFAULT 0 COMMENT '用该次数猜出的对局数',
  `create_time` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  `update_time` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '最后更新时间',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_puzzle_guess` (`puzzle_key`, `guess_count`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='逐字猜歌名猜出分布';
```

- [ ] **Step 2：push 并校验**（verify 的静态阶段会在 DEV 执行 init 脚本建表）

```bash
interest-card-cli push --message "新增对局表与分布表" --caller-agent=claude-code --caller-model=claude-opus-5-5 --json
interest-card-cli verify --json
```

失败时 `interest-card-cli logs --errors --json`：SQL 错误就修 SQL；`RESOURCE_INIT_*` / `DATABASE_INIT_*` 是平台开通问题，报告控制者。

### Task 10：接口类型与数据访问层

> **评审修订（2026-12-08）**：下方 `recordSolve` 的加锁顺序会在同一题多人同时猜出时死锁。已改为：先 upsert 并 `FOR UPDATE` 锁住 `(puzzle_key, 0)` 标记行，再 upsert `(key, guessCount)`，读取分布时加 `guess_count > 0`；重试前随机等待 20–80ms；新建的每日对局在猜字 / 提示的同一事务内插入；事务开头 `SET SESSION innodb_lock_wait_timeout = 5`；回滚失败时 `destroy` 连接。以代码为准。

**Files:**
- Create: `server/src/lyrics/lyric.types.ts`
- Create: `server/src/lyrics/lyric-session.repository.ts`

- [ ] **Step 1：`server/src/lyrics/lyric.types.ts`**

```ts
import type { BoardView } from './lyric-engine';

export interface Notice {
  kind: 'missing' | 'unavailable';
  text: string;
}

export interface CardView {
  board: BoardView;
  notice: Notice | null;
}

export interface LandingView extends CardView {
  solvedCountText: string;
}

/** 写接口入参。字段来自客户端，全部按 unknown 校验。 */
export interface ActionBody {
  sessionId?: unknown;
  text?: unknown;
  source?: unknown;
}

export interface ActionResponse {
  success: true;
  sessionId: string;
}

export interface Identity {
  openid?: string;
  anonymousOpenid?: string;
}
```

- [ ] **Step 2：`server/src/lyrics/lyric-session.repository.ts`**

```ts
import { Injectable } from '@nestjs/common';
import type { PoolConnection, ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { getConnection } from '../lib/db';
import { puzzleKey, type Action, type Mode, type RankInfo, type StatCount, type Status } from './lyric-engine';

export interface NewSession {
  sessionId: string;
  mode: Mode;
  puzzleDate: string;
  songId: string;
  initialChars: string[];
  userKey: string;
}

export interface SessionRecord {
  sessionId: string;
  mode: Mode;
  puzzleDate: string;
  songId: string;
  initialChars: string[];
  actions: Action[];
  status: Status;
  rank: RankInfo | null;
}

export interface Mutation {
  actions: Action[];
  status: Status;
}

interface SessionRow extends RowDataPacket {
  session_id: string;
  mode: string;
  puzzle_date: string;
  song_id: string;
  initial_chars: unknown;
  actions: unknown;
  status: string;
  rank_type: string;
  rank_value: number;
}

interface StatsRow extends RowDataPacket {
  guess_count: number;
  cnt: number;
}

interface TotalRow extends RowDataPacket {
  total: number | string | null;
}

const COLUMNS = 'session_id, mode, puzzle_date, song_id, initial_chars, actions, status, rank_type, rank_value';
const MAX_ATTEMPTS = 3;

export class SessionNotFoundError extends Error {
  constructor(message = '这一局不存在') {
    super(message);
    this.name = 'SessionNotFoundError';
  }
}

function parseJson(value: unknown): unknown {
  return typeof value === 'string' ? JSON.parse(value) : value;
}

function toStringArray(value: unknown): string[] {
  const parsed = parseJson(value);
  if (!Array.isArray(parsed) || !parsed.every((item) => typeof item === 'string')) {
    throw new Error('对局 JSON 字段格式错误');
  }
  return parsed as string[];
}

function toActions(value: unknown): Action[] {
  const parsed = parseJson(value);
  if (!Array.isArray(parsed)) throw new Error('对局 JSON 字段格式错误');
  return parsed.map((item: unknown) => {
    const record = item as { type?: unknown; chars?: unknown };
    if ((record.type !== 'guess' && record.type !== 'hint') || !Array.isArray(record.chars)) {
      throw new Error('对局 JSON 字段格式错误');
    }
    return { type: record.type, chars: toStringArray(record.chars) };
  });
}

function toMode(value: string): Mode {
  if (value === 'daily' || value === 'random') return value;
  throw new Error(`未知模式：${value}`);
}

function toStatus(value: string): Status {
  if (value === 'playing' || value === 'solved' || value === 'given_up') return value;
  throw new Error(`未知状态：${value}`);
}

function toRecord(row: SessionRow): SessionRecord {
  return {
    sessionId: row.session_id,
    mode: toMode(row.mode),
    puzzleDate: row.puzzle_date,
    songId: row.song_id,
    initialChars: toStringArray(row.initial_chars),
    actions: toActions(row.actions),
    status: toStatus(row.status),
    rank:
      row.rank_type === 'ordinal' || row.rank_type === 'percentile'
        ? { type: row.rank_type, value: Number(row.rank_value) }
        : null,
  };
}

function isRetryable(error: unknown): boolean {
  const code = typeof error === 'object' && error !== null ? (error as { code?: string }).code : undefined;
  return code === 'ER_LOCK_DEADLOCK' || code === 'ER_LOCK_WAIT_TIMEOUT';
}

@Injectable()
export class LyricSessionRepository {
  async create(input: NewSession): Promise<void> {
    const pool = await getConnection();
    await pool.execute(
      'INSERT INTO lyric_session (session_id, mode, puzzle_date, song_id, initial_chars, actions, guess_count, status, user_key) VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?)',
      [input.sessionId, input.mode, input.puzzleDate, input.songId, JSON.stringify(input.initialChars), '[]', 'playing', input.userKey],
    );
  }

  async findBySessionId(sessionId: string, timeoutMs?: number): Promise<SessionRecord | null> {
    const pool = await getConnection();
    const sql = `SELECT ${COLUMNS} FROM lyric_session WHERE session_id = ?`;
    const [rows] = timeoutMs
      ? await pool.execute<SessionRow[]>({ sql, timeout: timeoutMs }, [sessionId])
      : await pool.execute<SessionRow[]>(sql, [sessionId]);
    return rows.length > 0 ? toRecord(rows[0]) : null;
  }

  /**
   * 锁住对局行后应用 mutator（猜字 / 提示 / 放弃）。本次由进行中变为猜出时，
   * 在同一事务内读取分布、计算排名、分布计数 +1。死锁或锁等待超时最多重试 3 次。
   */
  async mutate(
    sessionId: string,
    mutator: (record: SessionRecord) => Mutation,
    rankOf: (countsBefore: StatCount[], guessCount: number) => RankInfo,
  ): Promise<SessionRecord> {
    for (let attempt = 1; ; attempt += 1) {
      try {
        return await this.mutateOnce(sessionId, mutator, rankOf);
      } catch (error: unknown) {
        if (attempt < MAX_ATTEMPTS && isRetryable(error)) continue;
        throw error;
      }
    }
  }

  async countSolved(key: string, timeoutMs?: number): Promise<number> {
    const pool = await getConnection();
    const sql = 'SELECT COALESCE(SUM(cnt), 0) AS total FROM lyric_solve_stats WHERE puzzle_key = ?';
    const [rows] = timeoutMs
      ? await pool.execute<TotalRow[]>({ sql, timeout: timeoutMs }, [key])
      : await pool.execute<TotalRow[]>(sql, [key]);
    return Number(rows[0]?.total ?? 0);
  }

  private async mutateOnce(
    sessionId: string,
    mutator: (record: SessionRecord) => Mutation,
    rankOf: (countsBefore: StatCount[], guessCount: number) => RankInfo,
  ): Promise<SessionRecord> {
    const pool = await getConnection();
    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();
      const [rows] = await conn.execute<SessionRow[]>(
        `SELECT ${COLUMNS} FROM lyric_session WHERE session_id = ? FOR UPDATE`,
        [sessionId],
      );
      if (rows.length === 0) throw new SessionNotFoundError();
      const record = toRecord(rows[0]);
      const next = mutator(record);
      let rank = record.rank;
      if (record.status === 'playing' && next.status === 'solved') {
        rank = await this.recordSolve(
          conn,
          puzzleKey(record.mode, record.puzzleDate, record.songId),
          next.actions.length,
          rankOf,
        );
      }
      await conn.execute(
        'UPDATE lyric_session SET actions = ?, guess_count = ?, status = ?, rank_type = ?, rank_value = ? WHERE session_id = ?',
        [JSON.stringify(next.actions), next.actions.length, next.status, rank ? rank.type : '', rank ? rank.value : 0, sessionId],
      );
      await conn.commit();
      return { ...record, actions: next.actions, status: next.status, rank };
    } catch (error: unknown) {
      await conn.rollback().catch(() => undefined);
      throw error;
    } finally {
      conn.release();
    }
  }

  private async recordSolve(
    conn: PoolConnection,
    key: string,
    guessCount: number,
    rankOf: (countsBefore: StatCount[], guessCount: number) => RankInfo,
  ): Promise<RankInfo> {
    await conn.execute(
      'INSERT INTO lyric_solve_stats (puzzle_key, guess_count, cnt) VALUES (?, ?, 0) ON DUPLICATE KEY UPDATE cnt = cnt',
      [key, guessCount],
    );
    const [stats] = await conn.execute<StatsRow[]>(
      'SELECT guess_count, cnt FROM lyric_solve_stats WHERE puzzle_key = ? FOR UPDATE',
      [key],
    );
    const rank = rankOf(
      stats.map((row) => ({ guessCount: Number(row.guess_count), cnt: Number(row.cnt) })),
      guessCount,
    );
    const [updated] = await conn.execute<ResultSetHeader>(
      'UPDATE lyric_solve_stats SET cnt = cnt + 1 WHERE puzzle_key = ? AND guess_count = ?',
      [key, guessCount],
    );
    if (updated.affectedRows !== 1) throw new Error(`猜出分布表缺少 ${key} / ${guessCount} 的行`);
    return rank;
  }
}
```

- [ ] **Step 3：push**（类型检查在 Task 12 的 verify 一起做）

```bash
interest-card-cli push --message "新增对局数据访问层" --caller-agent=claude-code --caller-model=claude-opus-5-5 --json
```

### Task 11：`LyricService`

**Files:** Create `server/src/lyrics/lyric.service.ts`

- [ ] **Step 1：实现**

```ts
import { randomUUID } from 'node:crypto';
import { Injectable, OnModuleInit } from '@nestjs/common';
import { SONGS } from './bank/songs';
import {
  LyricInputError,
  TEST_SONG_PREFIX,
  applyGuess,
  applyHint,
  beijingDateKey,
  buildBoard,
  computeRank,
  extractGuessChars,
  giveUp,
  parseSong,
  pickDailySong,
  pickInitialChars,
  pickRandomSong,
  puzzleKey,
  seededRandom,
  solvedCountText,
  validateSongs,
  type BoardView,
  type GameState,
  type ParsedSong,
} from './lyric-engine';
import { LyricSessionRepository, SessionNotFoundError, type Mutation, type SessionRecord } from './lyric-session.repository';
import type { ActionBody, ActionResponse, CardView, Identity, LandingView, Notice } from './lyric.types';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** 卡片读接口在 Feed 关键路径上，查对局限时。 */
const CARD_TIMEOUT_MS = 1500;

const NOTICE_MISSING: Notice = { kind: 'missing', text: '上一局没找到，先玩今天的歌' };
const NOTICE_NEW_DAY: Notice = { kind: 'missing', text: '新的一天，换新歌了' };
const NOTICE_UNAVAILABLE: Notice = { kind: 'unavailable', text: '上一局暂时没加载出来，先玩今天的歌' };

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
        reject(error instanceof Error ? error : new Error(String(error)));
      },
    );
  });
}

function tail(value?: string): string {
  return value ? value.slice(-6) : '-';
}

function byId(a: ParsedSong, b: ParsedSong): number {
  if (a.id === b.id) return 0;
  return a.id < b.id ? -1 : 1;
}

function toMutation(state: GameState): Mutation {
  return { actions: state.actions, status: state.status };
}

interface Today {
  dateKey: string;
  song: ParsedSong;
  initialChars: string[];
}

@Injectable()
export class LyricService implements OnModuleInit {
  private readonly songs: ParsedSong[] = SONGS.map(parseSong).sort(byId);
  private readonly songById = new Map(this.songs.map((song) => [song.id, song]));

  constructor(private readonly repository: LyricSessionRepository) {}

  onModuleInit(): void {
    const errors = validateSongs(SONGS);
    if (errors.length > 0) {
      throw new Error(`题库校验失败：${errors.join('；')}`);
    }
    const testSongs = this.songs.filter((song) => song.id.startsWith(TEST_SONG_PREFIX)).length;
    if (testSongs > 0) {
      console.warn(`[lyric] 题库里还有 ${testSongs} 首测试歌，送审前必须替换为真实歌词`);
    }
  }

  private today(now = new Date()): Today {
    const dateKey = beijingDateKey(now);
    const song = pickDailySong(this.songs, dateKey);
    return { dateKey, song, initialChars: pickInitialChars(song, seededRandom(`${dateKey}:${song.id}`)) };
  }

  private openingBoard(today: Today = this.today()): BoardView {
    return buildBoard(
      { song: today.song, initialChars: today.initialChars, actions: [], status: 'playing' },
      { sessionId: null, mode: 'daily', dateKey: today.dateKey, rank: null },
    );
  }

  private stateOf(record: SessionRecord): GameState {
    const song = this.songById.get(record.songId);
    if (!song) throw new SessionNotFoundError('这首歌已从题库移除');
    return { song, initialChars: record.initialChars, actions: record.actions, status: record.status };
  }

  private boardOf(record: SessionRecord): BoardView {
    return buildBoard(this.stateOf(record), {
      sessionId: record.sessionId,
      mode: record.mode,
      dateKey: record.puzzleDate,
      rank: record.rank,
    });
  }

  /** 对局不可用（不存在、歌被移除、往日的每日对局）时返回对应 notice；可用时返回 null。 */
  private unusable(record: SessionRecord | null, today: Today): Notice | null {
    if (!record || !this.songById.has(record.songId)) return NOTICE_MISSING;
    if (record.mode === 'daily' && record.puzzleDate !== today.dateKey) return NOTICE_NEW_DAY;
    return null;
  }

  async getCardView(sessionId?: string): Promise<CardView> {
    const today = this.today();
    if (!sessionId) return { board: this.openingBoard(today), notice: null };
    if (!UUID_PATTERN.test(sessionId)) return { board: this.openingBoard(today), notice: NOTICE_MISSING };
    let record: SessionRecord | null;
    try {
      record = await withTimeout(this.repository.findBySessionId(sessionId, CARD_TIMEOUT_MS), CARD_TIMEOUT_MS);
    } catch (error: unknown) {
      console.error('[lyric] card session lookup failed', error);
      return { board: this.openingBoard(today), notice: NOTICE_UNAVAILABLE };
    }
    const notice = this.unusable(record, today);
    if (notice || !record) return { board: this.openingBoard(today), notice: notice ?? NOTICE_MISSING };
    return { board: this.boardOf(record), notice: null };
  }

  async getLandingView(sessionId?: string): Promise<LandingView> {
    const today = this.today();
    let record: SessionRecord | null = null;
    let notice: Notice | null = null;
    if (sessionId) {
      record = UUID_PATTERN.test(sessionId) ? await this.repository.findBySessionId(sessionId) : null;
      notice = this.unusable(record, today);
    }
    if (record && !notice) {
      const key = puzzleKey(record.mode, record.puzzleDate, record.songId);
      return {
        board: this.boardOf(record),
        notice: null,
        solvedCountText: solvedCountText(await this.repository.countSolved(key), record.mode),
      };
    }
    const count = await this.repository.countSolved(puzzleKey('daily', today.dateKey, today.song.id));
    return { board: this.openingBoard(today), notice, solvedCountText: solvedCountText(count, 'daily') };
  }

  async guess(body: ActionBody, identity: Identity): Promise<ActionResponse> {
    const text = typeof body.text === 'string' ? body.text : '';
    const sessionId = await this.ensureSession(body.sessionId, identity, (today) => {
      if (extractGuessChars(text, new Set(today.initialChars)).length === 0) {
        throw new LyricInputError('这些字都猜过了');
      }
    });
    this.log('guess', body.source, identity);
    await this.repository.mutate(sessionId, (record) => toMutation(applyGuess(this.stateOf(record), text)), computeRank);
    return { success: true, sessionId };
  }

  async hint(body: ActionBody, identity: Identity): Promise<ActionResponse> {
    const sessionId = await this.ensureSession(body.sessionId, identity, () => undefined);
    this.log('hint', body.source, identity);
    await this.repository.mutate(
      sessionId,
      (record) => toMutation(applyHint(this.stateOf(record), Math.random)),
      computeRank,
    );
    return { success: true, sessionId };
  }

  async giveUp(body: ActionBody, identity: Identity): Promise<ActionResponse> {
    const sessionId = this.requireSessionId(body.sessionId);
    this.log('give-up', body.source, identity);
    await this.repository.mutate(sessionId, (record) => toMutation(giveUp(this.stateOf(record))), computeRank);
    return { success: true, sessionId };
  }

  async random(body: ActionBody, identity: Identity): Promise<ActionResponse> {
    const today = this.today();
    const song = pickRandomSong(this.songs, today.song.id, Math.random);
    const sessionId = randomUUID();
    await this.repository.create({
      sessionId,
      mode: 'random',
      puzzleDate: '',
      songId: song.id,
      initialChars: pickInitialChars(song, Math.random),
      userKey: identity.openid || identity.anonymousOpenid || '',
    });
    this.log('random', body.source, identity);
    return { success: true, sessionId };
  }

  private requireSessionId(value: unknown): string {
    if (typeof value !== 'string' || !UUID_PATTERN.test(value)) {
      throw new LyricInputError('对局 ID 不合法');
    }
    return value;
  }

  /** 有 sessionId 就校验后返回；没有就先做 precheck，再按今日一首新建对局。 */
  private async ensureSession(value: unknown, identity: Identity, precheck: (today: Today) => void): Promise<string> {
    if (value !== undefined && value !== null && value !== '') return this.requireSessionId(value);
    const today = this.today();
    precheck(today);
    const sessionId = randomUUID();
    await this.repository.create({
      sessionId,
      mode: 'daily',
      puzzleDate: today.dateKey,
      songId: today.song.id,
      initialChars: today.initialChars,
      userKey: identity.openid || identity.anonymousOpenid || '',
    });
    return sessionId;
  }

  private log(action: string, source: unknown, identity: Identity): void {
    const from = source === 'card' || source === 'landing' ? source : 'unknown';
    console.log(
      `[lyric] ${action} source=${from} openidTail=${tail(identity.openid)} anonymousTail=${tail(identity.anonymousOpenid)}`,
    );
  }
}
```

- [ ] **Step 2：push**

```bash
interest-card-cli push --message "新增猜歌服务" --caller-agent=claude-code --caller-model=claude-opus-5-5 --json
```

### Task 12：Controller、Module、卡片读接口、注册

**Files:**
- Create: `server/src/lyrics/lyric.controller.ts`、`server/src/lyrics/lyric.module.ts`
- Modify: `server/src/card-data/card-data.{types,service,controller,module}.ts`、`server/src/app.module.ts`

- [ ] **Step 1：`server/src/lyrics/lyric.controller.ts`**

```ts
import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Get,
  Headers,
  HttpCode,
  NotFoundException,
  Post,
  Query,
} from '@nestjs/common';
import { GameOverError, LyricInputError } from './lyric-engine';
import { SessionNotFoundError } from './lyric-session.repository';
import { LyricService } from './lyric.service';
import type { ActionBody, ActionResponse, LandingView } from './lyric.types';

async function mapErrors<T>(task: () => Promise<T>): Promise<T> {
  try {
    return await task();
  } catch (error: unknown) {
    if (error instanceof LyricInputError) throw new BadRequestException(error.message);
    if (error instanceof GameOverError) throw new ConflictException(error.message);
    if (error instanceof SessionNotFoundError) throw new NotFoundException(error.message);
    throw error;
  }
}

/** 写接口（mutation）只返回 sessionId，不返回界面字段；卡面随后刷新 /api/dy_card/data。 */
@Controller('api/lyric')
export class LyricController {
  constructor(private readonly lyric: LyricService) {}

  @Post('guess')
  @HttpCode(200)
  guess(
    @Body() body: ActionBody,
    @Headers('x-tt-openid') openid?: string,
    @Headers('x-tt-anonymous-openid') anonymousOpenid?: string,
  ): Promise<ActionResponse> {
    return mapErrors(() => this.lyric.guess(body ?? {}, { openid, anonymousOpenid }));
  }

  @Post('hint')
  @HttpCode(200)
  hint(
    @Body() body: ActionBody,
    @Headers('x-tt-openid') openid?: string,
    @Headers('x-tt-anonymous-openid') anonymousOpenid?: string,
  ): Promise<ActionResponse> {
    return mapErrors(() => this.lyric.hint(body ?? {}, { openid, anonymousOpenid }));
  }

  @Post('give-up')
  @HttpCode(200)
  giveUp(
    @Body() body: ActionBody,
    @Headers('x-tt-openid') openid?: string,
    @Headers('x-tt-anonymous-openid') anonymousOpenid?: string,
  ): Promise<ActionResponse> {
    return mapErrors(() => this.lyric.giveUp(body ?? {}, { openid, anonymousOpenid }));
  }

  @Post('random')
  @HttpCode(200)
  random(
    @Body() body: ActionBody,
    @Headers('x-tt-openid') openid?: string,
    @Headers('x-tt-anonymous-openid') anonymousOpenid?: string,
  ): Promise<ActionResponse> {
    return mapErrors(() => this.lyric.random(body ?? {}, { openid, anonymousOpenid }));
  }

  /** 落地页读视图（含实时已猜出人数）。 */
  @Get('board')
  board(@Query('sessionId') sessionId?: string): Promise<LandingView> {
    return mapErrors(() => this.lyric.getLandingView(sessionId));
  }
}
```

- [ ] **Step 2：`server/src/lyrics/lyric.module.ts`**

```ts
import { Module } from '@nestjs/common';
import { LyricController } from './lyric.controller';
import { LyricSessionRepository } from './lyric-session.repository';
import { LyricService } from './lyric.service';

@Module({
  controllers: [LyricController],
  providers: [LyricService, LyricSessionRepository],
  exports: [LyricService],
})
export class LyricModule {}
```

- [ ] **Step 3：卡片读接口**

`server/src/card-data/card-data.types.ts` 的 CardData 改为（保留模板里其他导出）：

```ts
import type { CardView } from '../lyrics/lyric.types';

export interface CardData {
  contractVersion: 'lyric-guess/1';
  views: CardView;
  meta: { source: string };
}
```

`server/src/card-data/card-data.service.ts`：照历史卡同名文件的结构（`buildCardData` + `buildDyCardResponse`，后者原样保留模板的错误处理），把 `buildCardData` 换成：

```ts
  constructor(private readonly lyric: LyricService) {}

  /** 不带 sessionId 时不访问数据库；带 sessionId 时按唯一键读一行，限时 1.5 秒。 */
  async buildCardData(_openId?: string, _delegateToken?: string, sessionId?: string): Promise<CardData> {
    return {
      contractVersion: 'lyric-guess/1',
      views: await this.lyric.getCardView(sessionId),
      meta: { source: 'lyric-guess' },
    };
  }
```

`card-data.controller.ts`：照历史卡，给 `getDyCardData` 增加 `@Query('sessionId') sessionId?: string` 并传给 `buildDyCardResponse`。`card-data.module.ts`：`imports: [LyricModule]`。

- [ ] **Step 4：`server/src/app.module.ts`**

照历史卡：`imports: [LyricModule, CardDataModule]`，`controllers: [HealthController]`，去掉模板的示例 controller / service（先确认它们没有被别处引用），保留 `LoggerMiddleware`。

- [ ] **Step 5：push、校验、冒烟**

```bash
interest-card-cli push --message "接通猜歌接口与卡片数据" --caller-agent=claude-code --caller-model=claude-opus-5-5 --json
interest-card-cli verify --json
interest-card-cli logs --json
```

Expected: verify `ok: true`；日志里能看到 `[lyric] 题库里还有 10 首测试歌` 警告，没有启动错误。lint 报错按提示修（常见：`prefer-promise-reject-errors`、未使用变量）。

---

## M4 卡面

### Task 13：卡面数据与写接口服务

**Files:**
- Modify: `opencard/src/services/card-data.ts`
- Create: `opencard/src/services/lyric.ts`、`opencard/src/services/session-store.ts`

- [ ] **Step 1：`opencard/src/services/card-data.ts`**

照历史卡同名文件（`extractOpenCardLoadData`、`resolveCardDataFromLoadData`、`fetchCardData(taro, sessionId?)`、`resolveCardData`），只把契约判断改为：

```ts
  if (record.contractVersion === 'lyric-guess/1' && record.views && typeof record.views === 'object') {
    return parsed as CardData
  }
```

- [ ] **Step 2：`opencard/src/services/session-store.ts`**

先在 `opencard/types` 下确认 `openCardTaro` 的类型声明里有 `getStorageSync` / `setStorageSync` / `removeStorageSync`；没有就在本文件内做最小类型断言，不要改模板类型文件。

```ts
const KEY = 'lyric-guess:session'

export function loadSessionId(taro: openCardTaro): string | null {
  try {
    const value: unknown = taro.getStorageSync(KEY)
    return typeof value === 'string' && value.length > 0 ? value : null
  } catch (error) {
    console.error('[session-store] load failed', error)
    return null
  }
}

export function saveSessionId(taro: openCardTaro, sessionId: string): void {
  try {
    taro.setStorageSync(KEY, sessionId)
  } catch (error) {
    console.error('[session-store] save failed', error)
  }
}

export function clearSessionId(taro: openCardTaro): void {
  try {
    taro.removeStorageSync(KEY)
  } catch (error) {
    console.error('[session-store] clear failed', error)
  }
}
```

- [ ] **Step 3：`opencard/src/services/lyric.ts`**

```ts
import { Network } from '@/network'

interface ActionResponse {
  success?: boolean
  sessionId?: string
  message?: string
}

/** 对局已结束（HTTP 409）。 */
export class GameOverError extends Error {
  constructor(message = '这一局已经结束') {
    super(message)
    this.name = 'GameOverError'
  }
}

/** 输入被服务端拒绝（HTTP 400），message 可直接展示。 */
export class InputRejectedError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'InputRejectedError'
  }
}

function statusOf(value: unknown): number | undefined {
  if (typeof value !== 'object' || value === null) return undefined
  const record = value as Record<string, unknown>
  for (const key of ['statusCode', 'status']) {
    if (typeof record[key] === 'number') return record[key] as number
  }
  for (const key of ['data', 'response', 'error']) {
    const nested = record[key]
    if (typeof nested === 'object' && nested !== null) {
      const inner = nested as Record<string, unknown>
      for (const innerKey of ['statusCode', 'status']) {
        if (typeof inner[innerKey] === 'number') return inner[innerKey] as number
      }
    }
  }
  return undefined
}

function messageOf(value: unknown): string {
  const data = (value as { data?: { message?: unknown } } | null)?.data
  return typeof data?.message === 'string' ? data.message : '输入不合法'
}

function classify(value: unknown): Error | null {
  const status = statusOf(value)
  if (status === 409) return new GameOverError()
  if (status === 400) return new InputRejectedError(messageOf(value))
  return null
}

async function postAction(taro: openCardTaro, path: string, data: Record<string, unknown>): Promise<string> {
  let res: unknown
  try {
    res = await Network.request<ActionResponse>(taro, {
      url: `/api/lyric/${path}`,
      method: 'POST',
      data: { ...data, source: 'card' },
    })
  } catch (error) {
    throw classify(error) ?? error
  }
  const classified = classify(res)
  if (classified) throw classified
  const body = (res as { data?: ActionResponse } | undefined)?.data
  if (!body?.success || typeof body.sessionId !== 'string') throw new Error('提交失败')
  return body.sessionId
}

export function sendGuess(taro: openCardTaro, sessionId: string | null, text: string): Promise<string> {
  return postAction(taro, 'guess', sessionId ? { sessionId, text } : { text })
}

export function sendHint(taro: openCardTaro, sessionId: string | null): Promise<string> {
  return postAction(taro, 'hint', sessionId ? { sessionId } : {})
}

export function sendGiveUp(taro: openCardTaro, sessionId: string): Promise<string> {
  return postAction(taro, 'give-up', { sessionId })
}

export function startRandom(taro: openCardTaro): Promise<string> {
  return postAction(taro, 'random', {})
}
```

- [ ] **Step 4：push**

```bash
interest-card-cli push --message "新增卡面接口服务" --caller-agent=claude-code --caller-model=claude-opus-5-5 --json
```

### Task 14：卡面顶栏与成绩区组件

**Files:**
- Create: `opencard/src/components/board-header.tsx`、`opencard/src/components/result-panel.tsx`
- Modify: `opencard/src/pages/index/index.css`（追加）

宿主底部按钮是「全屏猜歌」，卡内跳落地页的按钮用「看整首」，两者不能同义。

- [ ] **Step 1：`opencard/src/components/board-header.tsx`**

```tsx
import { View, Text } from '@tarojs/components'
import type { BoardView } from '../../card-data/types'

interface BoardHeaderProps {
  board: BoardView
  busy: boolean
  confirmGiveUp: boolean
  onHint: () => void
  onGiveUp: () => void
  onOpenFull: () => void
}

export function BoardHeader({ board, busy, confirmGiveUp, onHint, onGiveUp, onOpenFull }: BoardHeaderProps) {
  const playing = board.status === 'playing'
  const hintEnabled = playing && board.canHint && !busy
  return (
    <View className="board-header">
      <View className="header-info">
        <Text className="header-mode">{board.mode === 'daily' ? `今日 ${board.dateLabel}` : '随机一首'}</Text>
        <Text className="header-count">{`猜了 ${board.guessCount} 次`}</Text>
      </View>
      <View className="header-actions">
        {playing ? (
          <View className={`header-action${hintEnabled ? '' : ' header-action--disabled'}`} onClick={onHint}>
            <Text className="header-action-text">{`提示 ${board.hintsLeft}`}</Text>
          </View>
        ) : null}
        {playing ? (
          <View className={`header-action${confirmGiveUp ? ' header-action--warn' : ''}`} onClick={onGiveUp}>
            <Text className="header-action-text">{confirmGiveUp ? '确认揭晓' : '揭晓'}</Text>
          </View>
        ) : null}
        <View className="header-action" onClick={onOpenFull}>
          <Text className="header-action-text">看整首</Text>
        </View>
      </View>
    </View>
  )
}
```

- [ ] **Step 2：`opencard/src/components/result-panel.tsx`**

歌名、歌手已在上方方块行里揭开，成绩区不再重复。

```tsx
import { View, Text } from '@tarojs/components'
import type { BoardView } from '../../card-data/types'

interface ResultPanelProps {
  board: BoardView
  busy: boolean
  onOpenFull: () => void
  onRandom: () => void
}

export function ResultPanel({ board, busy, onOpenFull, onRandom }: ResultPanelProps) {
  const result = board.result
  if (!result) return null
  const solved = board.status === 'solved'
  return (
    <View className="result-panel">
      <Text className="result-kicker">{solved ? '猜出来了！' : '答案揭晓'}</Text>
      <Text className="result-stat">{solved ? `用了 ${result.guessCount} 次` : `猜了 ${result.guessCount} 次后揭晓`}</Text>
      {solved && result.rankText ? <Text className="result-rank">{result.rankText}</Text> : null}
      <View className="result-actions">
        <View className="result-button result-button--ghost" onClick={onOpenFull}>
          <Text className="result-button-text">看整首</Text>
        </View>
        <View className={`result-button${busy ? ' result-button--busy' : ''}`} onClick={onRandom}>
          <Text className="result-button-text">{busy ? '换歌中…' : '再来一首'}</Text>
        </View>
      </View>
    </View>
  )
}
```

- [ ] **Step 3：追加样式到 `opencard/src/pages/index/index.css`**

```css
.board-header {
  display: flex;
  flex-direction: row;
  align-items: center;
  justify-content: space-between;
  flex-shrink: 0;
  width: 100%;
  margin-bottom: 1vh;
}
.header-info { display: flex; flex-direction: row; align-items: center; flex-shrink: 1; }
.header-mode { font-size: 13px; line-height: 18px; color: #FFFFFF; font-weight: 600; margin-right: 8px; }
.header-count { font-size: 12px; line-height: 18px; color: var(--ktv-muted); }
.header-actions { display: flex; flex-direction: row; align-items: center; flex-shrink: 0; }
.header-action {
  flex-shrink: 0;
  margin-left: 6px;
  padding: 3px 8px;
  border-radius: 10px;
  background-color: var(--ktv-surface);
}
.header-action--disabled { opacity: 0.4; }
.header-action--warn { background-color: rgba(255, 107, 139, 0.3); }
.header-action-text { font-size: 12px; line-height: 16px; color: #FFFFFF; }

.result-panel {
  flex-grow: 1;
  flex-shrink: 1;
  flex-basis: 0;
  min-height: 0;
  display: flex;
  flex-direction: column;
  justify-content: center;
  width: 100%;
}
.result-kicker { font-size: 20px; line-height: 28px; font-weight: 700; color: var(--ktv-lit); }
.result-stat { font-size: 14px; line-height: 20px; color: #FFFFFF; margin-top: 0.8vh; }
.result-rank { font-size: 14px; line-height: 20px; color: var(--ktv-fresh); margin-top: 0.6vh; }
.result-actions { display: flex; flex-direction: row; margin-top: 2vh; }
.result-button {
  flex-grow: 1;
  flex-shrink: 1;
  flex-basis: 0;
  height: 38px;
  border-radius: 8px;
  background-color: var(--ktv-accent);
  display: flex;
  align-items: center;
  justify-content: center;
  margin-left: 8px;
}
.result-button--ghost { background-color: var(--ktv-surface); margin-left: 0; }
.result-button--busy { opacity: 0.6; }
.result-button-text { font-size: 15px; color: #FFFFFF; font-weight: 600; }
```

- [ ] **Step 4：push**

```bash
interest-card-cli push --message "新增顶栏与成绩区" --caller-agent=claude-code --caller-model=claude-opus-5-5 --json
```

### Task 15：卡面页面 `index.tsx`（替换原型）

**Files:**
- Modify: `opencard/src/pages/index/index.tsx`（整体重写）
- Delete: `opencard/src/lib/mock-board.ts`

- [ ] **Step 1：重写 `opencard/src/pages/index/index.tsx`**

```tsx
import { useCallback, useEffect, useRef, useState } from 'react'
import { View, Text } from '@tarojs/components'
import { useLoad, useCardTaro, useReady, useDidShow } from '@tarojs/taro'
import { navigateToMiniProgram } from '@open-dy/vibecoding-sdk-opencard/interest-card/runtime/opencard'
import {
  extractOpenCardLoadData,
  fetchCardData,
  resolveCardData,
  type BoardView,
  type CardData,
  type OpenCardLoadData,
} from '@/services/card-data'
import { GameOverError, InputRejectedError, sendGiveUp, sendGuess, sendHint, startRandom } from '@/services/lyric'
import { clearSessionId, loadSessionId, saveSessionId } from '@/services/session-store'
import { MAX_GUESS_CHARS, inputLength, newGuessChars } from '@/lib/guess-input'
import { FALLBACK_PER_ROW, FALLBACK_ROWS, measureLayout, toDisplayRows } from '@/lib/board-layout'
import { BoardHeader } from '@/components/board-header'
import { CellRow } from '@/components/cell-row'
import { GuessBar, type Feedback } from '@/components/guess-bar'
import { ResultPanel } from '@/components/result-panel'
import './index.css'

// APP_ID 由构建阶段注入，空值不预加载。
const miniAppPreloadAppList = [APP_ID].filter((id) => id.length > 0)
const GIVE_UP_CONFIRM_MS = 3000

type Phase = 'loading' | 'error' | 'ready'

interface RectLike {
  width?: number
  height?: number
}

function feedbackOf(board: BoardView): Feedback | null {
  return board.lastGuess ? { kind: 'result', hits: board.lastGuess.hits, misses: board.lastGuess.misses } : null
}

export default function IndexPage() {
  const taroRef = useRef<openCardTaro>()
  const mountedRef = useRef(true)
  const busyRef = useRef(false)
  const bootstrappedRef = useRef(false)
  const loadDataRef = useRef<OpenCardLoadData>()
  const retryRef = useRef<(() => void) | null>(null)
  const giveUpTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const miniAppReadyRef = useRef(false)
  const miniAppShownRef = useRef(false)
  const miniAppPreloadAttemptedRef = useRef(false)

  const [phase, setPhase] = useState<Phase>('loading')
  const [board, setBoard] = useState<BoardView | null>(null)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [feedback, setFeedback] = useState<Feedback | null>(null)
  const [confirmGiveUp, setConfirmGiveUp] = useState(false)
  const [layout, setLayout] = useState({ perRow: FALLBACK_PER_ROW, rows: FALLBACK_ROWS })

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      if (giveUpTimerRef.current) clearTimeout(giveUpTimerRef.current)
    }
  }, [])

  const applyCardData = useCallback((data: CardData | null): boolean => {
    if (!mountedRef.current) return false
    if (!data) {
      setPhase('error')
      return false
    }
    const notice = data.views.notice
    if (notice?.kind === 'missing' && taroRef.current) clearSessionId(taroRef.current)
    setBoard(data.views.board)
    setFeedback(notice ? { kind: 'info', text: notice.text } : feedbackOf(data.views.board))
    setPhase('ready')
    return true
  }, [])

  const bootstrapCardData = useCallback(async () => {
    const taro = taroRef.current
    if (!taro) return
    const stored = loadSessionId(taro)
    applyCardData(stored ? await fetchCardData(taro, stored) : await resolveCardData(taro, loadDataRef.current))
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

  const tryPreloadMiniApps = useCallback(() => {
    if (miniAppPreloadAttemptedRef.current || !miniAppReadyRef.current || !miniAppShownRef.current) return
    const taro = taroRef.current
    if (!taro) return
    miniAppPreloadAttemptedRef.current = true
    if (miniAppPreloadAppList.length === 0) return
    if (typeof taro?.preloadMiniApp !== 'function') return
    try {
      void Promise.resolve(taro.preloadMiniApp({ appList: miniAppPreloadAppList })).catch(() => undefined)
    } catch {
      // best-effort
    }
  }, [])

  useCardTaro((taro) => {
    taroRef.current = taro
    tryBootstrapCardData()
    tryPreloadMiniApps()
  })

  useReady(() => {
    miniAppReadyRef.current = true
    tryPreloadMiniApps()
  })

  useDidShow(() => {
    miniAppShownRef.current = true
    tryPreloadMiniApps()
  })

  /** 歌词窗口实测：用第一行歌词的实际高度换算缩放，算出每行格数与可放下的行数。 */
  useEffect(() => {
    if (phase !== 'ready' || board?.status !== 'playing') return
    const taro = taroRef.current
    if (!taro || typeof taro.createSelectorQuery !== 'function') return
    try {
      taro
        .createSelectorQuery()
        .select('#lyric-window')
        .boundingClientRect()
        .select('#lyric-row-0')
        .boundingClientRect()
        .exec((res: unknown) => {
          if (!mountedRef.current || !Array.isArray(res)) return
          const windowRect = (res[0] ?? null) as RectLike | null
          const rowRect = (res[1] ?? null) as RectLike | null
          if (!windowRect || !rowRect) return
          const next = measureLayout(
            { width: windowRect.width ?? 0, height: windowRect.height ?? 0 },
            { height: rowRect.height ?? 0 },
          )
          if (next) setLayout((prev) => (prev.perRow === next.perRow && prev.rows === next.rows ? prev : next))
        })
    } catch (error) {
      console.error('[layout] measure failed', error)
    }
  }, [phase, board?.status])

  const refresh = useCallback(
    async (sessionId: string) => {
      const taro = taroRef.current
      if (!taro) return
      const data = await fetchCardData(taro, sessionId)
      if (!mountedRef.current) return
      if (data) {
        retryRef.current = null
        applyCardData(data)
        return
      }
      retryRef.current = () => {
        void refresh(sessionId)
      }
      setFeedback({ kind: 'error', text: '结果没刷新出来，点这里重试' })
    },
    [applyCardData],
  )

  /** 执行一次写操作：成功后保存 sessionId 并刷新卡片数据。 */
  const runAction = useCallback(
    async (action: (taro: openCardTaro) => Promise<string>, onSuccess?: () => void) => {
      const taro = taroRef.current
      if (!taro || busyRef.current) return
      busyRef.current = true
      setBusy(true)
      try {
        const sessionId = await action(taro)
        saveSessionId(taro, sessionId)
        onSuccess?.()
        await refresh(sessionId)
      } catch (error) {
        if (!mountedRef.current) return
        if (error instanceof InputRejectedError) {
          setFeedback({ kind: 'info', text: error.message })
        } else if (error instanceof GameOverError) {
          const sessionId = board?.sessionId
          if (sessionId) await refresh(sessionId)
        } else {
          console.error('[lyric] action failed', error)
          setFeedback({ kind: 'error', text: '没提交成功，再试一次' })
        }
      } finally {
        busyRef.current = false
        if (mountedRef.current) setBusy(false)
      }
    },
    [board?.sessionId, refresh],
  )

  const handleReload = useCallback(async () => {
    const taro = taroRef.current
    if (!taro || busyRef.current) return
    busyRef.current = true
    try {
      setPhase('loading')
      const stored = loadSessionId(taro)
      applyCardData(await fetchCardData(taro, stored ?? undefined))
    } finally {
      busyRef.current = false
    }
  }, [applyCardData])

  const handleGuess = useCallback(() => {
    if (!board || board.status !== 'playing') return
    const value = text.trim()
    const length = inputLength(value)
    if (length === 0) {
      setFeedback({ kind: 'info', text: '先输入要猜的字' })
      return
    }
    if (length > MAX_GUESS_CHARS) {
      setFeedback({ kind: 'info', text: `一次最多猜 ${MAX_GUESS_CHARS} 个字` })
      return
    }
    if (newGuessChars(value, board.knownChars).length === 0) {
      setFeedback({ kind: 'info', text: '这些字都猜过了' })
      setText('')
      return
    }
    void runAction((taro) => sendGuess(taro, board.sessionId, value), () => setText(''))
  }, [board, text, runAction])

  const handleHint = useCallback(() => {
    if (!board || !board.canHint) return
    void runAction((taro) => sendHint(taro, board.sessionId))
  }, [board, runAction])

  const handleGiveUp = useCallback(() => {
    if (!board || board.status !== 'playing') return
    if (!confirmGiveUp) {
      setConfirmGiveUp(true)
      setFeedback({ kind: 'info', text: '再点一次「确认揭晓」就公布答案' })
      if (giveUpTimerRef.current) clearTimeout(giveUpTimerRef.current)
      giveUpTimerRef.current = setTimeout(() => {
        if (mountedRef.current) setConfirmGiveUp(false)
      }, GIVE_UP_CONFIRM_MS)
      return
    }
    setConfirmGiveUp(false)
    const sessionId = board.sessionId
    if (!sessionId) {
      // 还没有对局（一次没猜）：先用提示建局不合适，直接提示先猜一次。
      setFeedback({ kind: 'info', text: '先猜一个字再揭晓吧' })
      return
    }
    void runAction((taro) => sendGiveUp(taro, sessionId))
  }, [board, confirmGiveUp, runAction])

  const handleRandom = useCallback(() => {
    void runAction((taro) => startRandom(taro))
  }, [runAction])

  const handleOpenFull = useCallback(() => {
    const taro = taroRef.current
    if (!taro) return
    const sessionId = board?.sessionId
    void navigateToMiniProgram(taro, {
      path: sessionId ? `pages/index/index?sessionId=${encodeURIComponent(sessionId)}` : 'pages/index/index',
    })
  }, [board?.sessionId])

  const handleFeedbackTap = useCallback(() => {
    retryRef.current?.()
  }, [])

  const titleLine = board?.lines.find((line) => line.role === 'title')
  const artistLine = board?.lines.find((line) => line.role === 'artist')
  const lyricRows = board
    ? toDisplayRows(
        board.lines.filter((line) => line.role === 'lyric'),
        layout.perRow,
      ).slice(0, layout.rows)
    : []

  return (
    <View className="widget-root" __lynx_timing_flag="__lynx_timing_actual_fmp">
      {phase === 'loading' ? (
        <View className="widget-body widget-adaptive">
          <Text className="widget-state-message">正在调音…</Text>
        </View>
      ) : null}
      {phase === 'error' ? (
        <View className="widget-body widget-adaptive">
          <Text className="widget-state-message">歌词没加载出来</Text>
          <View className="state-retry" onClick={handleReload}>
            <Text className="state-retry-text">点此重试</Text>
          </View>
        </View>
      ) : null}
      {phase === 'ready' && board ? (
        <View className="widget-body board">
          <BoardHeader
            board={board}
            busy={busy}
            confirmGiveUp={confirmGiveUp}
            onHint={handleHint}
            onGiveUp={handleGiveUp}
            onOpenFull={handleOpenFull}
          />
          {titleLine ? <CellRow cells={titleLine.cells} size="title" /> : null}
          {artistLine ? <CellRow cells={artistLine.cells} size="artist" /> : null}
          {board.status === 'playing' ? (
            <View id="lyric-window" className="lyric-window">
              {lyricRows.map((row, index) => (
                <CellRow key={row.key} id={index === 0 ? 'lyric-row-0' : undefined} cells={row.cells} size="lyric" />
              ))}
            </View>
          ) : null}
          {board.status === 'playing' ? (
            <Text className="lyric-progress">{`全曲已揭开 ${board.revealedCount}/${board.totalCount} 字`}</Text>
          ) : null}
          {board.status === 'playing' ? (
            <GuessBar
              value={text}
              busy={busy}
              feedback={feedback}
              wrongChars={board.wrongChars}
              onInput={setText}
              onSubmit={handleGuess}
              onFeedbackTap={handleFeedbackTap}
            />
          ) : (
            <ResultPanel board={board} busy={busy} onOpenFull={handleOpenFull} onRandom={handleRandom} />
          )}
        </View>
      ) : null}
    </View>
  )
}
```

`.state-retry`、`.state-retry-text` 照历史卡 `opencard/src/pages/index/index.css` 的同名规则追加。

- [ ] **Step 2：删除 `opencard/src/lib/mock-board.ts`**，全局搜索确认没有引用。

- [ ] **Step 3：push、校验、截图验收**

```bash
interest-card-cli push --message "卡面接通真实对局" --caller-agent=claude-code --caller-model=claude-opus-5-5 --json
interest-card-cli verify --json
interest-card-cli browser open --shot card
```

在沙箱浏览器里（`douyin-interest-card-browser` skill 的 `act` / `snap` / `read`）依次操作并截图：开局 → 猜一个命中的字 → 猜一个不在歌里的字 → 提示一次 → 输入歌名猜出（歌名从 `server/src/lyrics/bank/songs.ts` 里按今日轮换的那首查）→ 再来一首 → 揭晓（点两次）。每张图检查：方块不溢出、歌词窗口只显示整行、输入栏可见、反馈正确、结束态按钮可点。槽高 300 / 436 两档都截。网页预览不能输入时，用 `browser act` 的输入能力或直接请求接口 + 刷新卡片完成状态切换，并在报告里写明。

---

## M5 落地页

### Task 16：落地页接口、存储与组件

**Files:**
- Create: `src/services/lyric.ts`、`src/lib/session-store.ts`
- Create: `src/components/lyric-board.tsx`、`src/components/guess-dock.tsx`
- Modify: `src/app.config.ts`

- [ ] **Step 1：`src/services/lyric.ts`**

```ts
import { Network } from '@/network'

export type Cell = { t: 'h' } | { t: 'c'; ch: string; fresh?: boolean } | { t: 'p'; ch: string }
export interface BoardLine {
  role: 'title' | 'artist' | 'lyric'
  cells: Cell[]
}
export interface BoardView {
  sessionId: string | null
  mode: 'daily' | 'random'
  dateLabel: string
  status: 'playing' | 'solved' | 'given_up'
  lines: BoardLine[]
  guessCount: number
  hintsLeft: number
  canHint: boolean
  wrongChars: string[]
  knownChars: string[]
  revealedCount: number
  totalCount: number
  lastGuess: { hits: { ch: string; count: number }[]; misses: string[] } | null
  result: { title: string; artist: string; guessCount: number; rankText: string } | null
}
export interface Notice {
  kind: 'missing' | 'unavailable'
  text: string
}
export interface LandingView {
  board: BoardView
  notice: Notice | null
  solvedCountText: string
}

export class GameOverError extends Error {
  constructor(message = '这一局已经结束') {
    super(message)
    this.name = 'GameOverError'
  }
}

export class InputRejectedError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'InputRejectedError'
  }
}

interface RawResponse {
  statusCode?: number
  data?: unknown
}

function classify(res: RawResponse): Error | null {
  const body = (res.data ?? {}) as { statusCode?: number; message?: unknown }
  const status = res.statusCode ?? body.statusCode
  if (status === 409) return new GameOverError()
  if (status === 400) return new InputRejectedError(typeof body.message === 'string' ? body.message : '输入不合法')
  if (typeof status === 'number' && status >= 400) return new Error(`请求失败（${status}）`)
  return null
}

export async function fetchBoard(sessionId?: string | null): Promise<LandingView> {
  const query = sessionId ? `?sessionId=${encodeURIComponent(sessionId)}` : ''
  const res = (await Network.request({ url: `/api/lyric/board${query}`, method: 'GET' })) as RawResponse
  const failure = classify(res)
  if (failure) throw failure
  const body = res.data as LandingView | undefined
  if (!body?.board || !Array.isArray(body.board.lines)) throw new Error('取题失败')
  return body
}

async function postAction(path: string, data: Record<string, unknown>): Promise<string> {
  const res = (await Network.request({
    url: `/api/lyric/${path}`,
    method: 'POST',
    data: { ...data, source: 'landing' },
  })) as RawResponse
  const failure = classify(res)
  if (failure) throw failure
  const body = res.data as { success?: boolean; sessionId?: string } | undefined
  if (!body?.success || typeof body.sessionId !== 'string') throw new Error('提交失败')
  return body.sessionId
}

export const sendGuess = (sessionId: string | null, text: string) =>
  postAction('guess', sessionId ? { sessionId, text } : { text })
export const sendHint = (sessionId: string | null) => postAction('hint', sessionId ? { sessionId } : {})
export const sendGiveUp = (sessionId: string) => postAction('give-up', { sessionId })
export const startRandom = () => postAction('random', {})
```

先读 `src/network.ts` 确认 `Network.request` 在 4xx 时是 resolve（带 `statusCode`）还是 reject；若 reject，在 `fetchBoard` / `postAction` 外包 try/catch，把错误对象交给 `classify`（错误对象上的 `statusCode` / `data`）。

- [ ] **Step 2：`src/lib/session-store.ts`**

```ts
import Taro from '@tarojs/taro'

const KEY = 'lyric-guess:landing-session'

export function loadSessionId(): string | null {
  try {
    const value: unknown = Taro.getStorageSync(KEY)
    return typeof value === 'string' && value.length > 0 ? value : null
  } catch {
    return null
  }
}

export function saveSessionId(sessionId: string): void {
  try {
    Taro.setStorageSync(KEY, sessionId)
  } catch (error) {
    console.error('[session-store] save failed', error)
  }
}

export function clearSessionId(): void {
  try {
    Taro.removeStorageSync(KEY)
  } catch (error) {
    console.error('[session-store] clear failed', error)
  }
}
```

- [ ] **Step 3：`src/components/lyric-board.tsx`**

落地页用 Tailwind（不写固定 px 的任意值；边框要加 `border-solid` 才会显示）。

```tsx
import { View, Text } from '@tarojs/components'
import type { BoardLine, Cell } from '@/services/lyric'

const SIZE: Record<BoardLine['role'], string> = {
  title: 'w-8 h-8 text-lg',
  artist: 'w-6 h-6 text-sm',
  lyric: 'w-6 h-6 text-base',
}

function BoardCell({ cell, role }: { cell: Cell; role: BoardLine['role'] }) {
  if (cell.t === 'h') {
    return <View className={`${SIZE[role]} rounded bg-white/10 border border-solid border-white/15`} />
  }
  const color = cell.t === 'p' ? 'text-white/50' : cell.fresh ? 'text-cyan-300 animate-cell-lit' : 'text-amber-200'
  return (
    <View className={`${SIZE[role]} flex items-center justify-center`}>
      <Text className={`${color} font-semibold`}>{cell.ch}</Text>
    </View>
  )
}

export function LyricBoard({ lines }: { lines: BoardLine[] }) {
  return (
    <View className="flex flex-col gap-1">
      {lines.map((line, lineIndex) => (
        <View
          key={lineIndex}
          className={`flex flex-row flex-wrap gap-0.5 ${line.role === 'artist' ? 'mb-3' : ''} ${line.role === 'title' ? 'mb-1' : ''}`}
        >
          {line.cells.map((cell, cellIndex) => (
            <BoardCell key={cellIndex} cell={cell} role={line.role} />
          ))}
        </View>
      ))}
    </View>
  )
}
```

在 `src/app.css` 追加 `animate-cell-lit` 用到的 keyframes（与卡面同参数：220ms，透明度 0→1、缩放 1.3→1），写法照历史卡 `src/app.css` 里已有的 keyframes 段。

- [ ] **Step 4：`src/components/guess-dock.tsx`**

落地页的输入框和按钮必须用 SDK 组件（ESLint 会拦 `@tarojs/components` 的 `Input` / `Button`）。

```tsx
import { View, Text } from '@tarojs/components'
import { Input } from '@open-dy/vibecoding-sdk-taro/ui/input'
import { Button } from '@open-dy/vibecoding-sdk-taro/ui/button'

export type DockFeedback =
  | { kind: 'result'; hits: { ch: string; count: number }[]; misses: string[] }
  | { kind: 'info' | 'error'; text: string }

interface GuessDockProps {
  value: string
  busy: boolean
  feedback: DockFeedback | null
  onInput: (value: string) => void
  onSubmit: () => void
}

function FeedbackLine({ feedback }: { feedback: DockFeedback | null }) {
  if (!feedback) return <Text className="text-sm text-white/50">每次可以猜 1～10 个字</Text>
  if (feedback.kind !== 'result') {
    return <Text className={`text-sm ${feedback.kind === 'error' ? 'text-rose-400' : 'text-white'}`}>{feedback.text}</Text>
  }
  return (
    <View className="flex flex-row flex-wrap gap-2 justify-center">
      {feedback.hits.map((hit) => (
        <Text key={`hit-${hit.ch}`} className="text-sm text-cyan-300">{`${hit.ch} 揭开 ${hit.count} 处`}</Text>
      ))}
      {feedback.misses.map((ch) => (
        <Text key={`miss-${ch}`} className="text-sm text-rose-400">{`${ch} 不在歌里`}</Text>
      ))}
    </View>
  )
}

export function GuessDock({ value, busy, feedback, onInput, onSubmit }: GuessDockProps) {
  return (
    <View className="fixed left-0 right-0 bottom-0 px-4 pt-3 pb-6 bg-neutral-950/95 border-t border-solid border-white/10">
      <View className="flex items-center justify-center mb-2">
        <FeedbackLine feedback={feedback} />
      </View>
      <View className="flex flex-row items-center gap-2">
        <Input
          className="flex-1 bg-white/10 border-white/20 text-white"
          value={value}
          maxlength={40}
          placeholder="输入 1～10 个字"
          confirmType="send"
          confirmHold
          onInput={(event) => onInput(event.detail.value)}
          onConfirm={onSubmit}
        />
        <Button className="w-20 bg-fuchsia-500 text-white" size="lg" onClick={onSubmit}>
          {busy ? '判定中' : '猜'}
        </Button>
      </View>
    </View>
  )
}
```

`Input` / `Button` 的属性名以 `sdk-docs/taro/sdk-api/ui/input/Input.md`、`button/Button.md` 为准；不支持的属性删掉。

- [ ] **Step 5：`src/app.config.ts`**

`pages: ['pages/index/index']`；`window.navigationStyle: 'custom'`，`navigationBarBackgroundColor: '#120d1a'`，`navigationBarTitleText: '逐字猜歌名'`，`navigationBarTextStyle: 'white'`（其余模板字段保留）。

- [ ] **Step 6：push**

```bash
interest-card-cli push --message "新增落地页接口与组件" --caller-agent=claude-code --caller-model=claude-opus-5-5 --json
```

### Task 17：落地页页面

**Files:** Modify `src/pages/index/index.tsx`（整体重写）

- [ ] **Step 1：实现**

先确认模板里有 `src/components/custom-nav-space.tsx` 和 `src/hooks/use-custom-nav-layout.ts`；没有就从历史卡复制。

```tsx
import { useCallback, useRef, useState } from 'react'
import { View, Text } from '@tarojs/components'
import { useLoad, useRouter } from '@tarojs/taro'
import { CustomNavSpace } from '@/components/custom-nav-space'
import { LyricBoard } from '@/components/lyric-board'
import { GuessDock, type DockFeedback } from '@/components/guess-dock'
import { clearSessionId, loadSessionId, saveSessionId } from '@/lib/session-store'
import {
  GameOverError,
  InputRejectedError,
  fetchBoard,
  sendGiveUp,
  sendGuess,
  sendHint,
  startRandom,
  type LandingView,
} from '@/services/lyric'

const MAX_GUESS_CHARS = 10

function feedbackOf(view: LandingView): DockFeedback | null {
  if (view.notice) return { kind: 'info', text: view.notice.text }
  const last = view.board.lastGuess
  return last ? { kind: 'result', hits: last.hits, misses: last.misses } : null
}

export default function IndexPage() {
  const router = useRouter()
  const busyRef = useRef(false)
  const [view, setView] = useState<LandingView | null>(null)
  const [loadError, setLoadError] = useState(false)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [feedback, setFeedback] = useState<DockFeedback | null>(null)
  const [confirmGiveUp, setConfirmGiveUp] = useState(false)
  const [showRules, setShowRules] = useState(false)

  const apply = useCallback((next: LandingView) => {
    if (next.notice?.kind === 'missing') clearSessionId()
    if (next.board.sessionId) saveSessionId(next.board.sessionId)
    setView(next)
    setFeedback(feedbackOf(next))
    setLoadError(false)
  }, [])

  const load = useCallback(
    async (sessionId: string | null) => {
      try {
        apply(await fetchBoard(sessionId))
      } catch (error) {
        console.error('[landing] load failed', error)
        setLoadError(true)
      }
    },
    [apply],
  )

  useLoad(() => {
    const fromCard = typeof router.params.sessionId === 'string' ? decodeURIComponent(router.params.sessionId) : ''
    void load(fromCard || loadSessionId())
  })

  const run = useCallback(
    async (action: () => Promise<string>, onSuccess?: () => void) => {
      if (busyRef.current) return
      busyRef.current = true
      setBusy(true)
      try {
        const sessionId = await action()
        saveSessionId(sessionId)
        onSuccess?.()
        apply(await fetchBoard(sessionId))
      } catch (error) {
        if (error instanceof InputRejectedError) {
          setFeedback({ kind: 'info', text: error.message })
        } else if (error instanceof GameOverError) {
          await load(view?.board.sessionId ?? null)
        } else {
          console.error('[landing] action failed', error)
          setFeedback({ kind: 'error', text: '没提交成功，再试一次' })
        }
      } finally {
        busyRef.current = false
        setBusy(false)
      }
    },
    [apply, load, view?.board.sessionId],
  )

  const board = view?.board
  const playing = board?.status === 'playing'

  const handleGuess = useCallback(() => {
    if (!board || !playing) return
    const value = text.trim()
    const length = Array.from(value).length
    if (length === 0) return setFeedback({ kind: 'info', text: '先输入要猜的字' })
    if (length > MAX_GUESS_CHARS) return setFeedback({ kind: 'info', text: `一次最多猜 ${MAX_GUESS_CHARS} 个字` })
    void run(() => sendGuess(board.sessionId, value), () => setText(''))
  }, [board, playing, text, run])

  const handleHint = useCallback(() => {
    if (board?.canHint) void run(() => sendHint(board.sessionId))
  }, [board, run])

  const handleGiveUp = useCallback(() => {
    const sessionId = board?.sessionId
    if (!playing) return
    if (!sessionId) return setFeedback({ kind: 'info', text: '先猜一个字再揭晓吧' })
    if (!confirmGiveUp) {
      setConfirmGiveUp(true)
      return setFeedback({ kind: 'info', text: '再点一次「确认揭晓」就公布答案' })
    }
    setConfirmGiveUp(false)
    void run(() => sendGiveUp(sessionId))
  }, [board?.sessionId, playing, confirmGiveUp, run])

  const handleRandom = useCallback(() => {
    void run(() => startRandom())
  }, [run])

  if (loadError) {
    return (
      <View className="min-h-screen bg-neutral-950 px-4">
        <CustomNavSpace />
        <View className="mt-24 flex flex-col items-center gap-3" onClick={() => void load(loadSessionId())}>
          <Text className="text-white">歌词没加载出来</Text>
          <Text className="text-fuchsia-400">点此重试</Text>
        </View>
      </View>
    )
  }

  if (!board || !view) {
    return (
      <View className="min-h-screen bg-neutral-950 px-4">
        <CustomNavSpace />
        <Text className="mt-24 block text-center text-white/70">正在调音…</Text>
      </View>
    )
  }

  return (
    <View className="min-h-screen bg-neutral-950 px-4 pb-40">
      <CustomNavSpace />
      <View className="flex flex-row items-center justify-between py-3">
        <View className="flex flex-col">
          <Text className="text-white font-semibold">{board.mode === 'daily' ? `今日一首 ${board.dateLabel}` : '随机一首'}</Text>
          <Text className="text-xs text-white/60">{`猜了 ${board.guessCount} 次 · ${view.solvedCountText}`}</Text>
        </View>
        <View className="flex flex-row gap-2">
          {playing ? (
            <Text className={`text-sm px-3 py-1 rounded-full bg-white/10 ${board.canHint && !busy ? 'text-white' : 'text-white/40'}`} onClick={handleHint}>
              {`提示 ${board.hintsLeft}`}
            </Text>
          ) : null}
          {playing ? (
            <Text className={`text-sm px-3 py-1 rounded-full ${confirmGiveUp ? 'bg-rose-500/40' : 'bg-white/10'} text-white`} onClick={handleGiveUp}>
              {confirmGiveUp ? '确认揭晓' : '揭晓'}
            </Text>
          ) : null}
          <Text className="text-sm px-3 py-1 rounded-full bg-white/10 text-white" onClick={() => setShowRules(!showRules)}>
            玩法
          </Text>
        </View>
      </View>

      {showRules ? (
        <View className="mb-3 rounded-lg bg-white/5 p-3">
          <Text className="text-sm text-white/80 leading-relaxed">
            歌名、歌手和歌词都遮住了。每次输入 1～10 个字，猜中的字会在整首歌里全部亮起，猜错的字记在下方。歌名那一行全部亮起就算猜出。每局有 3 次免费提示，用一次算猜一次。
          </Text>
        </View>
      ) : null}

      {!playing && board.result ? (
        <View className="mb-4 rounded-lg bg-white/5 p-4">
          <Text className="block text-lg font-bold text-amber-200">{board.status === 'solved' ? '猜出来了！' : '答案揭晓'}</Text>
          <Text className="block text-white mt-1">{`《${board.result.title}》 ${board.result.artist}`}</Text>
          <Text className="block text-sm text-white/80 mt-1">
            {board.status === 'solved' ? `用了 ${board.result.guessCount} 次` : `猜了 ${board.result.guessCount} 次后揭晓`}
          </Text>
          {board.result.rankText ? <Text className="block text-sm text-cyan-300 mt-1">{board.result.rankText}</Text> : null}
          <Text className="block mt-3 text-center rounded-lg bg-fuchsia-500 py-2 text-white" onClick={handleRandom}>
            {busy ? '换歌中…' : '再来一首'}
          </Text>
        </View>
      ) : null}

      <LyricBoard lines={board.lines} />

      {board.wrongChars.length > 0 ? (
        <View className="mt-4 flex flex-row flex-wrap gap-1">
          {board.wrongChars.map((ch) => (
            <Text key={ch} className="px-2 py-0.5 rounded bg-rose-500/20 text-rose-400 text-sm">
              {ch}
            </Text>
          ))}
        </View>
      ) : null}

      {playing ? (
        <GuessDock value={text} busy={busy} feedback={feedback} onInput={setText} onSubmit={handleGuess} />
      ) : null}
    </View>
  )
}
```

点击元素若 lint 要求用 SDK `Button`，把顶部操作和「再来一首」换成 `Button`（`variant="ghost"` / 默认），文案不变。

- [ ] **Step 2：push、校验、截图**

```bash
interest-card-cli push --message "新增落地页" --caller-agent=claude-code --caller-model=claude-opus-5-5 --json
interest-card-cli verify --json
interest-card-cli browser open --page landing --shot landing
```

在沙箱浏览器里走：今日一首开局 → 猜中 → 猜错 → 提示 → 猜出 → 再来一首 → 揭晓。另用卡面某局的 sessionId 打开 `pages/index/index?sessionId=<id>`，确认进度与卡面一致；用随便一个 UUID 打开，确认回到今日一首并显示「上一局没找到」。

---

## M6 素材与外壳

### Task 18：feed-card.json、名称简介

**Files:** Modify `feed/custom-card-schema.json`（只同步 `BgmConfig`）、`feed/feed-card.json`（只改目标字段）

- [ ] **Step 1：同步 Schema 的 `BgmConfig`**（从 `.agents/skills/douyin-interest-card-generate/templates/taro/feed/custom-card-schema.json` 原样复制 `properties.BgmConfig`；新模板已有就跳过）。
- [ ] **Step 2：用 JSON 解析后只改这些字段再写回**

| 字段 | 新值 |
|---|---|
| `PlanName` | `信息流推荐 - 逐字猜歌名投放计划` |
| `Button` | `全屏猜歌` |
| `RecommendReasonPrefix` | `逐字猜出` |
| `RecommendReasonSuffix` | `隐藏歌名` |
| `BgmConfig` | `{ "auto_play": true, "landing_behavior": "pause", "bgm_ducking_volume": 0.2 }` |

- [ ] **Step 3：保存名称与简介**

```bash
interest-card-cli publish config --name "逐字猜歌名" --summary "歌名歌词全被遮住，每次猜几个字，猜中的字整首亮起，看你几次能猜出这首歌。" --json
```

- [ ] **Step 4：push、校验**（`PageURL` 为空的报错属预期，Task 19 处理）

```bash
interest-card-cli push --message "更新卡片外壳配置" --caller-agent=claude-code --caller-model=claude-opus-5-5 --json
interest-card-cli verify --json
```

### Task 19：一条 reply 交平台生成素材与保存资料（放后台）

- [ ] **Step 1：读** `~/.agents/skills/douyin-interest-card-cli/references/platform-batch.md`、`card-background.md`、`basic-info.md` 和工程内 `bgm-pe.md`；配乐风格名须在 `bgm-pe.md`「30 个常用风格速查」里，不在就换成最接近的。
- [ ] **Step 2：发 reply**

```text
这条消息里有几件互不相关的事，按编号各做一次。它们互不依赖，能同时调用工具就同时调用，不要一件做完再开始下一件。不要读或改项目代码和任何文件（包括 feed/feed-card.json），不要调用 done，不要启动或校验项目。
1. 兴趣卡背景图：按 design skill 的 widget.md「背景图四步」完整执行，第①步按下面的画面描述生成 16:9 横图，只生成一次。画面描述：夜晚的 KTV 包厢，一块发着柔光的大屏幕上浮着一排排模糊的方块字幕，洋红与青色的霓虹灯光在深紫黑的墙面上晕开，桌上有麦克风的剪影，氛围温暖热闹；画面中没有可辨认的文字、没有人物正脸、没有任何品牌标识。
2. 配乐：按下面的配乐说明生成一首纯器乐，不要歌词，曲名用「字幕亮起」，只生成一次。配乐说明：Playful lo-fi pop groove for a word-guessing card, 92 BPM, F major. Soft electric piano plays a bouncy hook, mellow synth bass walks underneath, light finger snaps and brushed drums keep a relaxed beat, short glockenspiel sparkles answer the hook. Cheerful, curious, low to medium energy, never covering voices or sound effects. Warm, clean mix. 16 bars, about 42 seconds, loop-friendly ending that flows back into the start.
3. 基础信息：用 microapp_get_data_info 读取当前 AppID 的资料；按下面的描述生成一张方形图标，只生成一次，用它的地址作为 appIcon。图标描述：深紫黑背景正中一个圆角话筒剪影，话筒网罩由一格格方块组成，其中几格亮起暖黄色、一格亮起青色，主体占画面七成，不含任何文字，构图简洁，缩小到 200×200 仍清晰可辨。然后用 microapp_save_data_info 保存 appIcon 和下面两项，不要改写内容：
   searchAlias：["逐字猜歌","猜歌名挑战","歌词猜歌","猜隐藏歌名","听字猜歌"]
   searchTag：["逐字猜出歌名","猜歌词里的字","挑战每日一首","随机猜一首歌","查看整首歌词"]
   保存后再读取一次。
4. 分享链接：用获取小程序分享链接工具生成落地页链接，AppId 为本项目落地页 AppID（feed/feed-card.json 的 AppID 字段值：<执行时填入>），Query 为 pages/index/index，ShareChannel 和 Channel 都为 "copy"，返回结果中的 UgUrl。
全部做完后，最后只回复一段 JSON，不要别的说明。某一项失败就在该项写 "error" 和原因，不要编地址，也不要拿别的素材顶替：
{"background":{"url":"https://...","baseColor":"#RRGGBB"},"bgm":{"url":"https://...","title":"..."},"basicInfo":{"appIcon":"https://...","searchAlias":[...],"searchTag":[...]},"pageUrl":"..."}
```

```bash
interest-card-cli reply "<上面整段文字，AppID 已填入>" --json
```

本地超时不要重发原消息，几分钟后发「不要重做任何事，也不要调用工具，只把上一条消息里每一项的结果按约定的 JSON 列出来，没做完的项写 "error"。」

- [ ] **Step 3：核对并写入 `feed/feed-card.json`**：`background.url` → `CardBackgroundUrl`，`background.baseColor` → `PrimaryColor`，`bgm.url` → `BgMusicUrl`，`pageUrl` → `ContentInfoList[0].PageURL`（`PageIndex` 为 `pages/index/index`）。`basicInfo` 读回值须与拟定值一致。失败项只补发一次；配乐仍失败就从 `bgm-catalog.json` 按轻快流行类的 `summary` / `tags` 兜底并报告控制者；其他仍失败就停下报告。
- [ ] **Step 4：push、全量校验**

```bash
interest-card-cli push --message "写入背景图配乐与链接" --caller-agent=claude-code --caller-model=claude-opus-5-5 --json
interest-card-cli verify --full --json
```

---

## M7 验收与交付

### Task 20：整卡截图、审美评审、代码审查

- [ ] **Step 1：截图**

```bash
interest-card-cli browser open --shot card
interest-card-cli browser shot --area face --name face
interest-card-cli browser open --page landing --shot landing
```

加上 Task 15 / 17 的关键状态图。检查：宿主标题「逐字猜出隐藏歌名」、底部按钮「全屏猜歌」、背景与卡面衔接、按钮清晰。

- [ ] **Step 2：审美评审子 Agent**：只给截图路径、`DESIGN.md` 视觉方向、设计文档第 3 节。按 7 项（主视觉、主题氛围、背景利用、层次与质感、文字处理、交互反馈、记忆点）各 1–5 分，先写图上证据再给分，指出最该改的三处。低于 4 分的项改后重评，最多 3 轮。
- [ ] **Step 3：代码审查子 Agent**（superpowers:code-reviewer）：对照设计文档审 `server/src/lyrics/`、`server/src/card-data/`、`opencard/src/`、`src/`。重点：事务与锁、并发重复提交、409/400/404 映射、卡片读接口是否轻量、sessionId 保存与清除、卡面与服务端取字规则一致、日志不泄露完整用户标识。按审查结果修复后再跑单元测试和 verify。
- [ ] **Step 4：push**

```bash
interest-card-cli push --message "评审修正" --caller-agent=claude-code --caller-model=claude-opus-5-5 --json
interest-card-cli verify --json
```

### Task 21：真机预览与交付创作者

- [ ] **Step 1：生成预览**

```bash
interest-card-cli preview --json
```

把 `data.qrImagePath` 的 PNG 路径和 `data.expiresAtText` 报告给控制者，由控制者请创作者扫码：卡面猜几次 → 点「看整首」进落地页继续 → 猜出 → 再来一首；再从宿主按钮「全屏猜歌」进入。

- [ ] **Step 2：交付说明**（由控制者转达）：框架已完成；题库现为 10 首测试歌；替换方法见 `server/src/lyrics/README.md`；替换后由 Agent 跑题库测试与 verify；送审前须测试歌为 0 并得到创作者同意。

### Task 22（创作者替换题库后）：送审

- [ ] **Step 1：** 运行 `node --test --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "server/test/*.test.ts"`，确认题库校验通过，并 `grep -c "id: 'test-" server/src/lyrics/bank/songs.ts` 结果为 0。
- [ ] **Step 2：** 读 `~/.agents/skills/douyin-interest-card-cli/references/publish.md`；`push`、`verify`、`publish check` 修到 `data.canSubmit` 为 `true`。
- [ ] **Step 3：** 对照 `.agents/skills/douyin-interest-card-generate/references/microapp/audit-compliance.md` 逐条自查，把结论交控制者。
- [ ] **Step 4：** 控制者把版本号、名称、简介、投放场景（推荐流、侧边栏、搜索）告诉创作者，**等创作者明确同意**。
- [ ] **Step 5：** `interest-card-cli publish submit --type card --code-version <版本号> --scenes sidebar,feed,search --json`，之后跟进 `review status`。
