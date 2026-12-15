import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SONGS } from '../src/lyrics/bank/songs.ts';
import {
  applyChoice, applyHint, applyTitle, buildBoard, giveUp, isMaskable, parseSong, pickInitialChars, seededRandom,
  type BoardMeta, type GameState,
} from '../src/lyrics/lyric-engine.ts';

const opening: BoardMeta = { mode: 'daily', dateKey: '2026-12-14', sessionId: null, rank: null };
const saved = { ...opening, sessionId: 'saved' };

function start(index = 0): GameState {
  const song = parseSong(SONGS[index]);
  const initialChars = pickInitialChars(song, seededRandom(opening.dateKey + ':' + song.id));
  return { song, initialChars, actions: [], status: 'playing' };
}

test('整库逐首可解：选完全部线索也不能猜出，只有按顺序提交才通关', () => {
  for (const [index, song] of SONGS.entries()) {
    let state = start(index);
    const { choices, choiceSetId, answerChoices } = buildBoard(state, opening);
    assert.ok(choices.length >= 40, song.id);
    assert.equal(new Set(choices).size, choices.length);
    assert.ok(choices.every(ch => isMaskable(ch) && !state.initialChars.includes(ch)));
    const actual = new Set([state.song.artist, ...state.song.lines].join('').toLowerCase());
    const misses = choices.filter(ch => !actual.has(ch));
    assert.ok(misses.length >= 10, song.id);
    assert.equal(new Set(answerChoices).size, 16);
    const title = Array.from(state.song.title.toLowerCase()).filter(isMaskable);
    const indices = title.map(ch => answerChoices.indexOf(ch));
    assert.ok(indices.every(i => i >= 0));
    for (let i = 0; i < choices.length; i++) state = applyChoice(state, saved, i, choiceSetId);
    const board = buildBoard(state, saved);
    assert.equal(board.revealedCount, board.totalCount);
    assert.equal(board.status, 'playing');
    assert.ok(board.lines[0].cells.every(cell => cell.t === 'p' || (cell.t === 'h' && !cell.k)));
    state = applyTitle(state, saved, indices, choiceSetId, 0);
    assert.equal(state.status, 'solved');
    assert.equal(state.actions.length, choices.length + 1);
    assert.deepEqual(buildBoard(state, saved).choices, []);
  }
});

test('歌名顺序、重复字、标点和答错后继续，错误提交不泄露正确位置', () => {
  const original = start();
  original.song = { ...original.song, title: 'A-BB' };
  const { answerChoices, choiceSetId } = buildBoard(original, opening);
  const a = answerChoices.indexOf('a');
  const b = answerChoices.indexOf('b');
  const wrong = applyTitle(original, saved, [b, a, b], choiceSetId, 0);
  assert.equal(wrong.status, 'playing');
  assert.equal(buildBoard(wrong, saved).lastMatch, 1);
  assert.equal(buildBoard(wrong, saved).answerCount, 1);
  assert.deepEqual(wrong.actions[0].chars, []);
  assert.throws(() => applyTitle(wrong, saved, [b, a, b], choiceSetId, 0), /次数/);
  assert.equal(applyTitle(wrong, saved, [a, b, b], choiceSetId, 1).status, 'solved');
  const twice = applyTitle(wrong, saved, [a, a, b], choiceSetId, 1);
  const third = applyTitle(twice, saved, [a, b, a], choiceSetId, 2);
  assert.equal(third.status, 'playing');
  const resumed = applyChoice(third, saved, 0, choiceSetId);
  assert.equal(buildBoard(resumed, saved).answerCount, 3);
  assert.equal(buildBoard(resumed, saved).lastMatch, 2);
  assert.equal(buildBoard(resumed, saved).result, null);
  const fourth = applyTitle(resumed, saved, [a, b, b], choiceSetId, 3);
  assert.equal(fourth.status, 'solved');
  assert.throws(() => applyTitle(fourth, saved, [a, b, b], choiceSetId, 4), /结束/);
});

test('不完整、越界、文本、跨字盘的歌名都拒绝，未找线索也允许主动答对', () => {
  const state = start();
  const { answerChoices, choiceSetId } = buildBoard(state, opening);
  const answer = Array.from(state.song.title).map(ch => answerChoices.indexOf(ch));
  for (const invalid of ['风', [], answer.slice(1), [...answer, 1], ...[-1, 0.1, 16, '2'].map(i => [i, ...answer.slice(1)])]) {
    assert.throws(() => applyTitle(state, saved, invalid, choiceSetId, 0), /歌名/);
  }
  assert.throws(() => applyTitle(state, saved, answer, 'stale', 3), /字盘/);
  assert.equal(applyTitle(state, saved, answer, choiceSetId, 0).status, 'solved');
});

test('每日的字盘在首猜建局、提示、恢复、再次猜测后保持相同，已知字不能重复选', () => {
  const state = start();
  const { choices, choiceSetId } = buildBoard(state, opening);
  const next = applyChoice(state, saved, 0, choiceSetId);
  assert.deepEqual(next.actions[0].chars, [choices[0]]);
  assert.throws(() => applyChoice(next, saved, 0, choiceSetId), /猜过/);
  const hinted = applyHint(next, () => 0);
  const resumed = buildBoard(hinted, saved);
  assert.equal(resumed.lastGuess?.hint, true);
  assert.equal(buildBoard(next, saved).lastGuess?.hint, undefined);
  assert.deepEqual(resumed.choices, choices);
  assert.equal(resumed.choiceSetId, choiceSetId);
  assert.deepEqual(buildBoard(giveUp(next), saved).choices, []);
  assert.throws(() => applyChoice(giveUp(next), saved, 1, choiceSetId), /结束/);
});

test('拒绝无效序号、过时字盘和自由文本，不对其他歌曲误判', () => {
  const state = start();
  const { choiceSetId } = buildBoard(state, opening);
  for (const invalid of [undefined, null, '0', '风', -1, 4000, 1.5, NaN, {}, [0]]) {
    assert.throws(() => applyChoice(state, saved, invalid, choiceSetId), /字盘/);
  }
  assert.throws(() => applyChoice(state, saved, 0, undefined), /字盘/);
  assert.throws(() => applyChoice(start(1), saved, 0, choiceSetId), /字盘/);
  assert.deepEqual(state.actions, []);
});

test('随机局按对局固定字盘，换局时使用新顺序', () => {
  const state = start();
  const meta: BoardMeta = { ...saved, mode: 'random' };
  const board = buildBoard(state, meta);
  assert.notDeepEqual(buildBoard(state, { ...meta, sessionId: 'other' }).choices, board.choices);
  const after = applyChoice(state, meta, 39, board.choiceSetId);
  assert.deepEqual(buildBoard(after, meta).choices, board.choices);
});
