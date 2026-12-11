import { Network } from '@/network'

export interface PublicQuestion {
  id: string
  categoryLabel: string
  stem: string
  options: string[]
  answerIndex: number
  explanation: string
  funFact: string
}

export interface TitleTier {
  min: number
  max: number
  title: string
}

export interface PaperPayload {
  paperId: string
  questions: PublicQuestion[]
  titleTiers: TitleTier[]
}

export interface ReportItem {
  question: PublicQuestion
  chosenIndex: number
  correct: boolean
}

export interface SessionReport {
  sessionId: string
  score: number
  total: number
  title: string
  rankText: string
  items: ReportItem[]
}

export async function fetchPaper(): Promise<PaperPayload> {
  const res = await Network.request({ url: '/api/quiz/paper', method: 'GET' })
  const body = res.data as PaperPayload | undefined
  if (!body || !Array.isArray(body.questions) || body.questions.length === 0) {
    throw new Error('取题失败')
  }
  return body
}

export async function submitPaper(paper: PaperPayload, answers: number[]): Promise<string> {
  const res = await Network.request({
    url: '/api/quiz/submit',
    method: 'POST',
    data: {
      paperId: paper.paperId,
      questionIds: paper.questions.map((question) => question.id),
      answers,
      source: 'landing',
    },
  })
  const body = res.data as { success?: boolean; sessionId?: string } | undefined
  if (!body?.success || typeof body.sessionId !== 'string') {
    throw new Error('交卷失败')
  }
  return body.sessionId
}

/** 查不到（404）返回 null；其他失败抛错。 */
export async function fetchReport(sessionId: string): Promise<SessionReport | null> {
  const res = await Network.request({ url: `/api/quiz/session/${encodeURIComponent(sessionId)}`, method: 'GET' })
  if (res.statusCode === 404) {
    return null
  }
  const body = res.data as SessionReport | undefined
  if (!body || !Array.isArray(body.items)) {
    throw new Error('成绩单加载失败')
  }
  return body
}
