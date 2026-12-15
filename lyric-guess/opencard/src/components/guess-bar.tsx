import { useState } from 'react'
import { View, Text } from '@tarojs/components'
import type { BoardView } from '../../card-data/types'
import { cluePage, titleLength } from '@/lib/local-judge'

const PAGE_SIZE = 8

export type Feedback =
  | { kind: 'result'; hits: { ch: string; count: number }[]; misses: string[]; hint?: boolean }
  | { kind: 'info' | 'error' | 'success'; text: string }

interface GuessBarProps {
  board: BoardView
  answer: number[] | null
  slot: number | null
  unchanged: boolean
  onEdit: (index: number | null) => void
  onSubmit: () => void
  onToggle: () => void
  locked: boolean
  feedback: Feedback | null
  onPick: (index: number) => void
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
      {misses.length > 0 ? <Text className="feedback-label feedback-label--miss">没找到</Text> : null}
      {misses.map((ch) => (
        <View key={`miss-${ch}`} className="chip chip--miss">
          <Text className="chip-text chip-text--miss">{ch}</Text>
        </View>
      ))}
    </View>
  )
}

function FeedbackLine({ feedback }: { feedback: Feedback | null }) {
  if (!feedback) return <Text className="feedback-text feedback-text--info">点字找歌词线索</Text>
  if (feedback.kind === 'result') return <ResultChips feedback={feedback} />
  return <Text className={`feedback-text feedback-text--${feedback.kind}`}>{feedback.text}</Text>
}

export function GuessBar({ board, answer, slot, unchanged, locked, feedback, onPick, onEdit, onToggle, onSubmit, onFeedbackTap }: GuessBarProps) {
  const [requestedPage, setPage] = useState(0)
  const page = cluePage(board, requestedPage, PAGE_SIZE)
  const pages = Math.ceil(board.choices.length / PAGE_SIZE)
  const start = page * PAGE_SIZE
  if (answer !== null) {
    const ready = answer.length === titleLength(board) && !unchanged && slot === null
    const message = feedback && feedback.kind !== 'result' ? feedback.text : ''
    const prompt = slot !== null ? `选字替换第 ${slot + 1} 格`
      : unchanged ? `${board.lastMatch === null ? '刚刚猜过' : `对了 ${board.lastMatch} 个位置`}，点歌名改字`
      : ready ? '可提交，点歌名格改字' : '按顺序选字，可重复点'
    return (
      <View className="guess-bar">
        <View className="answer-info" onClick={onFeedbackTap}>
          <Text className={`feedback-text ${message || (unchanged && slot === null) ? 'feedback-text--error' : 'feedback-text--info'}`}>
            {message || prompt}
          </Text>
          <Text className="answer-left">答错可再猜</Text>
        </View>
        {[0, 8].map(startIndex => (
          <View key={startIndex} className="guess-row answer-row">
            {board.answerChoices.slice(startIndex, startIndex + 8).map((ch, offset) => (
              <View
                key={ch}
                className={`guess-key answer-key ${answer.includes(startIndex + offset) ? 'answer-key--used' : 'guess-key--ready'}`}
                onClick={() => { if (!locked) onEdit(startIndex + offset) }}
              >
                <Text className="guess-letter">{ch.toUpperCase()}</Text>
              </View>
            ))}
          </View>
        ))}
        <View className="guess-row">
          <View className="answer-action" onClick={onToggle}>
            <Text className="answer-action-text">看线索</Text>
          </View>
          <View className={`answer-action${answer.length ? '' : ' answer-dim'}`} onClick={() => { if (!locked) onEdit(null) }}>
            <Text className="answer-action-text">退格</Text>
          </View>
          <View className={`answer-action answer-main${ready && !locked ? '' : ' answer-dim'}`} onClick={onSubmit}>
            <Text className="answer-main-text">{locked ? '请稍等' : '提交'}</Text>
          </View>
        </View>
      </View>
    )
  }
  return (
    <View className="guess-bar">
      <View className="guess-controls">
        <View className="guess-feedback" onClick={onFeedbackTap}>
          <FeedbackLine feedback={feedback} />
        </View>
        {pages > 1 ? (
          <View className="guess-next" onClick={() => setPage((page + 1) % pages)}>
            <Text className="guess-next-text">{`换一批 ${page + 1}/${pages}`}</Text>
          </View>
        ) : null}
        <View className="guess-next answer-main" onClick={onToggle}>
          <Text className="answer-main-text">{unchanged ? '改歌名' : '去拼歌名'}</Text>
        </View>
      </View>
      <View className="guess-row">
        {board.choices.slice(start, start + PAGE_SIZE).map((ch, offset) => {
          const known = board.knownChars.includes(ch)
          const state = !known ? 'ready' : board.wrongChars.includes(ch) ? 'miss' : 'hit'
          return (
            <View
              key={ch}
              className={`guess-key guess-key--${state}`}
              onClick={() => { if (!locked && !known) onPick(start + offset) }}
            >
              <Text className={`guess-letter guess-letter--${state}`}>{ch.toUpperCase()}</Text>
            </View>
          )
        })}
      </View>
    </View>
  )
}
