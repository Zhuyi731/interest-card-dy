import { View, Text } from '@tarojs/components'
import type { BoardView } from '../../card-data/types'

interface ResultPanelProps {
  board: BoardView
  busy: boolean
  onOpenFull: () => void
  onRandom: () => void
}

export function ResultPanel({ board, busy, onOpenFull, onRandom }: ResultPanelProps) {
  const result = board.result
  if (!result) return null
  const solved = board.status === 'solved'
  return (
    <View className="result-panel">
      <Text className="result-kicker">{solved ? '猜出来了！' : '答案揭晓'}</Text>
      <Text className="result-stat">{solved ? `用了 ${result.guessCount} 次` : `猜了 ${result.guessCount} 次后揭晓`}</Text>
      {solved && result.rankText ? <Text className="result-rank">{result.rankText}</Text> : null}
      <View className="result-actions">
        <View className="result-button result-button--ghost" onClick={onOpenFull}>
          <Text className="result-button-text">看整首</Text>
        </View>
        <View className={`result-button${busy ? ' result-button--busy' : ''}`} onClick={onRandom}>
          <Text className="result-button-text">{busy ? '换歌中…' : '再来一首'}</Text>
        </View>
      </View>
    </View>
  )
}
