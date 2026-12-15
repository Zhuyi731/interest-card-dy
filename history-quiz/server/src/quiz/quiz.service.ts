import { randomUUID } from 'node:crypto';
import { Injectable, OnModuleInit } from '@nestjs/common';
import { QUESTION_BANK } from './question-bank';
import {
  PAPER_SIZE,
  QuizInputError,
  TITLE_TIERS,
  computeRank,
  drawCardPaper,
  drawPaper,
  indexBank,
  rankText,
  scorePaper,
  titleForScore,
  toPublicQuestion,
  validateBank,
  type PublicQuestion,
} from './quiz-engine';
import { QuizSessionRepository } from './quiz-session.repository';
import type {
  CardResult,
  PaperPayload,
  ReportItem,
  SessionReport,
  SubmitBody,
  SubmitIdentity,
  SubmitResponse,
} from './quiz.types';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** 卡片读接口在 Feed 关键路径上，查成绩限时。 */
const CARD_RESULT_TIMEOUT_MS = 1500;

function withTimeout<T>(task: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`查询超时（${ms}ms）`)), ms);
    task.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error: unknown) => {
        clearTimeout(timer);
        reject(error instanceof Error ? error : new Error(String(error)));
      },
    );
  });
}

function tail(value?: string): string {
  return value ? value.slice(-6) : '-';
}

@Injectable()
export class QuizService implements OnModuleInit {
  private readonly bankById = indexBank(QUESTION_BANK);

  constructor(private readonly repository: QuizSessionRepository) {}

  onModuleInit(): void {
    const errors = validateBank(QUESTION_BANK);
    if (errors.length > 0) {
      throw new Error(`题库校验失败：${errors.join('；')}`);
    }
    drawPaper(QUESTION_BANK);
  }

  newPaper(source: 'card' | 'landing' = 'landing'): PaperPayload {
    const questions = source === 'card' ? drawCardPaper(QUESTION_BANK) : drawPaper(QUESTION_BANK);
    return {
      paperId: randomUUID(),
      questions: questions.map(toPublicQuestion),
      titleTiers: TITLE_TIERS.map((tier) => ({ ...tier })),
    };
  }

  async submit(body: SubmitBody, identity: SubmitIdentity): Promise<SubmitResponse> {
    const paperId = body.paperId;
    if (typeof paperId !== 'string' || !UUID_PATTERN.test(paperId)) {
      throw new QuizInputError('试卷 ID 不合法');
    }
    const scored = scorePaper(this.bankById, body.questionIds, body.answers);
    const title = titleForScore(scored.score);
    const source = body.source === 'card' || body.source === 'landing' ? body.source : 'unknown';
    // 待验证项 7.1：对比卡面与落地页注入的用户标识（只打印末 6 位）。
    console.log(
      `[quiz] submit source=${source} openidTail=${tail(identity.openid)} anonymousTail=${tail(identity.anonymousOpenid)}`,
    );
    await this.repository.saveSubmission(
      {
        paperId,
        questionIds: scored.questions.map((question) => question.id),
        answers: scored.answers,
        score: scored.score,
        title,
        userKey: identity.openid || identity.anonymousOpenid || '',
      },
      (countsBefore) => computeRank(countsBefore, scored.score),
    );
    return { success: true, sessionId: paperId };
  }

  /** 卡片读接口使用：查不到、超时或出错都返回 null，由卡面显示重试。 */
  async getCardResult(sessionId: string): Promise<CardResult | null> {
    if (!UUID_PATTERN.test(sessionId)) {
      return null;
    }
    try {
      const record = await withTimeout(this.repository.findByPaperId(sessionId, CARD_RESULT_TIMEOUT_MS), CARD_RESULT_TIMEOUT_MS);
      if (!record) {
        return null;
      }
      return { sessionId: record.paperId, score: record.score, title: record.title, rankText: rankText(record.rank) };
    } catch (error: unknown) {
      console.error('[quiz] card result lookup failed', error);
      return null;
    }
  }

  async getReport(sessionId: string): Promise<SessionReport | null> {
    if (!UUID_PATTERN.test(sessionId)) {
      return null;
    }
    const record = await this.repository.findByPaperId(sessionId);
    if (!record) {
      return null;
    }
    const items: ReportItem[] = [];
    record.questionIds.forEach((id, index) => {
      const question = this.bankById.get(id);
      if (!question) {
        console.error(`[quiz] report skipped missing question ${id}`);
        return;
      }
      const publicQuestion: PublicQuestion = toPublicQuestion(question);
      const chosenIndex = record.answers[index];
      items.push({ question: publicQuestion, chosenIndex, correct: chosenIndex === question.answerIndex });
    });
    return {
      sessionId: record.paperId,
      score: record.score,
      total: PAPER_SIZE,
      title: record.title,
      rankText: rankText(record.rank),
      items,
    };
  }
}
