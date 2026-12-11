import { useState } from 'react'
import { View, Text, Input } from '@tarojs/components'

export type Feedback =
  | { kind: 'result'; hits: { ch: string; count: number }[]; misses: string[]; hint?: boolean }
  | { kind: 'info' | 'error' | 'success'; text: string }

interface GuessBarProps {
  value: string
  busy: boolean
  /** 本地已判定、正在等服务端结算（猜出歌名后）：禁止继续输入。 */
  locked: boolean
  feedback: Feedback | null
  wrongChars: string[]
  onInput: (value: string) => void
  onSubmit: () => void
  onFeedbackTap: () => void
}

function ResultChips({ feedback }: { feedback: Extract<Feedback, { kind: 'result' }> }) {
  const { hits, misses, hint } = feedback
  return (
    <View className="feedback-chips">
      {hits.length > 0 ? (
        <Text className="feedback-label feedback-label--hit">{hint ? '提示揭开' : '猜中'}</Text>
      ) : null}
      {hits.map((hit) => (
        <View key={`hit-${hit.ch}`} className="chip chip--hit">
          <Text className="chip-text chip-text--hit">{`${hit.ch} ×${hit.count}`}</Text>
        </View>
      ))}
      {misses.length > 0 ? <Text className="feedback-label feedback-label--miss">歌里没有</Text> : null}
      {misses.map((ch) => (
        <View key={`miss-${ch}`} className="chip chip--miss">
          <Text className="chip-text chip-text--miss">{ch}</Text>
        </View>
      ))}
    </View>
  )
}

function FeedbackLine({ feedback, wrongChars }: { feedback: Feedback | null; wrongChars: string[] }) {
  if (!feedback) {
    if (wrongChars.length === 0) return <Text className="feedback-text feedback-text--muted">每次猜一个字</Text>
    return <Text className="feedback-text feedback-text--muted">{`猜错过：${wrongChars.slice(-8).join(' ')}`}</Text>
  }
  if (feedback.kind === 'result') return <ResultChips feedback={feedback} />
  return <Text className={`feedback-text feedback-text--${feedback.kind}`}>{feedback.text}</Text>
}

export function GuessBar({
  value,
  busy,
  locked,
  feedback,
  wrongChars,
  onInput,
  onSubmit,
  onFeedbackTap,
}: GuessBarProps) {
  const disabled = busy || locked
  // 点输入框所在区域时由程序请求聚焦：真机上原生点击偶尔传不到输入框，用 focus 属性兜底。
  const [focusRequested, setFocusRequested] = useState(false)
  return (
    <View className="guess-bar">
      <View className="guess-feedback" onClick={onFeedbackTap}>
        <FeedbackLine feedback={feedback} wrongChars={wrongChars} />
      </View>
      <View className="guess-row">
        <View
          className="guess-input-box"
          onClick={() => setFocusRequested(true)}
        >
        <Input
          className="guess-input"
          value={value}
          type="text"
          maxlength={40}
          placeholder="输入一个字"
          placeholderStyle="color: rgba(255,255,255,0.45); font-size: 14px"
          confirmType="send"
          confirmHold
          holdKeyboard
          focus={focusRequested}
          onBlur={() => setFocusRequested(false)}
          onInput={(event) => onInput(event.detail.value)}
          onConfirm={onSubmit}
        />
        </View>
        <View className={`guess-button${disabled ? ' guess-button--busy' : ''}`} onClick={onSubmit}>
          <Text className="guess-button-text">{busy ? '稍等' : '猜'}</Text>
        </View>
      </View>
    </View>
  )
}
