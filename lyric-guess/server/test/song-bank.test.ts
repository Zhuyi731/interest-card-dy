import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DAILY_START_DATE,
  TEST_SONG_PREFIX,
  parseSong,
  pickDailySong,
  pickInitialChars,
  seededRandom,
  validateSongs,
} from '../src/lyrics/lyric-engine.ts';
import { SONGS } from '../src/lyrics/bank/songs.ts';

const byId = [...SONGS].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));

test('题库通过校验', () => {
  assert.deepEqual(validateSongs(SONGS), []);
});

test('题库里没有 test- 开头的测试歌', () => {
  assert.deepEqual(
    SONGS.filter((song) => song.id.startsWith(TEST_SONG_PREFIX)).map((song) => song.id),
    [],
  );
});

test('每首歌开局至少能揭 2 个字', () => {
  for (const song of SONGS) {
    const chars = pickInitialChars(parseSong(song), seededRandom(`check:${song.id}`));
    assert.ok(chars.length >= 2, `${song.id} 开局只能揭 ${chars.length} 个字`);
  }
});

test('抖音热歌的 id 排在最前面：每日一首从起始日起先轮完全部热歌', () => {
  const hotCount = SONGS.filter((song) => song.hot === true).length;
  assert.ok(hotCount > 0, '题库里没有抖音热歌');
  assert.ok(
    byId.slice(0, hotCount).every((song) => song.hot === true),
    `按 id 排序后前 ${hotCount} 首应全是热歌`,
  );
  const start = Date.parse(`${DAILY_START_DATE}T00:00:00Z`);
  for (let day = 0; day < hotCount; day += 1) {
    const dateKey = new Date(start + day * 86_400_000).toISOString().slice(0, 10);
    assert.equal(pickDailySong(byId, dateKey).hot, true, `${dateKey} 的每日一首不是热歌`);
  }
});
