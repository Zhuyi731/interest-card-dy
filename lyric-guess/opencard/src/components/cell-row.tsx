import { View, Text } from '@tarojs/components'
import type { Cell } from '../../card-data/types'

export type CellSize = 'title' | 'artist' | 'lyric'

function SoundBars() {
  return (
    <View className="sound-bars">
      {[6, 13, 22, 13, 6].map((height, i) => (
        <View key={i} className="sound-bar" style={{ height: `${height}px` }} />
      ))}
    </View>
  )
}

interface CellRowProps {
  cells: Cell[]
  size: CellSize
  id?: string
  slot?: number | null
  onSlot?: (slot: number) => void
}

export function CellRow({ cells, size, id, slot, onSlot }: CellRowProps) {
  const title = size === 'title'
  const compact = title && cells.length > 6
  return (
    <View id={id} className={`cell-row cell-row--${size}${compact ? ' cell-row--compact' : ''}`}>
      {title && !compact ? <SoundBars /> : null}
      {size === 'lyric' ? null : (
        <Text className={`row-label row-label--${size}`}>{size === 'title' ? '歌名' : '歌手'}</Text>
      )}
      {cells.map((cell, index) => {
        if (cell.t === 'h') {
          return <View key={index} className={`cell cell--${size} cell--hidden`} />
        }
        if (onSlot && cell.t === 'c') {
          const position = cells.slice(0, index).filter(item => item.t !== 'p').length
          return (
            <View key={index} className={`cell cell--title draft-cell${slot === position ? ' draft-cell--active' : ''}`} onClick={() => onSlot(position)}>
              <Text className="cell-text cell-text--title">{cell.ch}</Text>
            </View>
          )
        }
        const state = cell.t === 'p' ? 'cell--punct' : cell.fresh ? 'cell--shown cell--fresh' : 'cell--shown'
        return (
          <View key={index} className={`cell cell--${size} ${state}`}>
            <Text
              className={`cell-text cell-text--${size}${cell.t === 'c' && cell.fresh ? ' cell-text--fresh' : ''}${cell.t === 'p' ? ' cell-text--punct' : ''}`}
            >
              {cell.ch}
            </Text>
          </View>
        )
      })}
      {title && !compact ? <SoundBars /> : null}
    </View>
  )
}
