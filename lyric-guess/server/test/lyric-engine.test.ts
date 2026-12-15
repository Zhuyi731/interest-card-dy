import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DAILY_START_DATE,
  GameOverError,
  HINTS_PER_GAME,
  LyricInputError,
  applyGuess,
  applyHint,
  applyTitle,
  beijingDateKey,
  buildBoard,
  cellKey,
  computeRank,
  dateLabel,
  dayNumber,
  extractGuessChars,
  giveUp,
  isMaskable,
  matchesFilter,
  parseFilter,
  parseSong,
  pickDailySong,
  pickInitialChars,
  pickRandomSong,
  puzzleKey,
  rankText,
  seededRandom,
  solvedCountText,
  songFacet,
  toHalfWidth,
  validateSongs,
} from '../src/lyrics/lyric-engine.ts';
import type { BoardView, GameState, Song } from '../src/lyrics/lyric-engine.ts';

// 测试用的自编歌词，不是任何真实歌曲。
const SONG: Song = {
  id: 'fixture-01',
  title: '月光海',
  artist: '林小舟',
  gender: '男',
  category: '流行',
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
/** 每次只能猜一个字：把 text 里的字依次猜一遍。 */
function guessEach(state: GameState, text: string): GameState {
  return Array.from(text).reduce((next, ch) => applyGuess(next, ch), state);
}
const META = { sessionId: 's-1', mode: 'daily' as const, dateKey: '2026-12-08', rank: null };
/** META 下的遮挡格。 */
const hid = (ch: string) => ({ t: 'h' as const, k: cellKey('s-1', ch) });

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
  test('每日一首从起始日的第一首开始按天轮换并循环', () => {
    const songs = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
    assert.equal(pickDailySong(songs, '2026-12-10', '2026-12-10').id, 'a');
    assert.equal(pickDailySong(songs, '2026-12-11', '2026-12-10').id, 'b');
    assert.equal(pickDailySong(songs, '2026-12-13', '2026-12-10').id, 'a');
    assert.equal(pickDailySong(songs, '2026-12-09', '2026-12-10').id, 'c');
    assert.equal(pickDailySong(songs, DAILY_START_DATE).id, 'a');
  });
  test('起始日之后 n 天内，往末尾追加歌曲不改变已排好的日子', () => {
    const songs = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
    const more = [...songs, { id: 'd' }, { id: 'e' }];
    for (const date of ['2026-12-10', '2026-12-11', '2026-12-12']) {
      assert.equal(pickDailySong(more, date, '2026-12-10').id, pickDailySong(songs, date, '2026-12-10').id);
    }
  });
  test('随机一首排除今日歌曲；只有一首时返回它', () => {
    const songs = [{ id: 'a' }, { id: 'b' }];
    for (const r of [0, 0.5, 0.99]) assert.equal(pickRandomSong(songs, ['a'], () => r).id, 'b');
    assert.equal(pickRandomSong([{ id: 'a' }], ['a'], () => 0.5).id, 'a');
  });
  test('随机一首优先避开上一首，其次避开今日一首', () => {
    const songs = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
    for (const r of [0, 0.5, 0.99]) assert.equal(pickRandomSong(songs, ['a', 'b'], () => r).id, 'c');
    // 只剩上一首和今日一首：放回今日一首，仍避开上一首。
    for (const r of [0, 0.99]) assert.equal(pickRandomSong([{ id: 'a' }, { id: 'b' }], ['a', 'b'], () => r).id, 'b');
    assert.throws(() => pickRandomSong([], [], () => 0), RangeError);
  });
});

describe('extractGuessChars', () => {
  test('单个字：字母转小写、去首尾空白，已知字返回空', () => {
    assert.deepEqual(extractGuessChars('H', new Set()), ['h']);
    assert.deepEqual(extractGuessChars(' 风 ', new Set()), ['风']);
    assert.deepEqual(extractGuessChars('海', new Set(['海'])), []);
  });
  test('空输入、多于一个字、不是汉字字母数字时报错', () => {
    assert.throws(() => extractGuessChars('  ', new Set()), /请输入要猜的字/);
    assert.throws(() => extractGuessChars('风雪', new Set()), /每次只能猜一个字/);
    assert.throws(() => extractGuessChars('风！', new Set()), /每次只能猜一个字/);
    assert.throws(() => extractGuessChars('，', new Set()), /只能猜汉字、字母或数字/);
  });
});

describe('applyGuess', () => {
  test('每次记一个字，猜中猜错都算一次', () => {
    const state = guessEach(startState(), '风雪');
    assert.deepEqual(state.actions, [
      { type: 'guess', chars: ['风'] },
      { type: 'guess', chars: ['雪'] },
    ]);
    assert.equal(state.status, 'playing');
  });
  test('猜过的字报错，开局字也算已知', () => {
    const state = applyGuess(startState(), '风');
    assert.throws(() => applyGuess(state, '风'), (e: unknown) => e instanceof LyricInputError && e.message === '这个字猜过了');
    assert.throws(() => applyGuess(startState(['边']), '边'), LyricInputError);
  });
  test('哪怕找齐了所有歌名字，也不能点字通关', () => {
    const half = guessEach(startState(), '月光');
    assert.equal(half.status, 'playing');
    const next = applyGuess(half, '海');
    assert.equal(next.status, 'playing');
    assert.ok(buildBoard(next, META).lines[0].cells.every(cell => cell.t === 'h' && !cell.k));
  });
  test('一次输入多个字被拒绝', () => {
    assert.throws(() => applyGuess(startState(), '月光海'), /每次只能猜一个字/);
  });
  test('结束后不能再猜', () => {
    assert.throws(() => applyGuess(solve(), '风'), GameOverError);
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
      initialChars: ['月', '光'],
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

function solve(): GameState {
  const state = guessEach(startState(), '风雪');
  const board = buildBoard(state, META);
  return applyTitle(state, META, [...'月光海'].map(ch => board.answerChoices.indexOf(ch)), board.choiceSetId, 0);
}

describe('buildBoard', () => {
  test('进行中：未知字遮住、标点原样、已知字揭开、最近一次标 fresh', () => {
    const board = buildBoard(applyGuess(startState(['边']), '风'), META);
    assert.deepEqual(board.lines[0], { role: 'title', cells: Array(3).fill({ t: 'h', k: '' }) });
    assert.deepEqual(board.lines[2].cells, [
      hid('海'),
      { t: 'c', ch: '边' },
      hid('的'),
      { t: 'c', ch: '风', fresh: true },
      hid('吹'),
      hid('过'),
      { t: 'p', ch: '，' },
    ]);
    assert.equal(board.keySeed, 's-1');
    assert.equal(board.status, 'playing');
    assert.equal(board.result, null);
    assert.equal(board.dateLabel, '12/08');
  });
  test('lastGuess、wrongChars、次数与揭开计数', () => {
    const board = buildBoard(guessEach(startState(), '雪的l'), META);
    assert.deepEqual(board.lastGuess, { hits: [{ ch: 'l', count: 4 }], misses: [] });
    assert.deepEqual(board.wrongChars, ['雪']);
    assert.equal(board.guessCount, 3);
    assert.equal(board.revealedCount, 7);
    assert.equal(board.totalCount, 43);
    assert.deepEqual([...board.knownChars].sort(), ['l', '的', '雪'].sort());
  });
  test('遮挡格的字键：同字同键、大写字母带 u、未建局时用模式和日期做种子', () => {
    const board = buildBoard(startState(), META);
    const hello = board.lines[6].cells.slice(0, 5);
    assert.deepEqual(hello, [{ ...hid('h'), u: true }, hid('e'), hid('l'), hid('l'), hid('o')]);
    assert.notEqual(cellKey('s-1', '海'), cellKey('s-2', '海'));
    const opening = buildBoard(startState(), { ...META, sessionId: null });
    assert.equal(opening.keySeed, 'daily:2026-12-08');
    assert.deepEqual(opening.lines[0].cells[0], { t: 'h', k: '' });
    assert.deepEqual(opening.lines[2].cells[0], { t: 'h', k: cellKey('daily:2026-12-08', '海') });
  });
  test('字母揭开后保留原大小写', () => {
    const board = buildBoard(applyGuess(startState(), 'h'), META);
    assert.deepEqual(board.lines[6].cells[0], { t: 'c', ch: 'H', fresh: true });
  });
  test('猜出后整首揭开并给出排名文案', () => {
    const board: BoardView = buildBoard(solve(), { ...META, rank: { type: 'ordinal', value: 3 } });
    assert.ok(board.lines.every((line) => line.cells.every((cell) => cell.t !== 'h')));
    assert.equal(board.revealedCount, board.totalCount);
    assert.deepEqual(board.result, { title: '月光海', artist: '林小舟', guessCount: 3, rankText: '你是今天第 3 个猜出的' });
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

describe('评审补充：规则钉子', () => {
  test('computeRank 百分比先乘后除，避免浮点误差', () => {
    assert.deepEqual(computeRank([{ guessCount: 9, cnt: 29 }, { guessCount: 1, cnt: 21 }], 5), { type: 'percentile', value: 58 });
  });
  test('computeRank 次数相同不算更差', () => {
    const counts = [{ guessCount: 3, cnt: 10 }, { guessCount: 5, cnt: 5 }, { guessCount: 8, cnt: 15 }];
    assert.deepEqual(computeRank(counts, 5), { type: 'percentile', value: 50 });
  });
  test('开局揭字排除歌名和歌手的字', () => {
    const song = { id: 'x', title: '甲', artist: '乙', lines: ['甲乙丙丁', '戊己庚辛'] };
    assert.deepEqual(pickInitialChars(song, () => 0.99), ['丙', '丁', '戊', '己', '庚', '辛']);
  });
  test('补足时按次数从少到多，且同样排除歌名歌手的字', () => {
    const song = { id: 'x', title: '甲', artist: '乙', lines: ['丙丙丙丙', '丁丁丁', '戊戊甲', '己'] };
    assert.deepEqual(pickInitialChars(song, () => 0.99), ['己', '戊', '丁', '丙']);
  });
  test('歌手名里的字算命中', () => {
    const board = buildBoard(applyGuess(startState(), '林'), META);
    assert.deepEqual(board.lastGuess?.hits, [{ ch: '林', count: 1 }]);
    assert.deepEqual(board.wrongChars, []);
    assert.deepEqual(board.lines[1].cells[0], { t: 'c', ch: '林', fresh: true });
  });
  test('补充平面字符算一个字', () => {
    assert.deepEqual(extractGuessChars('𠀀', new Set()), ['𠀀']);
    assert.throws(() => extractGuessChars('𠀀𠀀', new Set()), /每次只能猜一个字/);
  });
  test('还有提示次数但没有候选字时 canHint 为 false', () => {
    const state: GameState = {
      song: { id: 'x', title: '月光', artist: '甲', lines: ['月光月光', '光月'] },
      initialChars: ['月', '光'],
      actions: [],
      status: 'playing',
    };
    const board = buildBoard(state, META);
    assert.equal(board.canHint, false);
    assert.equal(board.hintsLeft, 3);
  });
  test('拼对时整行歌名一起亮起', () => {
    const board = buildBoard(solve(), META);
    assert.deepEqual(board.lines[0].cells, [
      { t: 'c', ch: '月', fresh: true },
      { t: 'c', ch: '光', fresh: true },
      { t: 'c', ch: '海', fresh: true },
    ]);
  });
});

describe('全角字母数字、〇、变体选择符', () => {
  test('toHalfWidth 只转全角数字和字母', () => {
    assert.equal(toHalfWidth('１９９７ＡＺａｚ，月'), '1997AZaz，月');
  });
  test('〇 可遮', () => {
    assert.equal(isMaskable('〇'), true);
  });
  test('parseSong 把全角转半角并去掉变体选择符', () => {
    const parsed = parseSong({ ...SONG, title: 'Ｈｉ', artist: 'ＡＢ', lyrics: '１９９７年\n爱\u2764\uFE0F心' });
    assert.equal(parsed.title, 'Hi');
    assert.equal(parsed.artist, 'AB');
    assert.deepEqual(parsed.lines, ['1997年', '爱\u2764心']);
  });
  test('歌词里的全角数字变成可遮字符', () => {
    const lyrics = '１９９７１９９７１９９７１９９７１９９７\n一\n二\n三';
    assert.equal(parseSong({ ...SONG, lyrics }).lines[0], '19971997199719971997');
    assert.deepEqual(validateSongs([{ ...SONG, lyrics }]), []);
  });
  test('猜全角字母命中半角字母', () => {
    assert.deepEqual(extractGuessChars('ｈ', new Set()), ['h']);
    const board = buildBoard(applyGuess(startState(), 'ｈ'), META);
    assert.deepEqual(board.lines[6].cells[0], { t: 'c', ch: 'H', fresh: true });
  });
});

describe('validateSongs 加严', () => {
  test('歌名、歌手不能换行，且不超过 20 个字符', () => {
    assert.match(errorsOf({ title: '月光\n海' }), /歌名.*换行/);
    assert.match(errorsOf({ artist: '林\r小舟' }), /歌手.*换行/);
    assert.match(errorsOf({ title: '月'.repeat(21) }), /歌名.*20/);
    assert.match(errorsOf({ artist: '𠀀'.repeat(21) }), /歌手.*20/);
    assert.equal(errorsOf({ title: '月'.repeat(20) }), '');
  });
  test('至少要有 2 个不在歌名歌手里的可遮歌词字', () => {
    const only = '月光海林小舟'.repeat(2);
    const lyrics = (extra: string) => Array(4).fill(only + extra).join('\n');
    assert.match(errorsOf({ lyrics: lyrics('') }), /开局/);
    assert.match(errorsOf({ lyrics: lyrics('风') }), /开局/);
    assert.equal(errorsOf({ lyrics: lyrics('风雨') }), '');
  });
  test('歌词不能含反引号、美元花括号、反斜杠', () => {
    assert.match(errorsOf({ lyrics: SONG.lyrics + '\n' + String.fromCharCode(96) }), /反引号.*删掉/);
    assert.match(errorsOf({ lyrics: SONG.lyrics + '\n' + '$' + '{x}' }), /\$\{.*删掉/);
    assert.match(errorsOf({ lyrics: SONG.lyrics + '\n' + String.fromCharCode(92) }), /反斜杠.*删掉/);
  });
});

describe('dayNumber 往返校验', () => {
  test('不存在的日期报错', () => {
    assert.throws(() => dayNumber('2026-02-30'), RangeError);
    assert.throws(() => dayNumber('2026-13-01'), RangeError);
    assert.equal(dayNumber('2024-02-29'), 19782);
  });
});

describe('筛选', () => {
  const hotPop = parseSong({ ...SONG, id: 'f-1', artist: '甲', gender: '女', category: '流行', hot: true });
  const classic = parseSong({ ...SONG, id: 'f-2', artist: '乙', gender: '男', category: '经典老歌' });
  const hotClassic = parseSong({ ...SONG, id: 'f-3', artist: '乙', gender: '男', category: '经典老歌', hot: true });

  test('songFacet：热歌同时属于 hot 和它自己的类别', () => {
    assert.deepEqual(songFacet(hotPop), { artist: '甲', gender: 'female', types: ['hot', 'pop'] });
    assert.deepEqual(songFacet(classic), { artist: '乙', gender: 'male', types: ['classic'] });
    assert.deepEqual(songFacet(hotClassic).types, ['hot', 'classic']);
  });
  test('matchesFilter 各维度取交集，空条件全部命中', () => {
    const facets = [hotPop, classic, hotClassic].map(songFacet);
    const ids = (filter: Parameters<typeof matchesFilter>[1]) =>
      facets.map((facet, index) => (matchesFilter(facet, filter) ? index : -1)).filter((index) => index >= 0);
    assert.deepEqual(ids({}), [0, 1, 2]);
    assert.deepEqual(ids({ type: 'hot' }), [0, 2]);
    assert.deepEqual(ids({ type: 'classic' }), [1, 2]);
    assert.deepEqual(ids({ type: 'pop', gender: 'male' }), []);
    assert.deepEqual(ids({ artist: '乙', type: 'hot' }), [2]);
    assert.deepEqual(ids({ gender: 'female' }), [0]);
  });
  test('parseFilter 接受缺省和空串，拒绝非法值', () => {
    assert.deepEqual(parseFilter(undefined), {});
    assert.deepEqual(parseFilter(null), {});
    assert.deepEqual(parseFilter({ artist: '', type: '', gender: null }), {});
    assert.deepEqual(parseFilter({ artist: '周杰伦', type: 'hot', gender: 'male', other: 1 }), {
      artist: '周杰伦',
      type: 'hot',
      gender: 'male',
    });
    assert.throws(() => parseFilter('hot'), LyricInputError);
    assert.throws(() => parseFilter([]), LyricInputError);
    assert.throws(() => parseFilter({ type: '流行' }), LyricInputError);
    assert.throws(() => parseFilter({ gender: '男' }), LyricInputError);
    assert.throws(() => parseFilter({ artist: 3 }), LyricInputError);
    assert.throws(() => parseFilter({ artist: '长'.repeat(21) }), LyricInputError);
  });
});

describe('validateSongs 歌曲属性', () => {
  test('gender、category、hot 取值', () => {
    assert.match(errorsOf({ gender: 'male' as never }), /gender/);
    assert.match(errorsOf({ category: '摇滚' as never }), /category/);
    assert.match(errorsOf({ hot: 'yes' as never }), /hot/);
    assert.equal(errorsOf({ gender: '女', category: '经典老歌', hot: true }), '');
  });
  test('id 不能以 test- 开头', () => {
    assert.match(errorsOf({ id: 'test-demo-01' }), /test-/);
  });
});
