import { View, Text } from '@tarojs/components'
import type { CoverView } from '@/services/card-data'

interface CoverPanelProps {
  cover: CoverView
  onStart: () => void
}

export function CoverPanel({ cover, onStart }: CoverPanelProps) {
  return (
    <>
      <View className="widget-body widget-adaptive">
        <View className="seal seal-cover">
          <Text className="seal-cover-text">考</Text>
        </View>
        <Text className="cover-subtitle">{cover.subtitle}</Text>
        <Text className="cover-rule">{cover.rule}</Text>
      </View>
      <View className="widget-footer">
        <View className="widget-primary-cta quiz-cta" onClick={onStart}>
          <Text className="widget-primary-cta-text quiz-cta-text">{cover.startLabel}</Text>
        </View>
      </View>
    </>
  )
}
