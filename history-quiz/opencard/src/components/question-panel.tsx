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
  index: number
  total: number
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

export function QuestionPanel(props: QuestionPanelProps) {
  const { question, index, total, correctCount, chosen, onChoose, onNext } = props
  const answered = chosen !== undefined
  const isCorrect = answered && chosen === question.answerIndex
  const isLast = index === total - 1
  const feedbackText = isCorrect ? question.explanation : question.funFact || question.explanation

  return (
    <>
      <View className="widget-header quiz-header">
        <Text className="quiz-progress">{`第 ${index + 1}/${total} 题 · ${question.categoryLabel}`}</Text>
        <Text className="quiz-tally">{`中 ${correctCount}`}</Text>
      </View>
      <View className="widget-body quiz-body">
        <Text className="quiz-stem">{question.stem}</Text>
        {OPTION_ROWS.map((row) => (
          <View key={row.join('-')} className="quiz-option-row">
            {row.map((optionIndex) => {
              const state = optionState(question, optionIndex, chosen)
              const isChosen = optionIndex === chosen
              return (
                <View
                  key={question.options[optionIndex]}
                  className={`quiz-option quiz-option-${state}`}
                  onClick={() => onChoose(optionIndex)}
                >
                  <Text className="quiz-option-key">{OPTION_KEYS[optionIndex]}</Text>
                  <Text className="quiz-option-text">{question.options[optionIndex]}</Text>
                  {isChosen && isCorrect ? (
                    <View className="seal seal-mark seal-enter">
                      <Text className="seal-mark-text">中</Text>
                    </View>
                  ) : null}
                  {isChosen && !isCorrect ? <View className="ink-strike ink-enter" /> : null}
                </View>
              )
            })}
          </View>
        ))}
        {answered ? (
          <View className="quiz-feedback">
            <Text className={isCorrect ? 'quiz-feedback-title is-correct' : 'quiz-feedback-title is-wrong'}>
              {isCorrect ? '答对了！' : `正确答案：${question.options[question.answerIndex]}`}
            </Text>
            <Text className="quiz-feedback-text">{feedbackText}</Text>
          </View>
        ) : null}
      </View>
      <View className="widget-footer">
        <View
          className={answered ? 'widget-primary-cta quiz-cta' : 'widget-primary-cta quiz-cta quiz-cta-disabled'}
          onClick={answered ? onNext : undefined}
        >
          <Text className={answered ? 'widget-primary-cta-text quiz-cta-text' : 'widget-primary-cta-text quiz-cta-text quiz-cta-text-disabled'}>
            {isLast ? '交卷' : '下一题'}
          </Text>
        </View>
      </View>
    </>
  )
}
