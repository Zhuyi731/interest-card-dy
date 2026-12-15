import { useCallback, useEffect, useRef, useState } from 'react'
import { View, Text } from '@tarojs/components'
import { useLoad, useCardTaro, useReady, useDidShow } from '@tarojs/taro'
import { navigateToMiniProgram } from '@open-dy/vibecoding-sdk-opencard/interest-card/runtime/opencard'
import {
  extractOpenCardLoadData,
  fetchCardData,
  resolveCardData,
  type OpenCardLoadData,
  type PaperView,
} from '@/services/card-data'
import { PaperConflictError, submitPaper } from '@/services/quiz'
import { QuestionPanel } from '@/components/question-panel'
import { ResultPanel, type RankState } from '@/components/result-panel'
import './index.css'

// APP_ID 由构建阶段注入，空值不预加载。
const miniAppPreloadAppList = [APP_ID].filter((id) => id.length > 0)

type Phase = 'loading' | 'error' | 'question' | 'result'

function pickTitle(paper: PaperView, score: number): string {
  const tier = paper.titleTiers.find((item) => score >= item.min && score <= item.max)
  return tier ? tier.title : ''
}

function countCorrect(paper: PaperView, answers: number[]): number {
  return answers.reduce((sum, answer, i) => sum + (answer === paper.questions[i]?.answerIndex ? 1 : 0), 0)
}

export default function IndexPage() {
  const taroRef = useRef<openCardTaro>()
  const mountedRef = useRef(true)
  const roundRef = useRef('')
  const busyRef = useRef(false)
  const submittedRoundRef = useRef('')
  const bootstrappedRef = useRef(false)
  const loadDataRef = useRef<OpenCardLoadData>()
  const nextPaperRef = useRef<PaperView | null>(null)
  const miniAppReadyRef = useRef(false)
  const miniAppShownRef = useRef(false)
  const miniAppPreloadAttemptedRef = useRef(false)

  const [paper, setPaper] = useState<PaperView | null>(null)
  const [phase, setPhase] = useState<Phase>('loading')
  const [index, setIndex] = useState(0)
  const [answers, setAnswers] = useState<number[]>([])
  const [sessionId, setSessionId] = useState<string | null>(null)
  const [rankText, setRankText] = useState('')
  const [rankState, setRankState] = useState<RankState>('pending')

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  const startRound = useCallback((nextPaper: PaperView | undefined) => {
    if (!mountedRef.current) return
    if (!nextPaper?.questions?.length) {
      setPhase('error')
      return
    }
    roundRef.current = nextPaper.paperId
    nextPaperRef.current = null
    setPaper(nextPaper)
    setIndex(0)
    setAnswers([])
    setSessionId(null)
    setRankText('')
    setRankState('pending')
    setPhase('question')
  }, [])

  const bootstrapCardData = useCallback(async () => {
    const taro = taroRef.current
    if (!taro) return
    const data = await resolveCardData(taro, loadDataRef.current)
    startRound(data?.views.paper)
  }, [startRound])

  const tryBootstrapCardData = useCallback(() => {
    if (bootstrappedRef.current || !taroRef.current) return
    bootstrappedRef.current = true
    void bootstrapCardData()
  }, [bootstrapCardData])

  useLoad((...args: unknown[]) => {
    const query = args[0] as Record<string, unknown> | undefined
    const data = args[1] as OpenCardLoadData | undefined
    loadDataRef.current = extractOpenCardLoadData(query, data)
    tryBootstrapCardData()
  })

  const tryPreloadMiniApps = useCallback(() => {
    if (miniAppPreloadAttemptedRef.current || !miniAppReadyRef.current || !miniAppShownRef.current) return
    const taro = taroRef.current
    if (!taro) return
    miniAppPreloadAttemptedRef.current = true
    if (miniAppPreloadAppList.length === 0) return
    if (typeof taro?.preloadMiniApp !== 'function') return
    try {
      void Promise.resolve(taro.preloadMiniApp({ appList: miniAppPreloadAppList })).catch(() => undefined)
    } catch {
      // best-effort
    }
  }, [])

  useCardTaro((taro) => {
    taroRef.current = taro
    tryBootstrapCardData()
    tryPreloadMiniApps()
  })

  useReady(() => {
    miniAppReadyRef.current = true
    tryPreloadMiniApps()
  })

  useDidShow(() => {
    miniAppShownRef.current = true
    tryPreloadMiniApps()
  })

  /** 重试和未预取到试卷的下一局都重新取题，不复用初始试卷。 */
  const handleReload = useCallback(async () => {
    const taro = taroRef.current
    if (!taro || busyRef.current) return
    busyRef.current = true
    try {
      setPhase('loading')
      const data = await fetchCardData(taro)
      startRound(data?.views.paper)
    } finally {
      busyRef.current = false
    }
  }, [startRound])

  const handleChoose = useCallback(
    (optionIndex: number) => {
      setAnswers((prev) => {
        if (prev[index] !== undefined) return prev
        const next = prev.slice()
        next[index] = optionIndex
        return next
      })
    },
    [index],
  )

  const submitAndFetchRank = useCallback(async (currentPaper: PaperView, finalAnswers: number[]) => {
    const taro = taroRef.current
    if (!taro) return
    const isCurrent = () => mountedRef.current && roundRef.current === currentPaper.paperId
    setRankState('pending')
    try {
      const id = await submitPaper(taro, {
        paperId: currentPaper.paperId,
        questionIds: currentPaper.questions.map((question) => question.id),
        answers: finalAnswers,
      })
      if (!isCurrent()) return
      setSessionId(id)
      const refreshed = await fetchCardData(taro, id)
      if (!isCurrent()) return
      if (refreshed) nextPaperRef.current = refreshed.views.paper
      const result = refreshed?.views.result
      if (result && result.sessionId === id) {
        setRankText(result.rankText)
        setRankState('ready')
      } else {
        setRankState('failed')
      }
    } catch (error) {
      if (!isCurrent()) return
      if (error instanceof PaperConflictError) {
        setRankState('stale')
        const fresh = await fetchCardData(taro)
        if (!isCurrent()) return
        if (fresh) nextPaperRef.current = fresh.views.paper
        return
      }
      console.error('[quiz] submit failed', error)
      setRankState('failed')
    }
  }, [])

  const handleNext = useCallback(() => {
    if (!paper || answers[index] === undefined) return
    if (index < paper.questions.length - 1) {
      setIndex(index + 1)
      return
    }
    if (submittedRoundRef.current === paper.paperId) return
    submittedRoundRef.current = paper.paperId
    setPhase('result')
    void submitAndFetchRank(paper, answers)
  }, [paper, answers, index, submitAndFetchRank])

  const handleRetryRank = useCallback(() => {
    if (paper) void submitAndFetchRank(paper, answers)
  }, [paper, answers, submitAndFetchRank])

  const handleViewReport = useCallback(() => {
    const taro = taroRef.current
    if (!taro || !sessionId) return
    void navigateToMiniProgram(taro, {
      path: `pages/report/index?sessionId=${encodeURIComponent(sessionId)}`,
    })
  }, [sessionId])

  const handleRestart = useCallback(() => {
    if (busyRef.current) return
    if (roundRef.current !== paper?.paperId) return
    const prepared = nextPaperRef.current
    if (prepared && prepared.paperId !== paper?.paperId) {
      startRound(prepared)
      return
    }
    void handleReload()
  }, [paper, startRound, handleReload])

  const correctCount = paper ? countCorrect(paper, answers) : 0
  const question = paper?.questions[index]

  return (
    <View className="widget-root" __lynx_timing_flag="__lynx_timing_actual_fmp">
      {phase === 'loading' ? (
        <View className="widget-body widget-adaptive">
          <Text className="widget-state-message">考卷分发中…</Text>
        </View>
      ) : null}
      {phase === 'error' ? (
        <View className="widget-body widget-adaptive">
          <Text className="widget-state-message">考卷没送到</Text>
          <View className="state-retry" onClick={handleReload}>
            <Text className="state-retry-text">点此重试</Text>
          </View>
        </View>
      ) : null}
      {phase === 'question' && paper && question ? (
        <QuestionPanel
          key={question.id}
          question={question}
          bankSize={paper.bankSize}
          index={index}
          marks={paper.questions.map((item, i) => answers[i] === undefined ? undefined : answers[i] === item.answerIndex)}
          correctCount={correctCount}
          chosen={answers[index]}
          onChoose={handleChoose}
          onNext={handleNext}
        />
      ) : null}
      {phase === 'result' && paper ? (
        <ResultPanel
          score={correctCount}
          total={paper.questions.length}
          title={pickTitle(paper, correctCount)}
          rankState={rankState}
          rankText={rankText}
          marks={paper.questions.map((item, i) => answers[i] === item.answerIndex)}
          onViewReport={handleViewReport}
          onRetryRank={handleRetryRank}
          onRestart={handleRestart}
        />
      ) : null}
    </View>
  )
}
