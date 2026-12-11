import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { cellKey as cardCellKey, judgeLocally as cardJudge } from '../src/lib/local-judge.ts'
import { cellKey as landingCellKey, judgeLocally as landingJudge } from '../../src/lib/local-judge.ts'
import { newGuessChars } from '../src/lib/guess-input.ts'
import { newGuessChars as landingNewGuessChars } from '../../src/lib/guess-input.ts'
import {
  applyGuess,
  buildBoard,
  cellKey as serverCellKey,
  parseSong,
  type BoardMeta,
  type GameState,
} from '../../server/src/lyrics/lyric-engine.ts'

// 测试用的自编歌词，不是任何真实歌曲。
const SONG = parseSong({
  id: 'fixture-01',
  title: 'Hi 月光海',
  artist: '林小舟',
  lyrics: '海边的风吹过，\n月光落在我的窗。\n我们一起走过长长的路，\nHello 海，Hello 月光！',
})
const SESSION_META: BoardMeta = { sessionId: 's-1', mode: 'daily', dateKey: '2026-12-10', rank: null }
const OPENING_META: BoardMeta = { sessionId: null, mode: 'daily', dateKey: '2026-12-10', rank: null }

function start(initialChars: string[] = ['边']): GameState {
  return { song: SONG, initialChars, actions: [], status: 'playing' }
}

const IMPLEMENTATIONS = [
  { name: '卡面', judge: cardJudge, cellKey: cardCellKey, fresh: newGuessChars },
  { name: '落地页', judge: landingJudge, cellKey: landingCellKey, fresh: landingNewGuessChars },
]

for (const impl of IMPLEMENTATIONS) {
  describe(`${impl.name} local-judge 与服务端一致`, () => {
    test('cellKey 与服务端同算法', () => {
      for (const [seed, ch] of [['s-1', '海'], ['daily:2026-12-10', 'h'], ['x', '𠀀']]) {
        assert.equal(impl.cellKey(seed, ch), serverCellKey(seed, ch))
      }
    })

    // 每一步：本地判定的题面 = 服务端 applyGuess 后重新出的题面（sessionId 不变时）。
    for (const guesses of [['风'], ['雪'], ['的', 'l', '雪', 'H', '我']]) {
      test(`连续猜 ${guesses.join(' / ')}：题面、错字、次数、lastGuess 与服务端相同`, () => {
        let state = start()
        let local = buildBoard(state, SESSION_META)
        for (const text of guesses) {
          const outcome = impl.judge(local, impl.fresh(text, local.knownChars))
          assert.ok(outcome)
          state = applyGuess(state, text)
          const server = buildBoard(state, SESSION_META)
          assert.deepEqual(outcome.board, server)
          assert.deepEqual({ hits: outcome.hits, misses: outcome.misses }, server.lastGuess)
          assert.equal(outcome.solved, false)
          local = outcome.board
        }
      })
    }

    test('未建局的开局题面也能判定（用模式和日期做种子）', () => {
      const opening = buildBoard(start(), OPENING_META)
      const hit = impl.judge(opening, impl.fresh('海', opening.knownChars))
      assert.ok(hit)
      assert.deepEqual(hit.hits, [{ ch: '海', count: 3 }])
      assert.deepEqual(hit.misses, [])
      const miss = impl.judge(opening, impl.fresh('雪', opening.knownChars))
      assert.ok(miss)
      assert.deepEqual(miss.hits, [])
      assert.deepEqual(miss.misses, ['雪'])
    })

    test('揭开大写字母时还原大小写', () => {
      const board = buildBoard(start(), SESSION_META)
      const outcome = impl.judge(board, ['h'])
      assert.ok(outcome)
      assert.deepEqual(outcome.board.lines[0].cells[0], { t: 'c', ch: 'H', fresh: true })
    })

    test('歌名全部揭开时 solved 为 true', () => {
      const board = buildBoard(['h', 'i', '月', '光'].reduce((state, ch) => applyGuess(state, ch), start()), SESSION_META)
      const outcome = impl.judge(board, impl.fresh('海', board.knownChars))
      assert.ok(outcome)
      assert.equal(outcome.solved, true)
    })

    test('猜完歌词里所有可提示的字后 canHint 变为 false', () => {
      const tiny = parseSong({ id: 'fixture-02', title: '月光', artist: '甲', lyrics: ['风月', '光雨'].join('\n') })
      let state: GameState = { song: tiny, initialChars: [], actions: [], status: 'playing' }
      const board = buildBoard(state, SESSION_META)
      assert.equal(board.canHint, true)
      const first = impl.judge(board, impl.fresh('风', board.knownChars))
      assert.ok(first)
      assert.equal(first.board.canHint, true)
      const outcome = impl.judge(first.board, impl.fresh('雨', first.board.knownChars))
      assert.ok(outcome)
      state = applyGuess(applyGuess(state, '风'), '雨')
      assert.equal(outcome.board.canHint, false)
      assert.deepEqual(outcome.board, buildBoard(state, SESSION_META))
    })

    test('没有新字或已结束时返回 null', () => {
      const board = buildBoard(start(), SESSION_META)
      assert.equal(impl.judge(board, []), null)
      assert.equal(impl.judge({ ...board, status: 'solved' }, ['海']), null)
    })
  })
}
