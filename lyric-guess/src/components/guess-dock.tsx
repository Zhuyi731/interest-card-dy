import { useState } from 'react'
import { View, Text } from '@tarojs/components'
import type { BoardView } from '@/services/lyric'
import { cluePage, titleLength } from '@/lib/local-judge'

const PAGE_SIZE = 24

export type DockFeedback =
  | { kind: 'result'; hits: { ch: string; count: number }[]; misses: string[]; hint?: boolean }
  | { kind: 'info' | 'error' | 'success'; text: string }

interface GuessDockProps {
  board: BoardView
  answer: number[] | null
  slot: number | null
  unchanged: boolean
  onEdit: (index: number | null) => void
  onSubmit: () => void
  onToggle: () => void
  locked: boolean
  feedback: DockFeedback | null
  /** 每次出新结果加一，用作 key 让提示条重新播放弹出动画。 */
  feedbackSeq: number
  onPick: (index: number) => void
  onRetry?: () => void
}

const TEXT_COLOR: Record<'info' | 'error' | 'success', string> = {
  info: 'text-white',
  error: 'text-rose-400',
  success: 'text-cyan-300 font-semibold',
}

function FeedbackLine({ feedback }: { feedback: DockFeedback | null }) {
  if (!feedback) return <Text className="text-sm text-white">点字找歌词线索</Text>
  if (feedback.kind !== 'result') {
    return <Text className={`text-sm ${TEXT_COLOR[feedback.kind]}`}>{feedback.text}</Text>
  }
  const { hits, misses, hint } = feedback
  return (
    <View className="flex flex-row flex-wrap items-center justify-center gap-1">
      {hits.length > 0 ? (
        <Text className="text-sm font-semibold text-cyan-300 mr-1">{hint ? '提示揭开' : '猜中'}</Text>
      ) : null}
      {hits.map((hit) => (
        <Text key={`hit-${hit.ch}`} className="text-sm font-semibold text-cyan-300 bg-cyan-300/20 rounded px-2 py-0.5">
          {`${hit.ch} ×${hit.count}`}
        </Text>
      ))}
      {misses.length > 0 ? <Text className="text-sm font-semibold text-rose-400 mr-1">没找到</Text> : null}
      {misses.map((ch) => (
        <Text key={`miss-${ch}`} className="text-sm font-semibold text-rose-400 bg-rose-400/20 rounded px-2 py-0.5">
          {ch}
        </Text>
      ))}
    </View>
  )
}

export function GuessDock({ board, locked, feedback, feedbackSeq, answer, slot, unchanged, onPick, onEdit, onSubmit, onToggle, onRetry }: GuessDockProps) {
  const [requestedPage, setPage] = useState(0)
  const page = cluePage(board, requestedPage, PAGE_SIZE)
  const pages = Math.ceil(board.choices.length / PAGE_SIZE)
  const start = page * PAGE_SIZE
  const visible = board.choices.slice(start, start + PAGE_SIZE)
  const ready = answer !== null && answer.length === titleLength(board) && !unchanged && slot === null
  const prompt = slot !== null ? `正在改第 ${slot + 1} 格`
    : unchanged ? (board.lastMatch === null ? '刚刚猜过' : `对了 ${board.lastMatch} 个位置`)
    : ready ? '核对后提交' : `已填 ${answer?.length ?? 0} / ${titleLength(board)}`
  const display = answer ?? []
  const keys = answer ? board.answerChoices : visible

  return (
    <View className="shrink-0 px-4 pt-2 pb-6 ktv-dock border-t border-solid border-white/10">
      <View className="flex flex-row items-center justify-between mb-1">
        <Text className="text-xs text-white/80">
          {answer ? (slot !== null ? '选一个字替换高亮格' : ready || unchanged ? '点歌名中想改的字，再选新字' : '按顺序选字，同一个字可重复点') : `歌词已亮 ${board.revealedCount}/${board.totalCount} 字`}
        </Text>
        <Text className="text-xs font-semibold text-amber-200">{answer ? '答错可再猜' : '不限次数'}</Text>
      </View>
      <View className="flex flex-row items-center gap-2 mb-2">
        <View key={`feedback-${feedbackSeq}`} className="flex flex-1 items-center min-h-6 animate-feedback-pop" onClick={onRetry}>
          {answer && (!feedback || feedback.kind === 'result') ? (
            <Text className={`text-sm ${unchanged && slot === null ? 'text-rose-400' : 'text-white/90'}`}>{prompt}</Text>
          ) : <FeedbackLine feedback={feedback} />}
        </View>
        {answer ? (
          <View className="flex flex-row items-center gap-1">
            <Text className="rounded-full bg-white/10 px-3 py-2 text-sm text-white" onClick={onToggle}>看线索</Text>
            <Text
              className={`rounded-full bg-white/10 px-3 py-2 text-sm text-white ${answer.length ? '' : 'opacity-50'}`}
              onClick={() => { if (!locked) onEdit(null) }}
            >退格</Text>
            <Text
              className={`rounded-full bg-pink-400 px-4 py-2 text-sm font-bold text-purple-950 ${ready && !locked ? '' : 'opacity-50'}`}
              onClick={onSubmit}
            >{locked ? '稍等' : '提交'}</Text>
          </View>
        ) : (
          <View className="flex flex-row items-center gap-2">
            {pages > 1 ? (
              <Text className="rounded-full bg-pink-400/20 px-3 py-2 text-sm font-bold text-pink-200" onClick={() => setPage((page + 1) % pages)}>
                {`换一批 ${page + 1}/${pages}`}
              </Text>
            ) : null}
            <Text className="rounded-full bg-pink-400 px-3 py-2 text-sm font-bold text-purple-950" onClick={onToggle}>
              {unchanged ? '改歌名' : '去拼歌名'}
            </Text>
          </View>
        )}
      </View>
      <View className={`grid gap-1.5 ${answer ? 'grid-cols-4' : 'grid-cols-6'}`}>
        {keys.map((ch, offset) => {
          const known = !answer && board.knownChars.includes(ch)
          const tone = display.includes(offset)
            ? 'bg-amber-200 text-purple-950 border-b-2 border-solid border-amber-400'
            : !known
            ? 'bg-violet-100/90 text-purple-950 border-b-2 border-solid border-purple-300'
            : board.wrongChars.includes(ch)
              ? 'bg-rose-400/15 text-rose-400 line-through'
              : 'bg-cyan-300/15 text-cyan-300'
          return (
            <View
              key={ch}
              className={`flex h-10 items-center justify-center rounded-lg ${tone}`}
              onClick={() => {
                if (locked || known) return
                if (answer) onEdit(offset)
                else onPick(start + offset)
              }}
            >
              <Text className="text-lg font-bold">{ch.toUpperCase()}</Text>
            </View>
          )
        })}
      </View>
    </View>
  )
}
