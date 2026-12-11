import { HttpException, Injectable } from '@nestjs/common';
import { QuizService } from '../quiz/quiz.service';
import type { CardData, CoverView } from './card-data.types';

const COVER_VIEW: CoverView = {
  subtitle: '十题定功名',
  rule: '共 10 题 · 答对盖章 · 交卷揭榜',
  startLabel: '开考',
};

@Injectable()
export class CardDataService {
  constructor(private readonly quiz: QuizService) {}

  /**
   * 组装 CardData。不带 sessionId 时不访问数据库（只从内存题库抽题）；
   * 带 sessionId 时按唯一键读一行成绩，限时 1.5 秒。
   */
  async buildCardData(_openId?: string, _delegateToken?: string, sessionId?: string): Promise<CardData> {
    const paper = this.quiz.newPaper();
    const result = sessionId ? await this.quiz.getCardResult(sessionId) : null;
    return {
      contractVersion: 'history-quiz/1',
      displayMode: result ? 'result' : 'cover',
      views: { cover: COVER_VIEW, paper, result },
      meta: { source: 'history-quiz' },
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
