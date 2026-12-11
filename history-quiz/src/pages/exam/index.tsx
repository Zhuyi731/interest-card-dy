import { View, Text } from '@tarojs/components'
import Taro, { useLoad } from '@tarojs/taro'
import { useCallback, useRef, useState } from 'react'
import { CustomNavSpace } from '@/components/custom-nav-space'
import { QuestionCard } from '@/components/question-card'
import { StampGrid } from '@/components/stamp-grid'
import { StateMessage } from '@/components/state-message'
import { fetchPaper, submitPaper, type PaperPayload } from '@/services/quiz'

type Phase = 'loading' | 'error' | 'answering' | 'submitting' | 'submitError'

export default function ExamPage() {
  const submittingRef = useRef(false)
  const [paper, setPaper] = useState<PaperPayload | null>(null)
  const [phase, setPhase] = useState<Phase>('loading')
  const [index, setIndex] = useState(0)
  const [answers, setAnswers] = useState<number[]>([])

  const load = useCallback(async () => {
    setPhase('loading')
    try {
      const next = await fetchPaper()
      setPaper(next)
      setIndex(0)
      setAnswers([])
      setPhase('answering')
    } catch (error) {
      console.error('[exam] fetch paper failed', error)
      setPhase('error')
    }
  }, [])

  useLoad(() => {
    void load()
  })

  const choose = useCallback(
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

  const submit = useCallback(async () => {
    if (!paper || submittingRef.current) return
    submittingRef.current = true
    setPhase('submitting')
    try {
      const sessionId = await submitPaper(paper, answers)
      await Taro.redirectTo({ url: `/pages/report/index?sessionId=${encodeURIComponent(sessionId)}` })
    } catch (error) {
      console.error('[exam] submit failed', error)
      setPhase('submitError')
    } finally {
      submittingRef.current = false
    }
  }, [paper, answers])

  const next = useCallback(() => {
    if (!paper || answers[index] === undefined || phase === 'submitting') return
    if (index < paper.questions.length - 1) {
      setIndex(index + 1)
      return
    }
    void submit()
  }, [paper, answers, index, phase, submit])

  const question = paper?.questions[index]
  const chosen = answers[index]
  const isLast = paper ? index === paper.questions.length - 1 : false
  const correctCount = paper ? answers.filter((answer, i) => answer === paper.questions[i].answerIndex).length : 0
  const marks = paper
    ? paper.questions.map((item, i) => (answers[i] === undefined ? undefined : answers[i] === item.answerIndex))
    : []
  const nextDisabled = chosen === undefined || phase === 'submitting'

  return (
    <View className="flex min-h-screen flex-col page-bg px-6 pb-10">
      <CustomNavSpace />
      {phase === 'loading' ? <StateMessage text="考卷分发中…" /> : null}
      {phase === 'error' ? <StateMessage text="考卷没送到" actionText="点此重试" onAction={() => void load()} /> : null}
      {phase !== 'loading' && phase !== 'error' && paper && question ? (
        <View className="flex flex-1 flex-col pt-4">
          <View className="mb-4 flex items-center justify-between">
            <Text className="text-sm text-[#f1e4c3]/70">
              {`第 ${index + 1}/${paper.questions.length} 题 · ${question.categoryLabel}`}
            </Text>
            <Text className="text-sm font-semibold text-[#e0b55a]">{`中 ${correctCount}`}</Text>
          </View>
          <View className="mb-4">
            <StampGrid marks={marks} />
          </View>
          <QuestionCard key={question.id} question={question} chosen={chosen} onChoose={choose} />
          <View className="mt-auto pt-8">
            {phase === 'submitError' ? (
              <Text className="mb-3 block text-center text-sm text-[#ff8a7a]">交卷失败，请再点一次</Text>
            ) : null}
            <View className={`rounded-xl py-3 ${nextDisabled ? 'bg-[#e0b55a]/40' : 'bg-[#e0b55a]'}`} onClick={next}>
              <Text className="block text-center text-base font-semibold text-[#2b2118]">
                {phase === 'submitting' ? '阅卷中…' : isLast ? '交卷' : '下一题'}
              </Text>
            </View>
          </View>
        </View>
      ) : null}
    </View>
  )
}
