import { useCallback, useRef, useState } from 'react'
import { ScrollView, View, Text } from '@tarojs/components'
import { useLoad, useRouter } from '@tarojs/taro'
import { CustomNavSpace } from '@/components/custom-nav-space'
import { LyricBoard } from '@/components/lyric-board'
import { GuessDock, type DockFeedback } from '@/components/guess-dock'
import { FilterPanel } from '@/components/filter-panel'
import { checkGuess } from '@/lib/guess-input'
import { judgeLocally } from '@/lib/local-judge'
import { clearSessionId, loadFilter, loadSessionId, saveFilter, saveSessionId } from '@/lib/session-store'
import {
  countMatches,
  filterLabel,
  isEmptyFilter,
  selectOption,
  type FilterDimension,
  type SongFacet,
  type SongFilter,
} from '@/lib/song-filter'
import {
  GameOverError,
  InputRejectedError,
  SessionMissingError,
  fetchBoard,
  fetchCatalog,
  sendGiveUp,
  sendGuess,
  sendHint,
  startRandom,
  type LandingView,
} from '@/services/lyric'

function feedbackOf(view: LandingView, hint = false): DockFeedback | null {
  if (view.notice) return { kind: 'info', text: view.notice.text }
  const last = view.board.lastGuess
  return last ? { kind: 'result', hits: last.hits, misses: last.misses, hint } : null
}

/** 后台提交失败时给玩家看的话；对局已结束（409）不算失败，刷新后直接看结果。 */
function syncFailureText(error: unknown): string | null {
  if (error instanceof GameOverError) return null
  if (error instanceof InputRejectedError) return error.message
  return '有一次没提交成功，已按服务器记录恢复'
}

export default function IndexPage() {
  const router = useRouter()
  const busyRef = useRef(false)
  // 猜字先在本地判定，再按顺序排队提交服务端：
  // viewRef 是最新的本地题面，sessionIdRef 是最新的对局 ID（首猜建局后由提交结果更新），
  // queueRef 串起所有提交，pendingRef 是排队中的提交数，versionRef 每次本地判定加一（用来丢弃过时的同步结果）。
  const viewRef = useRef<LandingView | null>(null)
  const sessionIdRef = useRef<string | null>(null)
  const queueRef = useRef<Promise<void>>(Promise.resolve())
  const pendingRef = useRef(0)
  const versionRef = useRef(0)
  const syncErrorRef = useRef<unknown>(null)
  const [view, setView] = useState<LandingView | null>(null)
  const [loadError, setLoadError] = useState(false)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [feedback, setFeedbackState] = useState<DockFeedback | null>(null)
  const [feedbackSeq, setFeedbackSeq] = useState(0)
  const [settling, setSettling] = useState(false)
  const [confirmGiveUp, setConfirmGiveUp] = useState(false)
  const [showRules, setShowRules] = useState(false)
  // 题库筛选：filter 是已生效的条件（存本地，「再来一首」按它抽歌），draft 是面板里正在改的条件。
  const [filter, setFilter] = useState<SongFilter>(() => loadFilter())
  const [draft, setDraft] = useState<SongFilter>({})
  const [showFilter, setShowFilter] = useState(false)
  const [catalog, setCatalog] = useState<SongFacet[] | null>(null)
  const [catalogFailed, setCatalogFailed] = useState(false)
  // 关掉筛选面板后歌词区回到顶部；下一次猜字、提示或揭晓时取消（进行中不自动滚动）。
  const [jumpTop, setJumpTop] = useState(false)

  /** 换一条提示并重播弹出动画。 */
  const setFeedback = useCallback((next: DockFeedback | null) => {
    setFeedbackState(next)
    setFeedbackSeq((seq) => seq + 1)
  }, [])

  const showView = useCallback((next: LandingView) => {
    viewRef.current = next
    sessionIdRef.current = next.board.sessionId
    setView(next)
  }, [])

  /** keepFeedback：本地已经给过同样的判定结果，服务端题面回来时不再重播提示。 */
  const apply = useCallback(
    (next: LandingView, options: { keepFeedback?: boolean; hint?: boolean } = {}) => {
      if (next.notice?.kind === 'missing') clearSessionId()
      if (next.board.sessionId) saveSessionId(next.board.sessionId)
      showView(next)
      if (next.notice || !options.keepFeedback) setFeedback(feedbackOf(next, options.hint))
      setLoadError(false)
    },
    [showView, setFeedback],
  )

  const load = useCallback(
    async (sessionId: string | null) => {
      try {
        apply(await fetchBoard(sessionId))
      } catch (error) {
        console.error('[landing] load failed', error)
        setLoadError(true)
      }
    },
    [apply],
  )

  useLoad(() => {
    const fromCard = typeof router.params.sessionId === 'string' ? decodeURIComponent(router.params.sessionId) : ''
    void load(fromCard || loadSessionId())
  })

  /** 排队的提交全部落地后，用服务端题面校准本地题面。 */
  const syncAfterGuesses = useCallback(async () => {
    const failure = syncErrorRef.current
    syncErrorRef.current = null
    if (failure instanceof SessionMissingError) {
      clearSessionId()
      sessionIdRef.current = null
    } else if (failure) {
      console.error('[landing] guess sync failed', failure)
    }
    const version = versionRef.current
    let next: LandingView
    try {
      next = await fetchBoard(sessionIdRef.current)
    } catch (error) {
      console.error('[landing] sync load failed', error)
      if (version !== versionRef.current || pendingRef.current > 0) return
      setSettling(false)
      setFeedback({ kind: 'error', text: '结果暂时没同步上，继续猜就好' })
      return
    }
    // 等待期间又猜了新字：这次结果已过时，交给下一次同步。
    if (version !== versionRef.current || pendingRef.current > 0) return
    setSettling(false)
    apply(next, { keepFeedback: !failure })
    if (failure instanceof SessionMissingError) {
      setFeedback({ kind: 'info', text: '上一局没找到，先玩今天的歌' })
      return
    }
    const message = failure ? syncFailureText(failure) : null
    if (message) setFeedback({ kind: 'error', text: message })
  }, [apply, setFeedback])

  /** 把一次猜字排进提交队列；按顺序提交，首猜建局得到的 sessionId 供后面的提交使用。 */
  const enqueueGuess = useCallback(
    (value: string) => {
      pendingRef.current += 1
      queueRef.current = queueRef.current.then(async () => {
        try {
          const sessionId = await sendGuess(sessionIdRef.current, value)
          sessionIdRef.current = sessionId
          saveSessionId(sessionId)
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

  /** 提示、揭晓、再来一首：等排队的猜字提交完，再走服务端，成功后刷新题面。 */
  const run = useCallback(
    async (action: () => Promise<string>, options: { hint?: boolean } = {}) => {
      if (busyRef.current) return
      busyRef.current = true
      setBusy(true)
      try {
        await queueRef.current
        const sessionId = await action()
        saveSessionId(sessionId)
        apply(await fetchBoard(sessionId), { hint: options.hint })
      } catch (error) {
        if (error instanceof InputRejectedError) {
          setFeedback({ kind: 'info', text: error.message })
        } else if (error instanceof SessionMissingError) {
          clearSessionId()
          sessionIdRef.current = null
          try {
            apply(await fetchBoard(null))
            setFeedback({ kind: 'info', text: '上一局没找到，先玩今天的歌' })
          } catch (reloadError) {
            console.error('[landing] reload failed', reloadError)
            setLoadError(true)
          }
        } else if (error instanceof GameOverError) {
          await load(sessionIdRef.current)
        } else {
          console.error('[landing] action failed', error)
          setFeedback({ kind: 'error', text: '没提交成功，再试一次' })
        }
      } finally {
        busyRef.current = false
        setBusy(false)
      }
    },
    [apply, load, setFeedback],
  )

  const board = view?.board
  const playing = board?.status === 'playing'

  /** 猜字：本地当场判定并更新题面，提交排进后台队列。 */
  const handleGuess = useCallback(() => {
    const current = viewRef.current
    if (!current || current.board.status !== 'playing' || settling || busyRef.current) return
    const value = text.trim()
    const checked = checkGuess(value, current.board.knownChars)
    if ('error' in checked) return setFeedback({ kind: 'info', text: checked.error })
    const outcome = judgeLocally(current.board, checked.chars)
    setText('')
    setJumpTop(false)
    if (!outcome) return setFeedback({ kind: 'info', text: `「${checked.ch}」猜过了，换一个字` })
    versionRef.current += 1
    const next = { ...current, board: outcome.board, notice: null }
    viewRef.current = next
    setView(next)
    if (outcome.solved) {
      setSettling(true)
      setFeedback({ kind: 'success', text: '猜中歌名了！正在结算…' })
    } else {
      setFeedback({ kind: 'result', hits: outcome.hits, misses: outcome.misses })
    }
    enqueueGuess(checked.ch)
  }, [text, settling, setFeedback, enqueueGuess])

  const handleHint = useCallback(() => {
    if (!board?.canHint || settling) return
    setJumpTop(false)
    void run(() => sendHint(sessionIdRef.current), { hint: true })
  }, [board?.canHint, settling, run])

  const handleGiveUp = useCallback(() => {
    if (!playing || settling) return
    // 还没有对局（一次没猜、也没有排队中的提交）：没有可揭晓的局。
    if (!sessionIdRef.current && pendingRef.current === 0) {
      return setFeedback({ kind: 'info', text: '先猜一个字再揭晓吧' })
    }
    if (!confirmGiveUp) {
      setConfirmGiveUp(true)
      return setFeedback({ kind: 'info', text: '再点一次「确认揭晓」就公布答案' })
    }
    setConfirmGiveUp(false)
    setJumpTop(false)
    void run(() => {
      const sessionId = sessionIdRef.current
      return sessionId ? sendGiveUp(sessionId) : Promise.reject(new SessionMissingError())
    })
  }, [playing, settling, confirmGiveUp, run, setFeedback])

  /** 按筛选条件换一首；条件下已经没有歌（题库改过）时清掉筛选。 */
  const startWith = useCallback(
    (next: SongFilter) => {
      void run(async () => {
        try {
          return await startRandom(next, sessionIdRef.current)
        } catch (error) {
          if (error instanceof InputRejectedError && !isEmptyFilter(next)) {
            saveFilter({})
            setFilter({})
            throw new InputRejectedError('这个筛选下没有歌了，已清除筛选，再点一次换歌')
          }
          throw error
        }
      })
    },
    [run],
  )

  const handleRandom = useCallback(() => startWith(filter), [startWith, filter])

  const loadCatalog = useCallback(async () => {
    setCatalogFailed(false)
    try {
      setCatalog(await fetchCatalog())
    } catch (error) {
      console.error('[landing] catalog load failed', error)
      setCatalogFailed(true)
    }
  }, [])

  const toggleFilter = useCallback(() => {
    if (showFilter) {
      setShowFilter(false)
      setJumpTop(true)
      return
    }
    setDraft(filter)
    setShowFilter(true)
    setShowRules(false)
    setConfirmGiveUp(false)
    if (!catalog) void loadCatalog()
  }, [showFilter, filter, catalog, loadCatalog])

  const handleSelect = useCallback(
    (dimension: FilterDimension, value: string | undefined) => {
      if (catalog) setDraft((current) => selectOption(catalog, current, dimension, value))
    },
    [catalog],
  )

  const handleApplyFilter = useCallback(() => {
    if (busyRef.current || settling || !catalog || countMatches(catalog, draft) === 0) return
    saveFilter(draft)
    setFilter(draft)
    setShowFilter(false)
    setJumpTop(true)
    startWith(draft)
  }, [catalog, draft, settling, startWith])

  if (loadError) {
    return (
      <View className="flex min-h-screen flex-col ktv-page px-4">
        <CustomNavSpace />
        <View className="mt-24 flex flex-col items-center gap-3" onClick={() => void load(loadSessionId())}>
          <Text className="text-white">歌词没加载出来</Text>
          <Text className="text-fuchsia-400">点此重试</Text>
        </View>
      </View>
    )
  }

  if (!board || !view) {
    return (
      <View className="flex min-h-screen flex-col ktv-page px-4">
        <CustomNavSpace />
        <Text className="mt-24 block text-center text-white/70">正在调音…</Text>
      </View>
    )
  }

  // 歌名、歌手固定在顶部，只有歌词在中间滚动：键盘弹起时中间区域变矮，歌名始终可见。
  const headLines = board.lines.filter((line) => line.role !== 'lyric')
  const lyricLines = board.lines.filter((line) => line.role === 'lyric')
  const activeLabel = filterLabel(filter)
  const draftCount = catalog ? countMatches(catalog, draft) : 0
  const scrollTarget = showFilter ? 'filter-top' : !playing || jumpTop ? 'board-top' : undefined

  return (
    <View className="flex h-screen flex-col ktv-page">
      <View className="shrink-0 px-4 border-b border-solid border-white/10">
        <CustomNavSpace />
        <View className="flex flex-col gap-2 py-3">
          <View className="flex flex-row items-baseline gap-2">
            <Text className="shrink-0 text-white font-semibold">{board.mode === 'daily' ? `今日一首 ${board.dateLabel}` : '随机一首'}</Text>
            <Text className="min-w-0 flex-1 truncate text-xs text-white/60">{`猜了 ${board.guessCount} 次${view.solvedCountText ? ` · ${view.solvedCountText}` : ''}`}</Text>
          </View>
          <View className="flex flex-row items-center justify-between gap-2">
            {/* 筛选入口：同时显示当前题库范围 */}
            <View className="flex min-w-0 flex-1 flex-row">
              <Text
                className={`max-w-full truncate rounded-full px-3 py-1 text-xs ${showFilter ? 'bg-fuchsia-500 text-white' : 'bg-fuchsia-500/25 text-fuchsia-200'}`}
                onClick={toggleFilter}
              >
                {showFilter ? '收起筛选' : `筛选题库：${activeLabel || '全部'}`}
              </Text>
            </View>
            {showFilter ? null : (
              <View className="flex shrink-0 flex-row gap-2">
                {playing ? (
                  <Text className={`text-sm px-3 py-1 rounded-full whitespace-nowrap bg-white/10 ${board.canHint && !busy ? 'text-white' : 'text-white/40'}`} onClick={handleHint}>
                    {`提示 ${board.hintsLeft}`}
                  </Text>
                ) : null}
                {playing ? (
                  <Text className={`text-sm px-3 py-1 rounded-full whitespace-nowrap ${confirmGiveUp ? 'bg-rose-500/40' : 'bg-white/10'} text-white`} onClick={handleGiveUp}>
                    {confirmGiveUp ? '确认揭晓' : '揭晓'}
                  </Text>
                ) : null}
                <Text className="text-sm px-3 py-1 rounded-full whitespace-nowrap bg-white/10 text-white" onClick={() => setShowRules(!showRules)}>
                  玩法
                </Text>
              </View>
            )}
          </View>
        </View>

        <LyricBoard lines={headLines} />
      </View>

      {/* 一局结束时滚回顶部，让结果面板露出来；打开筛选时滚到筛选面板顶部 */}
      <ScrollView className="min-h-0 flex-1" scrollY scrollIntoView={scrollTarget}>
        {showFilter ? (
          <View id="filter-top" className="px-4 pt-4 pb-6">
            <FilterPanel
              facets={catalog}
              loadFailed={catalogFailed}
              draft={draft}
              onSelect={handleSelect}
              onRetry={() => void loadCatalog()}
            />
          </View>
        ) : (
        <View id="board-top" className="px-4 pt-3 pb-6">
          {showRules ? (
            <View className="mb-3 rounded-lg bg-white/5 p-3">
              <Text className="text-sm text-white/80 leading-relaxed">
                歌名、歌手和歌词都遮住了。每次猜一个字，猜中的字会在整首歌里全部亮起，猜错的字记在下方。歌名那一行全部亮起就算猜出。每局有 3 次免费提示，用一次算猜一次。点「筛选题库」可以只玩某位歌手、某个类型的歌。
              </Text>
            </View>
          ) : null}

          {!playing && board.result ? (
            <View className="mb-4 rounded-lg bg-white/5 p-4">
              <Text className="block text-lg font-bold text-amber-200">{board.status === 'solved' ? '猜出来了！' : '答案揭晓'}</Text>
              <Text className="block text-white mt-1">{`《${board.result.title}》 ${board.result.artist}`}</Text>
              <Text className="block text-sm text-white/80 mt-1">
                {board.status === 'solved' ? `用了 ${board.result.guessCount} 次` : `猜了 ${board.result.guessCount} 次后揭晓`}
              </Text>
              {board.result.rankText ? <Text className="block text-sm text-cyan-300 mt-1">{board.result.rankText}</Text> : null}
              <Text className="block mt-3 text-center rounded-lg bg-fuchsia-500 py-2 text-white" onClick={handleRandom}>
                {busy ? '换歌中…' : activeLabel ? `再来一首 · ${activeLabel}` : '再来一首'}
              </Text>
              {feedback && (feedback.kind === 'info' || feedback.kind === 'error') ? (
                <Text className={`block mt-2 text-center text-xs ${feedback.kind === 'error' ? 'text-rose-400' : 'text-white/70'}`}>
                  {feedback.text}
                </Text>
              ) : null}
            </View>
          ) : null}

          <LyricBoard lines={lyricLines} />

          {board.wrongChars.length > 0 ? (
            <View className="mt-4 flex flex-row flex-wrap gap-1">
              {board.wrongChars.map((ch) => (
                <Text key={ch} className="px-2 py-0.5 rounded bg-rose-500/20 text-rose-400 text-sm">
                  {ch}
                </Text>
              ))}
            </View>
          ) : null}
        </View>
        )}
      </ScrollView>

      {showFilter ? (
        <View className="shrink-0 px-4 pt-3 pb-6 ktv-dock border-t border-solid border-white/10">
          {playing && board.guessCount > 0 ? (
            <Text className="mb-2 block text-center text-xs text-white/55">换歌后，当前这首没猜完的进度不再保留</Text>
          ) : null}
          <View className="flex flex-row items-center gap-2">
            <Text
              className="rounded-lg bg-white/10 px-4 py-2 text-white"
              onClick={() => catalog && setDraft({})}
            >
              清除
            </Text>
            <Text
              className={`flex-1 rounded-lg py-2 text-center text-white ${draftCount > 0 && !busy ? 'bg-fuchsia-500' : 'bg-fuchsia-500/40'}`}
              onClick={handleApplyFilter}
            >
              {busy ? '换歌中…' : catalog ? `按筛选来一首 · 共 ${draftCount} 首` : '按筛选来一首'}
            </Text>
          </View>
        </View>
      ) : playing ? (
        <GuessDock
          value={text}
          busy={busy}
          locked={settling}
          feedback={feedback}
          feedbackSeq={feedbackSeq}
          onInput={setText}
          onSubmit={handleGuess}
        />
      ) : null}
    </View>
  )
}

