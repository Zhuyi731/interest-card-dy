import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { matchesFilter as serverMatches, parseSong, songFacet } from '../src/lyrics/lyric-engine.ts';
import { SONGS } from '../src/lyrics/bank/songs.ts';
import {
  artistNames,
  countMatches,
  filterLabel,
  isEmptyFilter,
  normalizeFilter,
  optionCount,
  selectOption,
  type SongFacet,
  type SongFilter,
} from '../../src/lib/song-filter.ts';

const FACETS: SongFacet[] = SONGS.map((song) => songFacet(parseSong(song)));

describe('全屏页筛选与服务端一致', () => {
  test('任意筛选组合下，全屏页数出的歌数等于服务端可抽的歌数', () => {
    const artists: (string | undefined)[] = [undefined, ...artistNames(FACETS)];
    for (const artist of artists) {
      for (const type of [undefined, 'hot', 'pop', 'classic'] as const) {
        for (const gender of [undefined, 'male', 'female'] as const) {
          const filter: SongFilter = {};
          if (artist !== undefined) filter.artist = artist;
          if (type !== undefined) filter.type = type;
          if (gender !== undefined) filter.gender = gender;
          const server = FACETS.filter((facet) => serverMatches(facet, filter)).length;
          assert.equal(countMatches(FACETS, filter), server, JSON.stringify(filter));
        }
      }
    }
  });
  test('三个类型都有歌，男女歌手都有歌', () => {
    for (const type of ['hot', 'pop', 'classic'] as const) assert.ok(countMatches(FACETS, { type }) > 0, type);
    for (const gender of ['male', 'female'] as const) assert.ok(countMatches(FACETS, { gender }) > 0, gender);
  });
});

describe('筛选选项', () => {
  const facets: SongFacet[] = [
    { artist: '甲', gender: 'female', types: ['hot', 'pop'] },
    { artist: '乙', gender: 'male', types: ['classic'] },
    { artist: '乙', gender: 'male', types: ['hot', 'classic'] },
    { artist: '丙', gender: 'male', types: ['pop'] },
  ];

  test('选项不冲突时叠加', () => {
    assert.deepEqual(selectOption(facets, { type: 'hot' }, 'gender', 'male'), { type: 'hot', gender: 'male' });
  });
  test('选「全部」清掉该维度', () => {
    assert.deepEqual(selectOption(facets, { type: 'hot', artist: '乙' }, 'artist', undefined), { type: 'hot' });
  });
  test('新选项与已选条件冲突时，保留新选项并丢掉冲突的条件', () => {
    // 女歌手 + 乙 凑不出歌：保留乙，丢掉女歌手。
    assert.deepEqual(selectOption(facets, { gender: 'female' }, 'artist', '乙'), { artist: '乙' });
    // 经典老歌 + 男歌手 + 甲：甲不是经典也不是男歌手，两个都丢。
    assert.deepEqual(selectOption(facets, { type: 'classic', gender: 'male' }, 'artist', '甲'), { artist: '甲' });
    // 热歌 + 女歌手 + 乙：热歌和乙不冲突，保留；女歌手冲突，丢掉。
    assert.deepEqual(selectOption(facets, { type: 'hot', gender: 'female' }, 'artist', '乙'), {
      artist: '乙',
      type: 'hot',
    });
  });
  test('选项计数按其他已选条件算', () => {
    assert.equal(optionCount(facets, { gender: 'male' }, 'type', 'hot'), 1);
    assert.equal(optionCount(facets, { gender: 'male' }, 'type', undefined), 3);
    assert.equal(optionCount(facets, { type: 'pop' }, 'artist', '乙'), 0);
  });
  test('歌手按歌数从多到少排', () => {
    assert.equal(artistNames(facets)[0], '乙');
    assert.equal(artistNames(facets).length, 3);
  });
  test('文案与空条件', () => {
    assert.equal(filterLabel({}), '');
    assert.equal(filterLabel({ gender: 'female', artist: '甲', type: 'classic' }), '甲 · 经典老歌 · 女歌手');
    assert.ok(isEmptyFilter({}));
    assert.ok(!isEmptyFilter({ type: 'hot' }));
  });
  test('本地存储里的脏数据被丢掉', () => {
    assert.deepEqual(normalizeFilter(null), {});
    assert.deepEqual(normalizeFilter('hot'), {});
    assert.deepEqual(normalizeFilter({ artist: '', type: '流行', gender: 'male', x: 1 }), { gender: 'male' });
    assert.deepEqual(normalizeFilter({ artist: '甲', type: 'hot' }), { artist: '甲', type: 'hot' });
  });
});
