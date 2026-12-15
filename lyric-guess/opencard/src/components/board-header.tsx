import { View, Text } from '@tarojs/components'
import type { BoardView } from '../../card-data/types'

interface BoardHeaderProps {
  board: BoardView
  busy: boolean
  confirmGiveUp: boolean
  onHint: () => void
  onGiveUp: () => void
  onOpenFull: () => void
}

export function BoardHeader({ board, busy, confirmGiveUp, onHint, onGiveUp, onOpenFull }: BoardHeaderProps) {
  const playing = board.status === 'playing'
  const hintEnabled = playing && board.canHint && !busy
  return (
    <View className="board-header">
      <View className="header-info">
        <Text className="header-mode">{board.mode === 'daily' ? `今日 ${board.dateLabel}` : '随机一首'}</Text>
        <Text className="header-count">{`用了 ${board.guessCount} 步`}</Text>
      </View>
      <View className="header-actions">
        {playing ? (
          <View className={`header-action${hintEnabled ? '' : ' header-action--disabled'}`} onClick={onHint}>
            <Text className="header-action-text">{`提示 ${board.hintsLeft}`}</Text>
          </View>
        ) : null}
        {playing ? (
          <View className={`header-action${confirmGiveUp ? ' header-action--warn' : ''}`} onClick={onGiveUp}>
            <Text className="header-action-text">{confirmGiveUp ? '确认揭晓' : '揭晓'}</Text>
          </View>
        ) : null}
        {playing ? (
          <View className="header-action" onClick={onOpenFull}>
            <Text className="header-action-text">看整首</Text>
          </View>
        ) : null}
      </View>
    </View>
  )
}
