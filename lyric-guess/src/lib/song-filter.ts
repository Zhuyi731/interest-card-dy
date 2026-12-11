/**
 * 全屏页的题库筛选（纯函数，被 Node 测试直接引用，不写运行时 import）。
 * 规则与服务端 server/src/lyrics/lyric-engine.ts 的 matchesFilter 相同，测试交叉校验。
 */

export type SongType = 'hot' | 'pop' | 'classic'
export type FilterGender = 'male' | 'female'

export interface SongFilter {
  artist?: string
  type?: SongType
  gender?: FilterGender
}

/** 一首歌在筛选维度上的取值，来自 GET /api/lyric/catalog。 */
export interface SongFacet {
  artist: string
  gender: FilterGender
  types: SongType[]
}

export type FilterDimension = keyof SongFilter

export const TYPE_OPTIONS: readonly { key: SongType; label: string }[] = [
  { key: 'hot', label: '抖音热歌' },
  { key: 'pop', label: '流行' },
  { key: 'classic', label: '经典老歌' },
]

export const GENDER_OPTIONS: readonly { key: FilterGender; label: string }[] = [
  { key: 'male', label: '男歌手' },
  { key: 'female', label: '女歌手' },
]

const DIMENSIONS: readonly FilterDimension[] = ['type', 'gender', 'artist']

export function matchesFilter(facet: SongFacet, filter: SongFilter): boolean {
  if (filter.artist !== undefined && facet.artist !== filter.artist) return false
  if (filter.type !== undefined && !facet.types.includes(filter.type)) return false
  if (filter.gender !== undefined && facet.gender !== filter.gender) return false
  return true
}

export function countMatches(facets: readonly SongFacet[], filter: SongFilter): number {
  return facets.filter((facet) => matchesFilter(facet, filter)).length
}

export function isEmptyFilter(filter: SongFilter): boolean {
  return filter.artist === undefined && filter.type === undefined && filter.gender === undefined
}

function withValue(filter: SongFilter, dimension: FilterDimension, value: string | undefined): SongFilter {
  const next: SongFilter = { ...filter }
  if (value === undefined) delete next[dimension]
  else (next as Record<FilterDimension, string>)[dimension] = value
  return next
}

/**
 * 选中某个选项（value 为 undefined 表示「全部」）。
 * 新选项和其他已选条件凑不出歌时，保留新选项，丢掉与它冲突的其他条件。
 */
export function selectOption(
  facets: readonly SongFacet[],
  filter: SongFilter,
  dimension: FilterDimension,
  value: string | undefined,
): SongFilter {
  const next = withValue(filter, dimension, value)
  if (value === undefined || countMatches(facets, next) > 0) return next
  let kept = withValue({}, dimension, value)
  for (const other of DIMENSIONS) {
    if (other === dimension || next[other] === undefined) continue
    const candidate = withValue(kept, other, next[other])
    if (countMatches(facets, candidate) > 0) kept = candidate
  }
  return kept
}

/** 某个选项在其他已选条件下能筛出几首歌。 */
export function optionCount(
  facets: readonly SongFacet[],
  filter: SongFilter,
  dimension: FilterDimension,
  value: string | undefined,
): number {
  return countMatches(facets, withValue(filter, dimension, value))
}

/** 歌手选项：按题库里的歌数从多到少，同数按名字排。 */
export function artistNames(facets: readonly SongFacet[]): string[] {
  const totals = new Map<string, number>()
  for (const facet of facets) totals.set(facet.artist, (totals.get(facet.artist) ?? 0) + 1)
  return [...totals.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'zh-Hans-CN'))
    .map(([name]) => name)
}

/** 「周杰伦 · 流行 · 男歌手」；没有条件时为空串。 */
export function filterLabel(filter: SongFilter): string {
  const parts: string[] = []
  if (filter.artist !== undefined) parts.push(filter.artist)
  const type = TYPE_OPTIONS.find((option) => option.key === filter.type)
  if (type) parts.push(type.label)
  const gender = GENDER_OPTIONS.find((option) => option.key === filter.gender)
  if (gender) parts.push(gender.label)
  return parts.join(' · ')
}

/** 本地存储里读出的筛选条件：不认识的字段和取值一律丢掉。 */
export function normalizeFilter(raw: unknown): SongFilter {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return {}
  const input = raw as { artist?: unknown; type?: unknown; gender?: unknown }
  const filter: SongFilter = {}
  if (typeof input.artist === 'string' && input.artist.length > 0 && Array.from(input.artist).length <= 20) {
    filter.artist = input.artist
  }
  if (TYPE_OPTIONS.some((option) => option.key === input.type)) filter.type = input.type as SongType
  if (GENDER_OPTIONS.some((option) => option.key === input.gender)) filter.gender = input.gender as FilterGender
  return filter
}
