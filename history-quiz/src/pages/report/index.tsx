import { View, Text } from '@tarojs/components'
import Taro, { useLoad, useRouter } from '@tarojs/taro'
import { useCallback, useState } from 'react'
import { CustomNavSpace } from '@/components/custom-nav-space'
import { StampGrid } from '@/components/stamp-grid'
import { StateMessage } from '@/components/state-message'
import { fetchReport, type SessionReport } from '@/services/quiz'

type Phase = 'loading' | 'error' | 'ready'

export default function ReportPage() {
  const router = useRouter()
  const sessionId = typeof router.params.sessionId === 'string' ? router.params.sessionId : ''
  const [report, setReport] = useState<SessionReport | null>(null)
  const [phase, setPhase] = useState<Phase>('loading')

  const goHome = useCallback(() => {
    Taro.redirectTo({ url: '/pages/index/index' }).catch((error: unknown) => {
      console.error('[report] goHome failed', error)
      setPhase('error')
    })
  }, [])

  const load = useCallback(async () => {
    if (!sessionId) {
      goHome()
      return
    }
    setPhase('loading')
    try {
      const next = await fetchReport(sessionId)
      if (!next) {
        goHome()
        return
      }
      setReport(next)
      setPhase('ready')
    } catch (error) {
      console.error('[report] load failed', error)
      setPhase('error')
    }
  }, [sessionId, goHome])

  useLoad(() => {
    void load()
  })

  const retake = () => {
    void Taro.redirectTo({ url: '/pages/exam/index' })
  }

  return (
    <View className="flex min-h-screen flex-col page-bg px-6 pb-10">
      <CustomNavSpace />
      {phase === 'loading' ? <StateMessage text="成绩单誊写中…" /> : null}
      {phase === 'error' ? <StateMessage text="成绩单没取到" actionText="点此重试" onAction={() => void load()} /> : null}
      {phase === 'ready' && report ? (
        <View className="flex flex-col pt-4">
          <View className="flex flex-col items-center rounded-lg border-2 border-solid border-[#b8903f] bg-gradient-to-b from-[#3a2a14] to-[#1e160c] shadow-[0_0_1.5rem_rgba(224,181,90,0.18)]">
            <View className="flex w-full items-center justify-center rounded-t bg-[#8e1f17] py-1">
              <Text className="block font-cn-serif text-sm font-bold text-[#b8903f]">金 榜 题 名</Text>
            </View>
            <View className="flex w-full flex-col items-center px-4 py-5">
              <Text className="block font-cn-serif text-6xl font-black text-[#b8903f]">{report.title}</Text>
              <Text className="mt-2 block text-base text-[#f1e4c3]">{`${report.score}/${report.total}`}</Text>
              <View className="mt-3">
                <StampGrid marks={report.items.map((item) => item.correct)} />
              </View>
              <Text className="mt-3 block text-sm text-[#f1e4c3]/80">{report.rankText}</Text>
            </View>
          </View>
          <Text className="mb-3 mt-8 block font-cn-serif text-lg font-bold text-[#f1e4c3]">逐题回顾</Text>
          <View className="flex flex-col gap-4">
            {report.items.map((item, i) => (
              <View
                key={item.question.id}
                className={`rounded-xl bg-[#f1e4c3] p-4 ${item.correct ? '' : 'border-2 border-solid border-[#c8322b]'}`}
              >
                <View className="mb-2 flex items-center justify-between">
                  <Text className="text-sm text-[#2b2118]/75">{`第 ${i + 1} 题 · ${item.question.categoryLabel}`}</Text>
                  <Text className={`text-sm font-bold ${item.correct ? 'text-[#2f7d4f]' : 'text-[#c8322b]'}`}>
                    {item.correct ? '答对' : '答错'}
                  </Text>
                </View>
                <Text className="mb-2 block font-cn-serif text-base font-bold leading-6 text-[#2b2118]">
                  {item.question.stem}
                </Text>
                <Text className="block text-sm leading-6 text-[#2b2118]">
                  {`你的答案：${item.question.options[item.chosenIndex] ?? '未作答'}`}
                </Text>
                {!item.correct ? (
                  <Text className="block text-sm leading-6 text-[#c8322b]">
                    {`正确答案：${item.question.options[item.question.answerIndex]}`}
                  </Text>
                ) : null}
                <View className="mt-2 flex flex-col border-l-2 border-solid border-[#C8322B] pl-3">
                  <Text className="block text-sm leading-6 text-[#2b2118]/80">{`解析：${item.question.explanation}`}</Text>
                  {item.question.funFact ? (
                    <View className="mt-1 flex flex-row items-start gap-2">
                      <View className="shrink-0 rounded bg-[#C8322B] px-2 py-0.5">
                        <Text className="block text-sm font-bold text-[#f3e6c8]">冷知识</Text>
                      </View>
                      <Text className="block flex-1 text-sm leading-6 text-[#2b2118]/80">{item.question.funFact}</Text>
                    </View>
                  ) : null}
                </View>
              </View>
            ))}
          </View>
          <View className="mt-8 rounded-xl bg-[#e0b55a] py-3" onClick={retake}>
            <Text className="block text-center text-base font-semibold text-[#2b2118]">换一组题再考</Text>
          </View>
        </View>
      ) : null}
    </View>
  )
}
