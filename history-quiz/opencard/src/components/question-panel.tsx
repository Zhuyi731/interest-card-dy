import { View, Text } from '@tarojs/components'
import type { CardQuestion } from '@/services/card-data'

const OPTION_KEYS = ['A', 'B', 'C', 'D']
const OPTION_ROWS = [
  [0, 1],
  [2, 3],
]

type OptionState = 'idle' | 'correct' | 'wrong' | 'dim'

interface QuestionPanelProps {
  question: CardQuestion
  bankSize?: number
  index: number
  marks: (boolean | undefined)[]
  correctCount: number
  chosen: number | undefined
  onChoose: (optionIndex: number) => void
  onNext: () => void
}

function optionState(question: CardQuestion, optionIndex: number, chosen: number | undefined): OptionState {
  if (chosen === undefined) return 'idle'
  if (optionIndex === question.answerIndex) return 'correct'
  if (optionIndex === chosen) return 'wrong'
  return 'dim'
}

/** 中等长度的问题优先在停顿处换行，避免第二行只剩一个字和问号。 */
function stemLines(stem: string): string[] {
  if (stem.length <= 15) return [stem]
  for (const punctuation of ['，', '”', '》', '）']) {
    const split = stem.indexOf(punctuation) + 1
    if (split >= 5 && split <= 13 && stem.length - split >= 5 && stem.length - split <= 13) {
      return [stem.slice(0, split), stem.slice(split)]
    }
  }
  return [stem]
}

export function QuestionPanel(props: QuestionPanelProps) {
  const { question, bankSize, index, marks, correctCount, chosen, onChoose, onNext } = props
  const total = marks.length
  const answered = chosen !== undefined
  const isCorrect = answered && chosen === question.answerIndex
  const isLast = index === total - 1
  const tally = index === 0 && !answered && bankSize ? `题库 ${bankSize} 道` : `答对 ${correctCount} 题`
  const feedbackText = isCorrect ? question.explanation : question.funFact || question.explanation
  const lines = stemLines(question.stem)
  const balance = lines.length === 1 && question.stem.length >= 16 && question.stem.length <= 20

  return (
    <>
      <View className="widget-header quiz-header">
        <View className="quiz-meta">
          <View className="quiz-meta-seal">
            <Text className="quiz-meta-character">考</Text>
          </View>
          <Text className="quiz-progress">{`第 ${index + 1}/${total} 题 · ${question.categoryLabel}`}</Text>
          <Text className="quiz-tally">{tally}</Text>
        </View>
        <View className="quiz-stamps">
          {marks.map((hit, i) => {
            const status = hit === true ? 'hit' : hit === false ? 'miss' : i === index ? 'current' : 'pending'
            return (
              <View key={i} className={`quiz-stamp quiz-stamp-${status}`}>
                <Text className="quiz-stamp-text">{hit === undefined ? String(i + 1) : hit ? '中' : '×'}</Text>
              </View>
            )
          })}
        </View>
      </View>
      <View className="widget-body quiz-body">
        <View className={balance ? 'quiz-prompt quiz-prompt-balanced' : 'quiz-prompt'}>
          {lines.map((line, i) => (
            <Text key={i} className="quiz-stem">{line}</Text>
          ))}
        </View>
        {OPTION_ROWS.map((row) => (
          <View key={row.join('-')} className="quiz-option-row">
            {row.map((optionIndex) => {
              const state = optionState(question, optionIndex, chosen)
              const isChosen = optionIndex === chosen
              const label = question.options[optionIndex]
              const longLabel = label.length > 4
              const stamped = isChosen && isCorrect
              return (
                <View
                  key={label}
                  className={`quiz-option quiz-option-${state}`}
                  onClick={answered ? undefined : () => onChoose(optionIndex)}
                >
                  {stamped && longLabel ? null : <Text className="quiz-option-key">{OPTION_KEYS[optionIndex]}</Text>}
                  {stamped ? (
                    <View className={`seal seal-enter ${longLabel ? 'seal-inline' : 'seal-mark'}`}>
                      <Text className="seal-mark-text">中</Text>
                    </View>
                  ) : null}
                  <Text className={longLabel ? 'quiz-option-text quiz-option-long' : 'quiz-option-text'}>{label}</Text>
                  {isChosen && !isCorrect ? <View className="ink-strike ink-enter" /> : null}
                </View>
              )
            })}
          </View>
        ))}
        {!answered ? (
          <View className="quiz-hint">
            <View className="quiz-hint-line" />
            <Text className="quiz-hint-text">点选答案，答对盖章</Text>
            <View className="quiz-hint-line" />
          </View>
        ) : null}
      </View>
      {answered ? (
        <View className="widget-footer quiz-footer">
          <View className="quiz-feedback">
            <Text className={isCorrect ? 'quiz-feedback-title is-correct' : 'quiz-feedback-title is-wrong'}>
              {isCorrect ? '答对了！' : `正确答案：${question.options[question.answerIndex]}`}
            </Text>
            <Text className="quiz-feedback-text">{feedbackText}</Text>
          </View>
          <View className="widget-primary-cta quiz-cta" onClick={onNext}>
            <Text className="widget-primary-cta-text quiz-cta-text">{isLast ? '交卷' : '下一题'}</Text>
          </View>
        </View>
      ) : null}
    </>
  )
}
