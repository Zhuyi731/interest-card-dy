import { View, Text } from '@tarojs/components'

interface StampGridProps {
  /** 每题一格：true 答对盖章，false 答错，undefined 未作答 */
  marks: (boolean | undefined)[]
}

export function StampGrid({ marks }: StampGridProps) {
  return (
    <View className="flex flex-row justify-center gap-1">
      {marks.map((mark, i) => (
        <View
          key={`stamp-${i}`}
          className={`flex h-5 w-5 items-center justify-center rounded border border-solid ${
            mark === true
              ? 'border-[#b8261e] bg-[#b8261e]'
              : mark === false
                ? 'border-[#b8903f]/50'
                : 'border-[#b8903f]/20'
          }`}
        >
          {mark === true ? <Text className="font-cn-serif text-xs font-bold text-[#f3e6c8]">中</Text> : null}
        </View>
      ))}
    </View>
  )
}
