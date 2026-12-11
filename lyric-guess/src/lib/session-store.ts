import Taro from '@tarojs/taro'
import { normalizeFilter, type SongFilter } from '@/lib/song-filter'

const KEY = 'lyric-guess:landing-session'
const FILTER_KEY = 'lyric-guess:landing-filter'

export function loadSessionId(): string | null {
  try {
    const value: unknown = Taro.getStorageSync(KEY)
    return typeof value === 'string' && value.length > 0 ? value : null
  } catch {
    return null
  }
}

export function saveSessionId(sessionId: string): void {
  try {
    Taro.setStorageSync(KEY, sessionId)
  } catch (error) {
    console.error('[session-store] save failed', error)
  }
}

export function clearSessionId(): void {
  try {
    Taro.removeStorageSync(KEY)
  } catch (error) {
    console.error('[session-store] clear failed', error)
  }
}

/** 全屏页的题库筛选条件（只影响「再来一首」）。 */
export function loadFilter(): SongFilter {
  try {
    return normalizeFilter(Taro.getStorageSync(FILTER_KEY))
  } catch {
    return {}
  }
}

export function saveFilter(filter: SongFilter): void {
  try {
    Taro.setStorageSync(FILTER_KEY, filter)
  } catch (error) {
    console.error('[session-store] save filter failed', error)
  }
}
