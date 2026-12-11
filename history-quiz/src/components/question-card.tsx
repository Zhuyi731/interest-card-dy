import { View, Text } from '@tarojs/components'
import type { PublicQuestion } from '@/services/quiz'

const OPTION_KEYS = ['A', 'B', 'C', 'D']

interface QuestionCardProps {
  question: PublicQuestion
  chosen: number | undefined
  onChoose: (optionIndex: number) => void
}

// 小程序端 view 默认无 border-style，仅写 border-2 + 颜色画不出边框，必须显式 border-solid
function optionTone(question: PublicQuestion, optionIndex: number, chosen: number | undefined): string {
  if (chosen === undefined) return 'bg-[#f1e4c3] shadow-[0_2px_0_#C9B48A]'
  if (optionIndex === question.answerIndex) {
    return 'bg-[#f1e4c3] border-2 border-solid border-[#c8322b] shadow-[0_2px_0_#C9B48A]'
  }
  if (optionIndex === chosen) return 'bg-[#B5A88E]'
  return 'bg-[#f1e4c3] opacity-50 shadow-[0_2px_0_#C9B48A]'
}

export function QuestionCard({ question, chosen, onChoose }: QuestionCardProps) {
  const answered = chosen !== undefined
  const isCorrect = answered && chosen === question.answerIndex

  return (
    <View className="flex flex-col">
      <Text className="mb-4 block font-cn-serif text-lg font-bold leading-7 text-[#f1e4c3]">{question.stem}</Text>
      <View className="flex flex-col gap-3">
        {question.options.map((option, optionIndex) => {
          const isChosen = optionIndex === chosen
          return (
            <View
              key={option}
              className={`relative flex items-center rounded-lg px-4 py-3 ${optionTone(question, optionIndex, chosen)}`}
              onClick={() => {
                if (!answered) onChoose(optionIndex)
              }}
            >
              <Text className="mr-3 font-cn-serif text-base font-bold text-[#c8322b]">{OPTION_KEYS[optionIndex]}</Text>
              <Text className="font-cn-serif text-base font-semibold text-[#2b2118]">{option}</Text>
              {isChosen && isCorrect ? (
                <View className="seal-enter absolute -top-2 right-2 flex h-11 w-11 -rotate-12 items-center justify-center rounded-md border-2 border-solid border-[#c8322b] bg-transparent">
                  <Text className="font-cn-serif text-2xl font-bold text-[#c8322b]">中</Text>
                </View>
              ) : null}
              {isChosen && !isCorrect ? (
                <View className="ink-enter absolute left-4 right-4 top-1/2 mt-1.5 h-1 -rotate-3 rounded-full bg-[#2b2118]/70" />
              ) : null}
            </View>
          )
        })}
      </View>
      {answered ? (
        <View className="mt-4 flex flex-col border-l-2 border-solid border-[#C8322B] pl-3">
          <Text className={`block text-base font-bold ${isCorrect ? 'text-[#e0b55a]' : 'text-[#ff8a7a]'}`}>
            {isCorrect ? '答对了！' : `正确答案：${question.options[question.answerIndex]}`}
          </Text>
          <Text className="mt-1 block text-sm leading-6 text-[#f1e4c3]/80">{question.explanation}</Text>
          {question.funFact ? (
            <View className="mt-2 flex flex-row items-start gap-2">
              <View className="shrink-0 rounded bg-[#C8322B] px-2 py-0.5">
                <Text className="block text-sm font-bold text-[#f3e6c8]">冷知识</Text>
              </View>
              <Text className="block flex-1 text-sm leading-6 text-[#f1e4c3]/80">{question.funFact}</Text>
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  )
}
