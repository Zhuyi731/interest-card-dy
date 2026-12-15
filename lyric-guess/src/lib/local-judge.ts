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
}

/** 草稿只保存在当前页面。跳过固定标点，重复字可重复使用同一个序号。 */
export function draftTitle(board: BoardView, indices: number[]): BoardLine {
  const title = board.lines.find(line => line.role === 'title')!
  let slot = 0
  return {
    role: 'title',
    cells: title.cells.map((cell): Cell => {
      if (cell.t !== 'h') return cell
      const ch = board.answerChoices[indices[slot++]]
      return ch ? { t: 'c', ch: ch.toUpperCase(), fresh: slot === indices.length } : cell
    }),
  }
}

export function titleLength(board: BoardView): number {
  return board.lines.find(line => line.role === 'title')?.cells.filter(cell => cell.t === 'h').length ?? 0
}

/** 跳过整批都已猜过的字，答错切回歌词时也能直接继续选。 */
export function cluePage(board: BoardView, current: number, size: number): number {
  const pages = Math.ceil(board.choices.length / size)
  const known = new Set(board.knownChars)
  for (let i = 0; i < pages; i++) {
    const page = (current + i) % pages
    if (board.choices.slice(page * size, (page + 1) * size).some(ch => !known.has(ch))) return page
  }
  return current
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

/** 只判定歌词和歌手。整首歌名由服务端在主动提交后判定。 */
export function judgeLocally(board: BoardView, index: number): LocalOutcome | null {
  if (board.status !== 'playing' || !Number.isInteger(index)) return null
  const ch = board.choices[index]
  if (!ch || board.knownChars.includes(ch)) return null
  const key = cellKey(board.keySeed, ch)
  let count = 0
  let lyricRevealed = 0
  const lines = board.lines.map((line): BoardLine => ({
    role: line.role,
    cells: line.role === 'title' ? line.cells : line.cells.map((cell): Cell => {
      if (cell.t === 'c') return cell.fresh ? { t: 'c', ch: cell.ch } : cell
      if (cell.t !== 'h') return cell
      if (cell.k !== key) return cell
      count += 1
      if (line.role === 'lyric') lyricRevealed += 1
      return { t: 'c', ch: cell.u ? ch.toUpperCase() : ch, fresh: true }
    }),
  }))
  const hits = count ? [{ ch, count }] : []
  const misses = count ? [] : [ch]
  const hintable = lines.some(line => line.role === 'lyric' && line.cells.some(cell => cell.t === 'h'))
  return {
    board: {
      ...board,
      lines,
      guessCount: board.guessCount + 1,
      wrongChars: [...board.wrongChars, ...misses],
      knownChars: [...board.knownChars, ch],
      revealedCount: board.revealedCount + lyricRevealed,
      canHint: board.canHint && hintable,
      lastGuess: { hits, misses },
    },
    hits,
    misses,
  }
}
