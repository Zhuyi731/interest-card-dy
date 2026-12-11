const KEY = 'lyric-guess:session'

interface StorageApi {
  getStorageSync: (key: string) => unknown
  setStorageSync: (key: string, value: unknown) => void
  removeStorageSync: (key: string) => void
}

function storageOf(taro: openCardTaro): StorageApi {
  return taro as unknown as StorageApi
}

export function loadSessionId(taro: openCardTaro): string | null {
  try {
    const value: unknown = storageOf(taro).getStorageSync(KEY)
    return typeof value === 'string' && value.length > 0 ? value : null
  } catch (error) {
    console.error('[session-store] load failed', error)
    return null
  }
}

export function saveSessionId(taro: openCardTaro, sessionId: string): void {
  try {
    storageOf(taro).setStorageSync(KEY, sessionId)
  } catch (error) {
    console.error('[session-store] save failed', error)
  }
}

export function clearSessionId(taro: openCardTaro): void {
  try {
    storageOf(taro).removeStorageSync(KEY)
  } catch (error) {
    console.error('[session-store] clear failed', error)
  }
}
