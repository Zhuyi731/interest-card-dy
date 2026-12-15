/**
 * CardData 类型定义（SSOT）。
 * 字段必须与 server/src/lyrics/lyric-engine.ts 的 BoardView 一致。
 * `@/services/card-data` 会 re-export 本文件全部类型；业务类型写在这里即可从服务层导入。
 */

export type Mode = 'daily' | 'random'
export type Status = 'playing' | 'solved' | 'given_up'
/** 遮挡格：k 为字键（见 lib/local-judge.ts 的 cellKey），u 表示原字是大写字母。 */
export type HiddenCell = { t: 'h'; k: string; u?: true }
export type Cell = HiddenCell | { t: 'c'; ch: string; fresh?: boolean } | { t: 'p'; ch: string }
export interface BoardLine {
  role: 'title' | 'artist' | 'lyric'
  cells: Cell[]
}
export interface BoardView {
  sessionId: string | null
  /** 遮挡格字键的散列种子。 */
  keySeed: string
  choices: string[]
  answerChoices: string[]
  answerCount: number
  lastMatch: number | null
  choiceSetId: string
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
  lastGuess: { hits: { ch: string; count: number }[]; misses: string[]; hint?: true } | null
  result: { title: string; artist: string; guessCount: number; rankText: string } | null
}
export interface Notice {
  kind: 'missing' | 'unavailable'
  text: string
}
export interface CardData {
  contractVersion: 'lyric-guess/4'
  views: { board: BoardView; notice: Notice | null }
  meta: { source: string }
}

/** 平台 dy_card/data 外层响应壳（固定） */
export interface DyCardApiResponse {
  success: boolean;
  data: string;
}
