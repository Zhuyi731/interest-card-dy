import { Network } from '@/network'
import type { SongFacet, SongFilter } from '@/lib/song-filter'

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
  lastGuess: { hits: { ch: string; count: number }[]; misses: string[]; hint?: true } | null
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

export class SessionMissingError extends Error {
  constructor(message = "上一局没找到") {
    super(message)
    this.name = "SessionMissingError"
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
  if (status === 404) return new SessionMissingError()
  if (status === 400) return new InputRejectedError(typeof body.message === 'string' ? body.message : '输入不合法')
  if (typeof status === 'number' && status >= 400) return new Error(`请求失败（${status}）`)
  return null
}

async function request(options: { url: string; method: "GET" | "POST"; data?: Record<string, unknown> }): Promise<RawResponse> {
  try {
    return (await Network.request(options)) as RawResponse
  } catch (error) {
    // 若 Network 在 4xx 时 reject，错误对象上的 statusCode / data 交给 classify
    const failure = classify(error as RawResponse)
    throw failure ?? (error instanceof Error ? error : new Error("网络异常"))
  }
}

export async function fetchBoard(sessionId?: string | null): Promise<LandingView> {
  const query = sessionId ? `?sessionId=${encodeURIComponent(sessionId)}` : ''
  const res = await request({ url: `/api/lyric/board${query}`, method: 'GET' })
  const failure = classify(res)
  if (failure) throw failure
  const body = res.data as LandingView | undefined
  if (!body?.board || !Array.isArray(body.board.lines) || !Array.isArray(body.board.choices) || !Array.isArray(body.board.answerChoices) ||
      (body.board.status === 'playing' && (!body.board.choiceSetId || !body.board.choices.length))) throw new Error('取题失败')
  return body
}

async function postAction(path: string, data: Record<string, unknown>): Promise<string> {
  const res = await request({
    url: `/api/lyric/${path}`,
    method: 'POST',
    data: { ...data, source: 'landing' },
  })
  const failure = classify(res)
  if (failure) throw failure
  const body = res.data as { success?: boolean; sessionId?: string } | undefined
  if (!body?.success || typeof body.sessionId !== 'string') throw new Error('提交失败')
  return body.sessionId
}

export const sendGuess = (sessionId: string | null, choiceIndex: number, choiceSetId: string) =>
  postAction('guess', { sessionId, choiceIndex, choiceSetId })
export const sendTitle = (sessionId: string | null, answerIndices: number[], choiceSetId: string, answerCount: number) =>
  postAction('guess', { sessionId, answerIndices, choiceSetId, answerCount })
export const sendHint = (sessionId: string | null) => postAction('hint', sessionId ? { sessionId } : {})
export const sendGiveUp = (sessionId: string) => postAction('give-up', { sessionId })
/** 再来一首：按筛选条件抽歌；afterSessionId 是上一局，服务端会尽量避开同一首。 */
export const startRandom = (filter: SongFilter, afterSessionId: string | null) =>
  postAction('random', afterSessionId ? { filter, afterSessionId } : { filter })

/** 筛选面板用的题库维度表（每首歌的歌手、性别、类型）。 */
export async function fetchCatalog(): Promise<SongFacet[]> {
  const res = await request({ url: '/api/lyric/catalog', method: 'GET' })
  const failure = classify(res)
  if (failure) throw failure
  const songs = (res.data as { songs?: unknown } | undefined)?.songs
  if (!Array.isArray(songs)) throw new Error('筛选项加载失败')
  return songs.filter(
    (item): item is SongFacet =>
      typeof item === 'object' &&
      item !== null &&
      typeof (item as SongFacet).artist === 'string' &&
      ((item as SongFacet).gender === 'male' || (item as SongFacet).gender === 'female') &&
      Array.isArray((item as SongFacet).types),
  )
}
