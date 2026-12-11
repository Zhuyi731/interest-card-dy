import type { ReactNode } from 'react'
import { View, Text } from '@tarojs/components'
import {
  GENDER_OPTIONS,
  TYPE_OPTIONS,
  artistNames,
  optionCount,
  type FilterDimension,
  type SongFacet,
  type SongFilter,
} from '@/lib/song-filter'

interface ChipProps {
  label: string
  count: number
  selected: boolean
  onClick: () => void
}

/** 选中：洋红实底；没选：白 10% 底；在其他条件下筛不出歌：字变暗（点了会清掉冲突的条件）。 */
function Chip({ label, count, selected, onClick }: ChipProps) {
  const tone = selected ? 'bg-fuchsia-500 text-white' : count > 0 ? 'bg-white/10 text-white' : 'bg-white/5 text-white/35'
  return (
    <View className={`flex flex-row items-center gap-1 rounded-full px-3 py-1.5 ${tone}`} onClick={onClick}>
      <Text className="text-sm">{label}</Text>
      <Text className={`text-xs ${selected ? 'text-white/80' : 'text-white/45'}`}>{count}</Text>
    </View>
  )
}

interface SectionProps {
  title: string
  children: ReactNode
}

function Section({ title, children }: SectionProps) {
  return (
    <View className="flex flex-col gap-2">
      <Text className="text-xs font-semibold tracking-wide text-amber-200/90">{title}</Text>
      <View className="flex flex-row flex-wrap gap-2">{children}</View>
    </View>
  )
}

interface FilterPanelProps {
  /** null：还在加载。 */
  facets: SongFacet[] | null
  loadFailed: boolean
  draft: SongFilter
  onSelect: (dimension: FilterDimension, value: string | undefined) => void
  onRetry: () => void
}

/** 全屏页的题库筛选面板（替换歌词区显示）。 */
export function FilterPanel({ facets, loadFailed, draft, onSelect, onRetry }: FilterPanelProps) {
  if (!facets) {
    return loadFailed ? (
      <View className="mt-10 flex flex-col items-center gap-2" onClick={onRetry}>
        <Text className="text-white">筛选项没加载出来</Text>
        <Text className="text-fuchsia-400">点此重试</Text>
      </View>
    ) : (
      <Text className="mt-10 block text-center text-white/60">正在翻歌本…</Text>
    )
  }

  const chip = (dimension: FilterDimension, value: string | undefined, label: string) => (
    <Chip
      key={`${dimension}-${value ?? 'all'}`}
      label={label}
      count={optionCount(facets, draft, dimension, value)}
      selected={draft[dimension] === value}
      onClick={() => onSelect(dimension, value)}
    />
  )

  return (
    <View className="flex flex-col gap-5">
      <View className="flex flex-col gap-1">
        <Text className="text-lg font-bold text-white">筛选题库</Text>
        <Text className="text-xs leading-relaxed text-white/55">
          选好后「再来一首」只从这些歌里抽。今日一首大家都一样，不受筛选影响。
        </Text>
      </View>
      <Section title="类型">
        {chip('type', undefined, '全部')}
        {TYPE_OPTIONS.map((option) => chip('type', option.key, option.label))}
      </Section>
      <Section title="歌手性别">
        {chip('gender', undefined, '全部')}
        {GENDER_OPTIONS.map((option) => chip('gender', option.key, option.label))}
      </Section>
      <Section title="歌手">
        {chip('artist', undefined, '全部')}
        {artistNames(facets).map((name) => chip('artist', name, name))}
      </Section>
    </View>
  )
}
