/**
 * 落地页首页：宿主底部按钮「全屏开新局」进入这里。
 * 样式约束：静态视觉用 Tailwind className，不写固定 px 任意值。
 */
import { View, Text } from '@tarojs/components'
import Taro from '@tarojs/taro'
import { CustomNavSpace } from '@/components/custom-nav-space'

const TITLE_ROWS = [
  { title: '白丁', range: '0–3 题' },
  { title: '秀才', range: '4–5 题' },
  { title: '举人', range: '6–7 题' },
  { title: '进士', range: '8–9 题' },
  { title: '状元', range: '10 题' },
]

export default function Index() {
  const startExam = () => {
    void Taro.navigateTo({ url: '/pages/exam/index' })
  }

  return (
    <View className="flex min-h-screen flex-col page-bg px-6 pb-10">
      <CustomNavSpace />
      <View className="flex flex-1 flex-col items-center justify-center">
        <View className="mb-6 flex h-36 w-36 -rotate-6 items-center justify-center rounded-[0.5rem_0.3rem_0.55rem_0.25rem] border-2 border-solid border-[#8e1f17] bg-[#b8261e] shadow-[0_0.5rem_1.4rem_rgba(184,38,30,0.4)]">
          <Text className="font-cn-serif text-8xl font-black text-[#f3e6c8]">考</Text>
        </View>
        <Text className="mb-2 block font-cn-serif text-2xl font-bold text-[#f1e4c3]">历史常识小考</Text>
        <Text className="mb-1 block text-sm text-[#f1e4c3]/80">180 道历史常识题，每局随机抽 10 道</Text>
        <Text className="mb-8 block text-sm text-[#f1e4c3]/80">答对盖章 · 答错看解析 · 交卷揭榜</Text>
        <View className="w-full rounded-xl bg-[#e0b55a] py-3" onClick={startExam}>
          <Text className="block text-center text-base font-semibold text-[#2b2118]">开考</Text>
        </View>
        <View className="mt-8 w-full rounded-lg border-4 border-double border-[#b8903f] bg-[#1e160c]/60 p-3">
          <Text className="mb-2 block text-center font-cn-serif text-base font-bold text-[#b8903f]">金 榜 称 号</Text>
          {TITLE_ROWS.map((row) => (
            <View
              key={row.title}
              className={`mt-1 flex flex-row items-center justify-between rounded px-3 py-2 ${
                row.title === '状元' ? 'bg-[#8e1f17]' : 'border-b border-solid border-[#b8903f]/30'
              }`}
            >
              <Text className="font-cn-serif text-base font-bold text-[#f3e6c8]">{row.title}</Text>
              <Text className="text-sm text-[#f3e6c8]/80">{row.range}</Text>
            </View>
          ))}
        </View>
      </View>
    </View>
  )
}
