import { useState } from 'react'
import { View, Text } from '@tarojs/components'
import { Input } from '@open-dy/vibecoding-sdk-taro/ui/input'
import { Button } from '@open-dy/vibecoding-sdk-taro/ui/button'

export type DockFeedback =
  | { kind: 'result'; hits: { ch: string; count: number }[]; misses: string[]; hint?: boolean }
  | { kind: 'info' | 'error' | 'success'; text: string }

interface GuessDockProps {
  value: string
  busy: boolean
  /** 本地已判定猜出歌名、正在等服务端结算：禁止继续输入。 */
  locked: boolean
  feedback: DockFeedback | null
  /** 每次出新结果加一，用作 key 让提示条重新播放弹出动画。 */
  feedbackSeq: number
  onInput: (value: string) => void
  onSubmit: () => void
}

const TEXT_COLOR: Record<'info' | 'error' | 'success', string> = {
  info: 'text-white',
  error: 'text-rose-400',
  success: 'text-cyan-300 font-semibold',
}

function FeedbackLine({ feedback }: { feedback: DockFeedback | null }) {
  if (!feedback) return <Text className="text-sm text-white/50">每次猜一个字</Text>
  if (feedback.kind !== 'result') {
    return <Text className={`text-sm ${TEXT_COLOR[feedback.kind]}`}>{feedback.text}</Text>
  }
  const { hits, misses, hint } = feedback
  return (
    <View className="flex flex-row flex-wrap items-center justify-center gap-1">
      {hits.length > 0 ? (
        <Text className="text-sm font-semibold text-cyan-300 mr-1">{hint ? '提示揭开' : '猜中'}</Text>
      ) : null}
      {hits.map((hit) => (
        <Text key={`hit-${hit.ch}`} className="text-sm font-semibold text-cyan-300 bg-cyan-300/20 rounded px-2 py-0.5">
          {`${hit.ch} ×${hit.count}`}
        </Text>
      ))}
      {misses.length > 0 ? <Text className="text-sm font-semibold text-rose-400 ml-2 mr-1">歌里没有</Text> : null}
      {misses.map((ch) => (
        <Text key={`miss-${ch}`} className="text-sm font-semibold text-rose-400 bg-rose-400/20 rounded px-2 py-0.5">
          {ch}
        </Text>
      ))}
    </View>
  )
}

/** 键盘收起时输入栏离屏幕底边的距离；键盘弹起时输入栏紧贴键盘上沿再留 KEYBOARD_GAP。 */
const REST_BOTTOM = 24
const KEYBOARD_GAP = 8

function keyboardHeightOf(detail: unknown): number {
  const height = (detail as { height?: unknown } | undefined)?.height
  return typeof height === 'number' && Number.isFinite(height) && height > 0 ? height : 0
}

export function GuessDock({ value, busy, locked, feedback, feedbackSeq, onInput, onSubmit }: GuessDockProps) {
  // 不让宿主上推整页（会把顶部歌名推出屏幕），改为自己把输入栏抬到键盘上方，中间歌词区随之变矮。
  const [keyboardHeight, setKeyboardHeight] = useState(0)
  const paddingBottom = keyboardHeight > 0 ? keyboardHeight + KEYBOARD_GAP : REST_BOTTOM

  return (
    <View
      className="shrink-0 px-4 pt-3 ktv-dock border-t border-solid border-white/10"
      style={{ paddingBottom: `${paddingBottom}px` }}
    >
      <View key={`feedback-${feedbackSeq}`} className="flex items-center justify-center mb-2 min-h-6 animate-feedback-pop">
        <FeedbackLine feedback={feedback} />
      </View>
      <View className="flex flex-row items-center gap-2">
        <Input
          className="flex-1 bg-white/10 border-white/20 text-white"
          value={value}
          maxlength={1}
          disabled={locked}
          placeholder="输入一个字"
          confirmType="send"
          confirmHold
          adjustPosition={false}
          onFocus={(event) => {
            const height = keyboardHeightOf(event.detail)
            if (height > 0) setKeyboardHeight(height)
          }}
          onKeyboardHeightChange={(event) => setKeyboardHeight(keyboardHeightOf(event.detail))}
          onBlur={() => setKeyboardHeight(0)}
          onInput={(event) => onInput(event.detail.value)}
          onConfirm={onSubmit}
        />
        <Button className={`w-20 bg-fuchsia-500 text-white ${busy || locked ? 'opacity-60' : ''}`} size="lg" onClick={onSubmit}>
          {busy ? '稍等' : '猜'}
        </Button>
      </View>
    </View>
  )
}
