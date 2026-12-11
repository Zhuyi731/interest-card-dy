import { View, Text } from '@tarojs/components'
import type { Cell } from '../../card-data/types'

export type CellSize = 'title' | 'artist' | 'lyric'

export function CellRow({ cells, size, id }: { cells: Cell[]; size: CellSize; id?: string }) {
  return (
    <View id={id} className={`cell-row cell-row--${size}`}>
      {cells.map((cell, index) => {
        if (cell.t === 'h') {
          return <View key={index} className={`cell cell--${size} cell--hidden`} />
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
    </View>
  )
}
