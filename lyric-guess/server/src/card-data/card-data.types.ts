/**
 * 与 opencard/card-data/types.ts 保持同步（server 独立部署时随 CardDataModule 一起发布）。
 */
import type { CardView } from '../lyrics/lyric.types';

export interface CardData {
  contractVersion: 'lyric-guess/1';
  views: CardView;
  meta: { source: string };
}

export interface DyCardApiResponse {
  success: boolean;
  data: string;
}
