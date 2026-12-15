import type { BoardView, SongFacet } from './lyric-engine';

export interface Notice {
  kind: 'missing' | 'unavailable';
  text: string;
}

export interface CardView {
  board: BoardView;
  notice: Notice | null;
}

export interface LandingView extends CardView {
  solvedCountText: string;
}

/** 全屏页筛选面板用：每首歌的歌手、性别、类型（不含歌名和歌词）。 */
export interface CatalogView {
  songs: SongFacet[];
}

/** 写接口入参。字段来自客户端，全部按 unknown 校验。 */
export interface ActionBody {
  sessionId?: unknown;
  choiceIndex?: unknown;
  choiceSetId?: unknown;
  answerIndices?: unknown;
  answerCount?: unknown;
  source?: unknown;
  /** 再来一首的筛选条件：{ artist?, type?, gender? }。 */
  filter?: unknown;
  /** 再来一首时上一局的 sessionId，用来避开同一首歌。 */
  afterSessionId?: unknown;
}

export interface ActionResponse {
  success: true;
  sessionId: string;
}

export interface Identity {
  openid?: string;
  anonymousOpenid?: string;
}
