import { useCallback, useEffect, useRef, useState } from 'react'
import { View, Text } from '@tarojs/components'
import { useLoad, useCardTaro, useReady, useDidShow } from '@tarojs/taro'
import { navigateToMiniProgram } from '@open-dy/vibecoding-sdk-opencard/interest-card/runtime/opencard'
import {
  extractOpenCardLoadData,
  fetchCardData,
  resolveCardData,
  type BoardView,
  type CardData,
  type OpenCardLoadData,
} from '@/services/card-data'
import {
  GameOverError,
  InputRejectedError,
  SessionMissingError,
  sendGiveUp,
  sendGuess,
  sendHint,
  startRandom,
} from '@/services/lyric'
import { clearSessionId, loadSessionId, saveSessionId } from '@/services/session-store'
import { checkGuess } from '@/lib/guess-input'
import { judgeLocally } from '@/lib/local-judge'
import { FALLBACK_PER_ROW, FALLBACK_ROWS, measureLayout, toDisplayRows } from '@/lib/board-layout'
import { BoardHeader } from '@/components/board-header'
import { CellRow } from '@/components/cell-row'
import { GuessBar, type Feedback } from '@/components/guess-bar'
import { ResultPanel } from '@/components/result-panel'
import './index.css'

// APP_ID 由构建阶段注入，空值不预加载。
const miniAppPreloadAppList = [APP_ID].filter((id) => id.length > 0)
const GIVE_UP_CONFIRM_MS = 3000
/** 歌词窗口量不到尺寸时的重试间隔。 */
const MEASURE_DELAYS_MS = [100, 300, 600, 1200]

type Phase = 'loading' | 'error' | 'ready'

interface RectLike {
  width?: number
  height?: number
}

function feedbackOf(board: BoardView, hint = false): Feedback | null {
  return board.lastGuess ? { kind: 'result', hits: board.lastGuess.hits, misses: board.lastGuess.misses, hint } : null
}

/** 后台提交失败时给玩家看的话；对局已结束（409）不算失败，刷新后直接看结果。 */
function syncFailureText(error: unknown): string | null {
  if (error instanceof GameOverError) return null
  if (error instanceof InputRejectedError) return error.message
  return '有一次没提交成功，已按服务器记录恢复'
}

export default function IndexPage() {
  const taroRef = useRef<openCardTaro>()
  const mountedRef = useRef(true)
  const busyRef = useRef(false)
  const bootstrappedRef = useRef(false)
  const loadDataRef = useRef<OpenCardLoadData>()
  const retryRef = useRef<(() => void) | null>(null)
  const giveUpTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  // 猜字先在本地判定，再按顺序排队提交服务端：
  // boardRef 是最新的本地题面，sessionIdRef 是最新的对局 ID（首猜建局后由提交结果更新），
  // queueRef 串起所有提交，pendingRef 是排队中的提交数，versionRef 每次本地判定加一（用来丢弃过时的同步结果）。
  const boardRef = useRef<BoardView | null>(null)
  const sessionIdRef = useRef<string | null>(null)
  const queueRef = useRef<Promise<void>>(Promise.resolve())
  const pendingRef = useRef(0)
  const versionRef = useRef(0)
  const syncErrorRef = useRef<unknown>(null)
  const miniAppReadyRef = useRef(false)
  const miniAppShownRef = useRef(false)
  const miniAppPreloadAttemptedRef = useRef(false)

  const [phase, setPhase] = useState<Phase>('loading')
  const [board, setBoard] = useState<BoardView | null>(null)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [feedback, setFeedback] = useState<Feedback | null>(null)
  const [settling, setSettling] = useState(false)
  const [confirmGiveUp, setConfirmGiveUp] = useState(false)
  const [layout, setLayout] = useState({ perRow: FALLBACK_PER_ROW, rows: FALLBACK_ROWS })

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      if (giveUpTimerRef.current) clearTimeout(giveUpTimerRef.current)
    }
  }, [])

  const applyBoard = useCallback((next: BoardView) => {
    boardRef.current = next
    sessionIdRef.current = next.sessionId
    setBoard(next)
  }, [])

  /** keepFeedback：本地已经给过同样的判定结果，服务端题面回来时不再重播提示。 */
  const applyCardData = useCallback(
    (data: CardData | null, options: { keepFeedback?: boolean; hint?: boolean } = {}): boolean => {
      if (!mountedRef.current) return false
      if (!data) {
        setPhase('error')
        return false
      }
      const notice = data.views.notice
      if (notice?.kind === 'missing' && taroRef.current) clearSessionId(taroRef.current)
      applyBoard(data.views.board)
      if (notice) setFeedback({ kind: 'info', text: notice.text })
      else if (!options.keepFeedback) setFeedback(feedbackOf(data.views.board, options.hint))
      setPhase('ready')
      return true
    },
    [applyBoard, setFeedback],
  )

  const bootstrapCardData = useCallback(async () => {
    const taro = taroRef.current
    if (!taro) return
    const stored = loadSessionId(taro)
    applyCardData(stored ? await fetchCardData(taro, stored) : await resolveCardData(taro, loadDataRef.current))
  }, [applyCardData])

  const tryBootstrapCardData = useCallback(() => {
    if (bootstrappedRef.current || !taroRef.current) return
    bootstrappedRef.current = true
    void bootstrapCardData()
  }, [bootstrapCardData])

  useLoad((...args: unknown[]) => {
    const query = args[0] as Record<string, unknown> | undefined
    const data = args[1] as OpenCardLoadData | undefined
    loadDataRef.current = extractOpenCardLoadData(query, data)
    tryBootstrapCardData()
  })

  const tryPreloadMiniApps = useCallback(() => {
    if (miniAppPreloadAttemptedRef.current || !miniAppReadyRef.current || !miniAppShownRef.current) return
    const taro = taroRef.current
    if (!taro) return
    miniAppPreloadAttemptedRef.current = true
    if (miniAppPreloadAppList.length === 0) return
    if (typeof taro?.preloadMiniApp !== 'function') return
    try {
      void Promise.resolve(taro.preloadMiniApp({ appList: miniAppPreloadAppList })).catch(() => undefined)
    } catch {
      // best-effort
    }
  }, [])

  useCardTaro((taro) => {
    taroRef.current = taro
    tryBootstrapCardData()
    tryPreloadMiniApps()
  })

  useReady(() => {
    miniAppReadyRef.current = true
    tryPreloadMiniApps()
  })

  useDidShow(() => {
    miniAppShownRef.current = true
    tryPreloadMiniApps()
  })

  /**
   * 歌词窗口实测：用第一行歌词的实际高度换算缩放，算出每行格数与可放下的行数。
   * 刚进入就绪态时排版可能还没完成（量到的高度为 0），按 MEASURE_DELAYS_MS 隔一会儿再量，量到为止。
   */
  useEffect(() => {
    if (phase !== 'ready' || board?.status !== 'playing') return
    const taro = taroRef.current
    if (!taro || typeof taro.createSelectorQuery !== 'function') return
    let cancelled = false
    let timer: ReturnType<typeof setTimeout> | null = null
    const measure = (attempt: number) => {
      const retry = () => {
        if (cancelled || attempt >= MEASURE_DELAYS_MS.length) return
        timer = setTimeout(() => measure(attempt + 1), MEASURE_DELAYS_MS[attempt])
      }
      try {
        taro
          .createSelectorQuery()
          .select('#lyric-window')
          .boundingClientRect()
          .select('#lyric-row-0')
          .boundingClientRect()
          .exec((res: unknown) => {
            if (cancelled || !mountedRef.current) return
            const rects = Array.isArray(res) ? res : []
            const windowRect = (rects[0] ?? null) as RectLike | null
            const rowRect = (rects[1] ?? null) as RectLike | null
            const next =
              windowRect && rowRect
                ? measureLayout(
                    { width: windowRect.width ?? 0, height: windowRect.height ?? 0 },
                    { height: rowRect.height ?? 0 },
                  )
                : null
            if (!next) {
              retry()
              return
            }
            setLayout((prev) => (prev.perRow === next.perRow && prev.rows === next.rows ? prev : next))
          })
      } catch (error) {
        console.error('[layout] measure failed', error)
        retry()
      }
    }
    measure(0)
    return () => {
      cancelled = true
      if (timer) clearTimeout(timer)
    }
  }, [phase, board?.status])

  /** 拉服务端最新题面；失败时留一个可点的重试入口。 */
  const refresh = useCallback(
    async (sessionId: string | null, options: { keepFeedback?: boolean; hint?: boolean } = {}) => {
      const taro = taroRef.current
      if (!taro) return
      const data = await fetchCardData(taro, sessionId ?? undefined)
      if (!mountedRef.current) return
      if (data) {
        retryRef.current = null
        applyCardData(data, options)
        return
      }
      retryRef.current = () => {
        void refresh(sessionIdRef.current)
      }
      setFeedback({ kind: 'error', text: '结果没同步上，点这里重试' })
    },
    [applyCardData, setFeedback],
  )

  /** 排队的提交全部落地后，用服务端题面校准本地题面。 */
  const syncAfterGuesses = useCallback(async () => {
    const taro = taroRef.current
    if (!taro) return
    const failure = syncErrorRef.current
    syncErrorRef.current = null
    if (failure instanceof SessionMissingError) {
      clearSessionId(taro)
      sessionIdRef.current = null
    } else if (failure) {
      console.error('[lyric] guess sync failed', failure)
    }
    const version = versionRef.current
    const data = await fetchCardData(taro, sessionIdRef.current ?? undefined)
    if (!mountedRef.current) return
    // 等待期间又猜了新字：这次结果已过时，交给下一次同步。
    if (version !== versionRef.current || pendingRef.current > 0) return
    setSettling(false)
    if (!data) {
      retryRef.current = () => {
        void refresh(sessionIdRef.current)
      }
      setFeedback({ kind: 'error', text: '结果没同步上，点这里重试' })
      return
    }
    retryRef.current = null
    applyCardData(data, { keepFeedback: !failure })
    if (failure instanceof SessionMissingError) {
      setFeedback({ kind: 'info', text: '上一局没找到，先玩今天的歌' })
      return
    }
    const text = failure ? syncFailureText(failure) : null
    if (text) setFeedback({ kind: 'error', text })
  }, [applyCardData, refresh, setFeedback])

  /** 把一次猜字排进提交队列；按顺序提交，首猜建局得到的 sessionId 供后面的提交使用。 */
  const enqueueGuess = useCallback(
    (text: string) => {
      const taro = taroRef.current
      if (!taro) return
      pendingRef.current += 1
      queueRef.current = queueRef.current.then(async () => {
        try {
          const sessionId = await sendGuess(taro, sessionIdRef.current, text)
          sessionIdRef.current = sessionId
          saveSessionId(taro, sessionId)
        } catch (error) {
          if (!syncErrorRef.current) syncErrorRef.current = error
        } finally {
          pendingRef.current -= 1
        }
        if (pendingRef.current === 0) await syncAfterGuesses()
      })
    },
    [syncAfterGuesses],
  )

  /** 提示、揭晓、再来一首：等排队的猜字提交完，再走服务端，成功后刷新卡片数据。 */
  const runAction = useCallback(
    async (action: (taro: openCardTaro) => Promise<string>, options: { hint?: boolean } = {}) => {
      const taro = taroRef.current
      if (!taro || busyRef.current) return
      busyRef.current = true
      setBusy(true)
      try {
        await queueRef.current
        const sessionId = await action(taro)
        saveSessionId(taro, sessionId)
        await refresh(sessionId, { hint: options.hint })
      } catch (error) {
        if (!mountedRef.current) return
        if (error instanceof InputRejectedError) {
          setFeedback({ kind: 'info', text: error.message })
        } else if (error instanceof GameOverError) {
          await refresh(sessionIdRef.current)
        } else if (error instanceof SessionMissingError) {
          clearSessionId(taro)
          sessionIdRef.current = null
          const data = await fetchCardData(taro)
          if (!mountedRef.current) return
          if (data) {
            retryRef.current = null
            applyCardData(data)
            setFeedback({ kind: 'info', text: '上一局没找到，先玩今天的歌' })
          } else {
            setFeedback({ kind: 'error', text: '没提交成功，再试一次' })
          }
        } else {
          console.error('[lyric] action failed', error)
          setFeedback({ kind: 'error', text: '没提交成功，再试一次' })
        }
      } finally {
        busyRef.current = false
        if (mountedRef.current) setBusy(false)
      }
    },
    [applyCardData, refresh, setFeedback],
  )

  const handleReload = useCallback(async () => {
    const taro = taroRef.current
    if (!taro || busyRef.current) return
    busyRef.current = true
    try {
      setPhase('loading')
      const stored = loadSessionId(taro)
      applyCardData(await fetchCardData(taro, stored ?? undefined))
    } finally {
      busyRef.current = false
    }
  }, [applyCardData])

  /** 猜字：本地当场判定并更新题面，提交排进后台队列。 */
  const handleGuess = useCallback(() => {
    const current = boardRef.current
    if (!current || current.status !== 'playing' || settling || busyRef.current) return
    const value = text.trim()
    const checked = checkGuess(value, current.knownChars)
    if ('error' in checked) {
      setFeedback({ kind: 'info', text: checked.error })
      return
    }
    const outcome = judgeLocally(current, checked.chars)
    setText('')
    if (!outcome) {
      setFeedback({ kind: 'info', text: `「${checked.ch}」猜过了，换一个字` })
      return
    }
    versionRef.current += 1
    boardRef.current = outcome.board
    setBoard(outcome.board)
    if (outcome.solved) {
      setSettling(true)
      setFeedback({ kind: 'success', text: '猜中歌名了！正在结算…' })
    } else {
      setFeedback({ kind: 'result', hits: outcome.hits, misses: outcome.misses })
    }
    enqueueGuess(checked.ch)
  }, [text, settling, enqueueGuess])

  const handleHint = useCallback(() => {
    if (!board || !board.canHint || settling) return
    void runAction((taro) => sendHint(taro, sessionIdRef.current), { hint: true })
  }, [board, settling, runAction])

  const handleGiveUp = useCallback(() => {
    if (!board || board.status !== 'playing' || settling) return
    if (!confirmGiveUp) {
      setConfirmGiveUp(true)
      setFeedback({ kind: 'info', text: '再点一次「确认揭晓」就公布答案' })
      if (giveUpTimerRef.current) clearTimeout(giveUpTimerRef.current)
      giveUpTimerRef.current = setTimeout(() => {
        if (mountedRef.current) setConfirmGiveUp(false)
      }, GIVE_UP_CONFIRM_MS)
      return
    }
    setConfirmGiveUp(false)
    // 还没有对局（一次没猜、也没有排队中的提交）：没有可揭晓的局。
    if (!sessionIdRef.current && pendingRef.current === 0) {
      setFeedback({ kind: 'info', text: '先猜一个字再揭晓吧' })
      return
    }
    void runAction((taro) => {
      const sessionId = sessionIdRef.current
      return sessionId ? sendGiveUp(taro, sessionId) : Promise.reject(new SessionMissingError())
    })
  }, [board, confirmGiveUp, settling, runAction, setFeedback])

  const handleRandom = useCallback(() => {
    void runAction((taro) => startRandom(taro, sessionIdRef.current))
  }, [runAction])

  const handleOpenFull = useCallback(() => {
    const taro = taroRef.current
    if (!taro) return
    // 用最新的对局 ID（首猜建局的提交可能刚返回，题面还没刷新）。
    const sessionId = sessionIdRef.current
    void navigateToMiniProgram(taro, {
      path: sessionId ? `pages/index/index?sessionId=${encodeURIComponent(sessionId)}` : 'pages/index/index',
    })
  }, [])

  const handleFeedbackTap = useCallback(() => {
    retryRef.current?.()
  }, [])

  const titleLine = board?.lines.find((line) => line.role === 'title')
  const artistLine = board?.lines.find((line) => line.role === 'artist')
  const lyricRows = board
    ? toDisplayRows(
        board.lines.filter((line) => line.role === 'lyric'),
        layout.perRow,
      ).slice(0, layout.rows)
    : []

  return (
    <View className="widget-root" __lynx_timing_flag="__lynx_timing_actual_fmp">
      {phase === 'loading' ? (
        <View className="widget-body widget-adaptive">
          <Text className="widget-state-message">正在调音…</Text>
        </View>
      ) : null}
      {phase === 'error' ? (
        <View className="widget-body widget-adaptive">
          <Text className="widget-state-message">歌词没加载出来</Text>
          <View className="state-retry" onClick={handleReload}>
            <Text className="state-retry-text">点此重试</Text>
          </View>
        </View>
      ) : null}
      {phase === 'ready' && board ? (
        <View className="widget-body board">
          <BoardHeader
            board={board}
            busy={busy}
            confirmGiveUp={confirmGiveUp}
            onHint={handleHint}
            onGiveUp={handleGiveUp}
            onOpenFull={handleOpenFull}
          />
          {titleLine ? <CellRow cells={titleLine.cells} size="title" /> : null}
          {artistLine ? <CellRow cells={artistLine.cells} size="artist" /> : null}
          {board.status === 'playing' ? (
            <View id="lyric-window" className="lyric-window">
              {lyricRows.map((row, index) => (
                <CellRow key={row.key} id={index === 0 ? 'lyric-row-0' : undefined} cells={row.cells} size="lyric" />
              ))}
            </View>
          ) : null}
          {board.status === 'playing' ? (
            <Text className="lyric-progress">{`全曲已揭开 ${board.revealedCount}/${board.totalCount} 字`}</Text>
          ) : null}
          {board.status === 'playing' ? (
            <GuessBar
              value={text}
              busy={busy}
              locked={settling}
              feedback={feedback}
              wrongChars={board.wrongChars}
              onInput={setText}
              onSubmit={handleGuess}
              onFeedbackTap={handleFeedbackTap}
            />
          ) : (
            <ResultPanel board={board} busy={busy} onOpenFull={handleOpenFull} onRandom={handleRandom} />
          )}
        </View>
      ) : null}
    </View>
  )
}
