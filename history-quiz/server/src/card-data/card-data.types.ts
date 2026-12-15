/**
 * 历史常识小考 CardData（与 opencard/card-data/types.ts、server/src/card-data/card-data.types.ts 两处保持一致）。
 * 卡面全部可见业务数据都来自这里；交卷等 mutation 不返回界面字段。
 */

export interface CardQuestion {
  id: string;
  categoryLabel: string;
  stem: string;
  options: string[];
  answerIndex: number;
  explanation: string;
  funFact: string;
}

export interface TitleTier {
  min: number;
  max: number;
  title: string;
}

/** 兼容仍在线的旧版兴趣卡。新版拿到试卷后直接答题。 */
export interface CoverView {
  subtitle: string;
  rule: string;
  startLabel: string;
}

/** 本局试卷：每次请求都新抽一局。 */
export interface PaperView {
  paperId: string;
  bankSize?: number;
  questions: CardQuestion[];
  titleTiers: TitleTier[];
}

/** 带 sessionId 请求时返回的成绩；不带或查不到时为 null。 */
export interface ResultView {
  sessionId: string;
  score: number;
  title: string;
  rankText: string;
}

export interface CardDataViews {
  cover: CoverView;
  paper: PaperView;
  result: ResultView | null;
}

export interface CardData {
  contractVersion: string;
  displayMode: string;
  views: CardDataViews;
  meta?: {
    source?: string;
  };
}

/** 平台 dy_card/data 外层响应壳（固定） */
export interface DyCardApiResponse {
  success: boolean;
  data: string;
  message?: string;
}
