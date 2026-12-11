import { HttpException, Injectable } from '@nestjs/common';
import { LyricService } from '../lyrics/lyric.service';
import type { CardData } from './card-data.types';

@Injectable()
export class CardDataService {
  constructor(private readonly lyric: LyricService) {}

  /** 不带 sessionId 时不访问数据库；带 sessionId 时按唯一键读一行，限时 1.5 秒。 */
  async buildCardData(_openId?: string, _delegateToken?: string, sessionId?: string): Promise<CardData> {
    return {
      contractVersion: 'lyric-guess/1',
      views: await this.lyric.getCardView(sessionId),
      meta: { source: 'lyric-guess' },
    };
  }

  async buildDyCardResponse(
    openId?: string,
    delegateToken?: string,
    sessionId?: string,
  ): Promise<{ success: boolean; data: string }> {
    try {
      const payload = await this.buildCardData(openId, delegateToken, sessionId);
      return {
        success: true,
        data: JSON.stringify(payload),
      };
    } catch (error: unknown) {
      if (error instanceof HttpException && error.getStatus() === 503) throw error;
      const message = error instanceof Error ? error.message : '获取卡片数据失败';
      console.error('[CardData] build failed:', error);
      return {
        success: false,
        data: JSON.stringify({ error: message }),
      };
    }
  }
}
