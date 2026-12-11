import { View, Text } from '@tarojs/components'

export type RankState = 'pending' | 'ready' | 'failed' | 'stale'

interface ResultPanelProps {
  score: number
  total: number
  title: string
  rankState: RankState
  rankText: string
  marks: boolean[]
  onViewReport: () => void
  onRetryRank: () => void
  onRestart: () => void
}

export function ResultPanel(props: ResultPanelProps) {
  const { score, total, title, rankState, rankText, marks, onViewReport, onRetryRank, onRestart } = props
  const canViewReport = rankState === 'ready'

  return (
    <>
      <View className="widget-body widget-adaptive">
        <View className="bang bang-enter">
          <View className="bang-head">
            <Text className="bang-head-text">金 榜 题 名</Text>
          </View>
          <View className="bang-main">
            <Text className="bang-title title-enter">{title}</Text>
            <Text className="bang-score">{`${score}/${total}`}</Text>
            <View className="bang-cells">
              {marks.map((hit, i) => (
                <View key={`cell-${i}`} className={hit ? 'bang-cell bang-cell-hit' : 'bang-cell'}>
                  {hit ? <Text className="bang-cell-text">中</Text> : null}
                </View>
              ))}
            </View>
          </View>
        </View>
        {rankState === 'failed' ? (
          <View className="rank-retry" onClick={onRetryRank}>
            <Text className="rank-retry-text">排名统计暂不可用，点击重试</Text>
          </View>
        ) : rankState === 'stale' ? (
          <Text className="rank-text">这套题已交过卷，点「再考一次」换新题</Text>
        ) : (
          <Text className="rank-text">{rankState === 'ready' ? rankText : '阅卷中…'}</Text>
        )}
      </View>
      <View className="widget-footer result-footer">
        <View
          className={canViewReport ? 'result-action result-action-primary' : 'result-action result-action-primary result-action-disabled'}
          onClick={canViewReport ? onViewReport : undefined}
        >
          <Text className={canViewReport ? 'result-action-text-primary' : 'result-action-text-primary result-action-text-disabled'}>
            查看成绩单
          </Text>
        </View>
        <View className="result-action result-action-secondary" onClick={onRestart}>
          <Text className="result-action-text-secondary">再考一次</Text>
        </View>
      </View>
    </>
  )
}
