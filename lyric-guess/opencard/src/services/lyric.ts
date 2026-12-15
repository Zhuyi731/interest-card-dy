import { Network } from '@/network'

interface ActionResponse {
  success?: boolean
  sessionId?: string
  message?: string
}

/** 对局已结束（HTTP 409）。 */
export class GameOverError extends Error {
  constructor(message = '这一局已经结束') {
    super(message)
    this.name = 'GameOverError'
  }
}

/** 对局不存在（HTTP 404）。 */
export class SessionMissingError extends Error {
  constructor(message = '这一局不存在') {
    super(message)
    this.name = 'SessionMissingError'
  }
}

/** 输入被服务端拒绝（HTTP 400），message 可直接展示。 */
export class InputRejectedError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'InputRejectedError'
  }
}

function statusOf(value: unknown): number | undefined {
  if (typeof value !== 'object' || value === null) return undefined
  const record = value as Record<string, unknown>
  for (const key of ['statusCode', 'status']) {
    if (typeof record[key] === 'number') return record[key] as number
  }
  for (const key of ['data', 'response', 'error']) {
    const nested = record[key]
    if (typeof nested === 'object' && nested !== null) {
      const inner = nested as Record<string, unknown>
      for (const innerKey of ['statusCode', 'status']) {
        if (typeof inner[innerKey] === 'number') return inner[innerKey] as number
      }
    }
  }
  return undefined
}

function messageOf(value: unknown): string {
  const data = (value as { data?: { message?: unknown } } | null)?.data
  return typeof data?.message === 'string' ? data.message : '输入不合法'
}

function classify(value: unknown): Error | null {
  const status = statusOf(value)
  if (status === 409) return new GameOverError()
  if (status === 404) return new SessionMissingError()
  if (status === 400) return new InputRejectedError(messageOf(value))
  return null
}

async function postAction(taro: openCardTaro, path: string, data: Record<string, unknown>): Promise<string> {
  let res: unknown
  try {
    res = await Network.request<ActionResponse>(taro, {
      url: `/api/lyric/${path}`,
      method: 'POST',
      data: { ...data, source: 'card' },
    })
  } catch (error) {
    throw classify(error) ?? error
  }
  const classified = classify(res)
  if (classified) throw classified
  const body = (res as { data?: ActionResponse } | undefined)?.data
  if (!body?.success || typeof body.sessionId !== 'string') throw new Error('提交失败')
  return body.sessionId
}

export function sendGuess(taro: openCardTaro, sessionId: string | null, choiceIndex: number, choiceSetId: string): Promise<string> {
  return postAction(taro, 'guess', { sessionId, choiceIndex, choiceSetId })
}

export function sendTitle(taro: openCardTaro, sessionId: string | null, answerIndices: number[], choiceSetId: string, answerCount: number): Promise<string> {
  return postAction(taro, 'guess', { sessionId, answerIndices, choiceSetId, answerCount })
}

export function sendHint(taro: openCardTaro, sessionId: string | null): Promise<string> {
  return postAction(taro, 'hint', sessionId ? { sessionId } : {})
}

export function sendGiveUp(taro: openCardTaro, sessionId: string): Promise<string> {
  return postAction(taro, 'give-up', { sessionId })
}

/** 再来一首；afterSessionId 是上一局，服务端会尽量避开同一首歌。 */
export function startRandom(taro: openCardTaro, afterSessionId: string | null): Promise<string> {
  return postAction(taro, 'random', afterSessionId ? { afterSessionId } : {})
}
