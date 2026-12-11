import { Network } from '@/network'

export interface SubmitPaperInput {
  paperId: string
  questionIds: string[]
  answers: number[]
}

interface SubmitPaperResponse {
  success?: boolean
  sessionId?: string
}

/** 同一 paperId 已用不同作答交过卷（HTTP 409）。 */
export class PaperConflictError extends Error {
  constructor(message = '这套题已交过卷') {
    super(message)
    this.name = 'PaperConflictError'
  }
}

function statusOf(value: unknown): number | undefined {
  if (typeof value !== 'object' || value === null) return undefined
  const record = value as Record<string, unknown>
  for (const key of ['statusCode', 'status']) {
    if (typeof record[key] === 'number') return record[key] as number
  }
  return undefined
}

function isConflict(value: unknown): boolean {
  if (statusOf(value) === 409) return true
  if (typeof value !== 'object' || value === null) return false
  const record = value as Record<string, unknown>
  return statusOf(record.data) === 409 || statusOf(record.response) === 409 || statusOf(record.error) === 409
}

/** 交卷（mutation，只返回 sessionId）。失败时抛错，由调用方显示重试；409 抛 PaperConflictError。 */
export async function submitPaper(taro: openCardTaro, input: SubmitPaperInput): Promise<string> {
  let res: { data?: unknown } | undefined
  try {
    res = (await Network.request<SubmitPaperResponse>(taro, {
      url: '/api/quiz/submit',
      method: 'POST',
      data: { ...input, source: 'card' },
    })) as { data?: unknown } | undefined
  } catch (error) {
    if (isConflict(error)) throw new PaperConflictError()
    throw error
  }
  if (isConflict(res)) throw new PaperConflictError()
  const body = res?.data as SubmitPaperResponse | null
  if (!body?.success || typeof body.sessionId !== 'string') {
    throw new Error('交卷失败')
  }
  return body.sessionId
}
