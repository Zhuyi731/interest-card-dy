import { View, Text } from '@tarojs/components'
import type { BoardLine, Cell } from '@/services/lyric'

const SIZE: Record<BoardLine['role'], string> = {
  title: 'w-8 h-8 text-lg',
  artist: 'w-6 h-6 text-sm',
  lyric: 'w-6 h-6 text-base',
}

function BoardCell({ cell, role }: { cell: Cell; role: BoardLine['role'] }) {
  if (cell.t === 'h') {
    return <View className={`${SIZE[role]} rounded bg-white/10 border border-solid border-white/15`} />
  }
  const color = cell.t === 'p' ? 'text-white/50' : cell.fresh ? 'text-cyan-300 animate-cell-lit' : 'text-amber-200'
  return (
    <View className={`${SIZE[role]} flex items-center justify-center`}>
      <Text className={`${color} font-semibold`}>{cell.ch}</Text>
    </View>
  )
}

export function LyricBoard({ lines }: { lines: BoardLine[] }) {
  return (
    <View className="flex flex-col gap-1">
      {lines.map((line, lineIndex) => (
        <View
          key={lineIndex}
          className={`flex flex-row flex-wrap gap-0.5 ${line.role === 'artist' ? 'mb-3' : ''} ${line.role === 'title' ? 'mb-1' : ''}`}
        >
          {line.cells.map((cell, cellIndex) => (
            <BoardCell key={cellIndex} cell={cell} role={line.role} />
          ))}
        </View>
      ))}
    </View>
  )
}
