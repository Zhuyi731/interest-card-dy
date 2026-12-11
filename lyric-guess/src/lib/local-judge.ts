import type { BoardLine, BoardView, Cell } from '../services/lyric'

/**
 * 本地当场判定猜字结果，不等服务端往返。
 * 与 server/src/lyrics/lyric-engine.ts 的 cellKey / applyGuess / buildBoard 规则一致（opencard/test/local-judge.test.ts 交叉校验）；
 * 卡面 opencard/src/lib/local-judge.ts 是同一份代码。服务端仍是最终结果，提交返回后用服务端题面覆盖。
 */

export interface LocalOutcome {
  board: BoardView
  hits: { ch: string; count: number }[]
  misses: string[]
  /** 歌名已全部揭开：等服务端结算排名。 */
  solved: boolean
}

/** FNV-1a 32 位散列（seed + '|' + 字），转 36 进制。 */
export function cellKey(seed: string, ch: string): string {
  let hash = 2166136261
  for (const part of `${seed}|${ch}`) {
    hash ^= part.codePointAt(0) ?? 0
    hash = Math.imul(hash, 16777619)
  }
  return (hash >>> 0).toString(36)
}

/** freshChars 为 newGuessChars 算出的新字（已归一化、去重、去掉已知字）；为空时返回 null。 */
export function judgeLocally(board: BoardView, freshChars: readonly string[]): LocalOutcome | null {
  if (board.status !== 'playing' || freshChars.length === 0) return null
  const charByKey = new Map(freshChars.map((ch) => [cellKey(board.keySeed, ch), ch]))
  const counts = new Map<string, number>()
  let lyricRevealed = 0
  const lines = board.lines.map((line): BoardLine => ({
    role: line.role,
    cells: line.cells.map((cell): Cell => {
      if (cell.t === 'c') return cell.fresh ? { t: 'c', ch: cell.ch } : cell
      if (cell.t !== 'h') return cell
      const ch = charByKey.get(cell.k)
      if (ch === undefined) return cell
      counts.set(ch, (counts.get(ch) ?? 0) + 1)
      if (line.role === 'lyric') lyricRevealed += 1
      return { t: 'c', ch: cell.u ? ch.toUpperCase() : ch, fresh: true }
    }),
  }))
  const hits = freshChars.filter((ch) => counts.has(ch)).map((ch) => ({ ch, count: counts.get(ch) ?? 0 }))
  const misses = freshChars.filter((ch) => !counts.has(ch))
  const title = lines.find((line) => line.role === 'title')
  const solved = title !== undefined && title.cells.every((cell) => cell.t !== 'h')
  // 与服务端 hintCandidates 一致：歌词里还有不在歌名中的遮挡字才能提示。
  const titleKeys = new Set(title ? title.cells.map((cell) => (cell.t === 'h' ? cell.k : '')) : [])
  const hintable = lines.some(
    (line) => line.role === 'lyric' && line.cells.some((cell) => cell.t === 'h' && !titleKeys.has(cell.k)),
  )
  return {
    board: {
      ...board,
      lines,
      guessCount: board.guessCount + 1,
      wrongChars: [...board.wrongChars, ...misses],
      knownChars: [...board.knownChars, ...freshChars],
      revealedCount: board.revealedCount + lyricRevealed,
      canHint: board.canHint && hintable,
      lastGuess: { hits, misses },
    },
    hits,
    misses,
    solved,
  }
}
