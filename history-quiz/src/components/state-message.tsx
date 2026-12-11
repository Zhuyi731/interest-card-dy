import { View, Text } from '@tarojs/components'

interface StateMessageProps {
  text: string
  actionText?: string
  onAction?: () => void
}

export function StateMessage({ text, actionText, onAction }: StateMessageProps) {
  return (
    <View className="flex flex-1 flex-col items-center justify-center py-24">
      <Text className="block text-base text-[#f1e4c3]/70">{text}</Text>
      {actionText && onAction ? (
        <View className="mt-4 rounded-full bg-[#e0b55a] px-6 py-2" onClick={onAction}>
          <Text className="block text-sm font-semibold text-[#2b2118]">{actionText}</Text>
        </View>
      ) : null}
    </View>
  )
}
