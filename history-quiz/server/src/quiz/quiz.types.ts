import type { PublicQuestion, TitleTier } from './quiz-engine';

export interface PaperPayload {
  paperId: string;
  questions: PublicQuestion[];
  titleTiers: TitleTier[];
}

export interface SubmitBody {
  paperId?: unknown;
  questionIds?: unknown;
  answers?: unknown;
  source?: unknown;
}

export interface SubmitIdentity {
  openid?: string;
  anonymousOpenid?: string;
}

export interface SubmitResponse {
  success: true;
  sessionId: string;
}

export interface CardResult {
  sessionId: string;
  score: number;
  title: string;
  rankText: string;
}

export interface ReportItem {
  question: PublicQuestion;
  chosenIndex: number;
  correct: boolean;
}

export interface SessionReport {
  sessionId: string;
  score: number;
  total: number;
  title: string;
  rankText: string;
  items: ReportItem[];
}
