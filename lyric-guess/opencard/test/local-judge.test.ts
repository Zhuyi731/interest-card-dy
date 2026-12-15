import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { cluePage as cardPage } from '../src/lib/local-judge.ts'
import { cluePage as landingPage } from '../../src/lib/local-judge.ts'
import { cellKey as cardCellKey, judgeLocally as cardJudge, draftTitle as cardTitle, titleLength as cardLength } from '../src/lib/local-judge.ts'
import { cellKey as landingCellKey, judgeLocally as landingJudge, draftTitle as landingTitle, titleLength as landingLength } from '../../src/lib/local-judge.ts'
import {
  applyChoice,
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
  category: '流行',
  gender: '女',
  lyrics: '海边的风吹过，\n月光落在我的窗。\n我们一起走过长长的路，\nHello 海，Hello 月光！',
})
const SESSION_META: BoardMeta = { sessionId: 's-1', mode: 'daily', dateKey: '2026-12-10', rank: null }
const OPENING_META: BoardMeta = { sessionId: null, mode: 'daily', dateKey: '2026-12-10', rank: null }

function start(initialChars: string[] = ['边']): GameState {
  return { song: SONG, initialChars, actions: [], status: 'playing' }
}

const IMPLEMENTATIONS = [
  { name: '卡面', judge: cardJudge, cellKey: cardCellKey, title: cardTitle, length: cardLength },
  { name: '落地页', judge: landingJudge, cellKey: landingCellKey, title: landingTitle, length: landingLength },
]

const decoy = buildBoard(start(), OPENING_META).choices.find(ch =>
  ![SONG.title, SONG.artist, ...SONG.lines].join('').toLowerCase().includes(ch),
)!

test('切回找线索时跳过已选完的一批，还有可猜的字就能继续', () => {
  const board = buildBoard(start(), OPENING_META)
  for (const [page, size] of [[cardPage, 8], [landingPage, 24]] as const) {
    const played = { ...board, knownChars: board.choices.slice(0, size) }
    assert.equal(page(played, 0, size), 1)
    assert.equal(page({ ...board, knownChars: board.choices }, 0, size), 0)
  }
})

for (const impl of IMPLEMENTATIONS) {
  describe(`${impl.name} local-judge 与服务端一致`, () => {
    test('cellKey 与服务端同算法', () => {
      for (const [seed, ch] of [['s-1', '海'], ['daily:2026-12-10', 'h'], ['x', '𠀀']]) {
        assert.equal(impl.cellKey(seed, ch), serverCellKey(seed, ch))
      }
    })

    test('拼歌名草稿可重复、可退格、保留空格，不改变实际线索和次数', () => {
      const board = buildBoard(start(), OPENING_META)
      const first = board.answerChoices.indexOf('h')
      assert.equal(impl.length(board), 5)
      const cells = impl.title(board, [first, first, first]).cells
      assert.deepEqual(cells.slice(0, 4), [
        { t: 'c', ch: 'H', fresh: false }, { t: 'c', ch: 'H', fresh: false },
        { t: 'p', ch: ' ' }, { t: 'c', ch: 'H', fresh: true },
      ])
      assert.equal(impl.title(board, [first]).cells[1].t, 'h')
      assert.equal(board.lines[0].cells[0].t, 'h')
      assert.equal(board.guessCount, 0)
    })

    // 每一步：本地判定的题面 = 服务端 applyGuess 后重新出的题面（sessionId 不变时）。
    for (const guesses of [['风'], [decoy], ['的', 'l', decoy, 'h', '我']]) {
      test(`连续猜 ${guesses.join(' / ')}：题面、错字、次数、lastGuess 与服务端相同`, () => {
        let state = start()
        let local = buildBoard(state, SESSION_META)
        for (const text of guesses) {
          const index = local.choices.indexOf(text)
          const outcome = impl.judge(local, index)
          assert.ok(outcome)
          state = applyChoice(state, SESSION_META, index, local.choiceSetId)
          const server = buildBoard(state, SESSION_META)
          assert.deepEqual(outcome.board, server)
          assert.deepEqual({ hits: outcome.hits, misses: outcome.misses }, server.lastGuess)
          local = outcome.board
        }
      })
    }

    test('未建局的开局题面也能判定（用模式和日期做种子）', () => {
      const opening = buildBoard(start(), OPENING_META)
      const hit = impl.judge(opening, opening.choices.indexOf('海'))
      assert.ok(hit)
      assert.deepEqual(hit.hits, [{ ch: '海', count: 2 }])
      assert.deepEqual(hit.misses, [])
      const miss = impl.judge(opening, opening.choices.indexOf(decoy))
      assert.ok(miss)
      assert.deepEqual(miss.hits, [])
      assert.deepEqual(miss.misses, [decoy])
    })

    test('揭开大写字母时还原大小写', () => {
      const board = buildBoard(start(), SESSION_META)
      const outcome = impl.judge(board, board.choices.indexOf('h'))
      assert.ok(outcome)
      assert.deepEqual(outcome.board.lines[0].cells[0], { t: 'h', k: '' })
      assert.deepEqual(outcome.board.lines[5].cells[0], { t: 'c', ch: 'H', fresh: true })
    })

    test('所有歌名字都选过也不揭晓，可以继续选字', () => {
      const board = buildBoard(['h', 'i', '月', '光'].reduce((state, ch) => applyGuess(state, ch), start()), SESSION_META)
      const outcome = impl.judge(board, board.choices.indexOf('海'))
      assert.ok(outcome)
      assert.equal(outcome.board.status, 'playing')
      assert.deepEqual(outcome.board.lines[0], board.lines[0])
      assert.ok(impl.judge(outcome.board, board.choices.indexOf(decoy)))
    })

    test('猜完歌词里所有可提示的字后 canHint 变为 false', () => {
      const tiny = parseSong({ id: 'fixture-02', title: '月光', artist: '甲', category: '流行', gender: '男', lyrics: ['风', '雨'].join('\n') })
      let state: GameState = { song: tiny, initialChars: [], actions: [], status: 'playing' }
      const board = buildBoard(state, SESSION_META)
      assert.equal(board.canHint, true)
      const first = impl.judge(board, board.choices.indexOf('风'))
      assert.ok(first)
      assert.equal(first.board.canHint, true)
      const outcome = impl.judge(first.board, first.board.choices.indexOf('雨'))
      assert.ok(outcome)
      state = applyGuess(applyGuess(state, '风'), '雨')
      assert.equal(outcome.board.canHint, false)
      assert.deepEqual(outcome.board, buildBoard(state, SESSION_META))
    })

    test('重复点击已选字、提示揭字和无效序号不重复计次', () => {
      const board = buildBoard(start(), SESSION_META)
      const first = impl.judge(board, 0)
      assert.ok(first)
      assert.equal(impl.judge(first.board, 0), null)
      const hinted = buildBoard({ ...start(), actions: [{ type: 'hint', chars: ['风'] }] }, SESSION_META)
      assert.equal(impl.judge(hinted, hinted.choices.indexOf('风')), null)
      assert.equal(impl.judge(board, board.choices.length), null)
      assert.equal(impl.judge(board, 0.5), null)
    })

    test('没有新字或已结束时返回 null', () => {
      const board = buildBoard(start(), SESSION_META)
      assert.equal(impl.judge(board, -1), null)
      assert.equal(impl.judge({ ...board, status: 'solved' }, 0), null)
    })
  })
}
