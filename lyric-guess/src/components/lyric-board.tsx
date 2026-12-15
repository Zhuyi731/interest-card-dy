import { View, Text } from '@tarojs/components'
import type { BoardLine, Cell } from '@/services/lyric'

const SIZE: Record<BoardLine['role'], string> = {
  title: 'w-8 h-8 text-lg',
  artist: 'w-6 h-6 text-sm',
  lyric: 'w-6 h-6 text-base',
}

function SoundBars() {
  return (
    <View className="mx-2 flex flex-row items-center gap-0.5">
      {['h-1.5', 'h-3', 'h-5', 'h-3', 'h-1.5'].map((height, i) => (
        <View key={i} className={`w-1 rounded-full ktv-level ${height}`} />
      ))}
    </View>
  )
}

function BoardCell({ cell, role }: { cell: Cell; role: BoardLine['role'] }) {
  if (cell.t === 'h') {
    const tone = role === 'title' ? 'bg-amber-200/15 border-amber-200/60' : 'bg-white/10 border-white/15'
    return <View className={`${SIZE[role]} rounded border border-solid ${tone}`} />
  }
  const color = cell.t === 'p' ? 'text-white/50' : cell.fresh ? 'text-cyan-300 animate-cell-lit' : 'text-amber-200'
  return (
    <View className={`${SIZE[role]} flex items-center justify-center`}>
      <Text className={`${color} font-semibold`}>{cell.ch}</Text>
    </View>
  )
}

interface LyricBoardProps {
  lines: BoardLine[]
  slot?: number | null
  onSlot?: (slot: number) => void
}

export function LyricBoard({ lines, slot, onSlot }: LyricBoardProps) {
  return (
    <View className="flex flex-col gap-1">
      {lines.map((line, lineIndex) => (
        <View
          key={lineIndex}
          className={`flex flex-row flex-wrap items-center justify-center gap-0.5 ${line.role === 'artist' ? 'mb-3' : ''} ${line.role === 'title' ? 'mb-1' : ''}`}
        >
          {line.role === 'title' && line.cells.length < 6 ? <SoundBars /> : null}
          {line.role === 'lyric' ? null : (
            <Text className={`w-9 text-xs font-semibold ${line.role === 'title' ? 'text-amber-200' : 'text-white/75'}`}>
              {line.role === 'title' ? '歌名' : '歌手'}
            </Text>
          )}
          {line.cells.map((cell, cellIndex) => {
            if (onSlot && line.role === 'title' && cell.t === 'c') {
              const position = line.cells.slice(0, cellIndex).filter(item => item.t !== 'p').length
              const tone = slot === position ? 'bg-cyan-300/25 border-cyan-300' : 'bg-amber-200/15 border-amber-200/60'
              return (
                <View key={cellIndex} className={`flex items-center justify-center rounded border border-solid ${SIZE.title} ${tone}`} onClick={() => onSlot(position)}>
                  <Text className="text-amber-200 font-semibold">{cell.ch}</Text>
                </View>
              )
            }
            return <BoardCell key={cellIndex} cell={cell} role={line.role} />
          })}
          {line.role === 'title' && line.cells.length < 6 ? <SoundBars /> : null}
        </View>
      ))}
    </View>
  )
}
