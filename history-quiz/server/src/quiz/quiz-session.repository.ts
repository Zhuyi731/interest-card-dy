import { Injectable } from '@nestjs/common';
import type { ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { getConnection } from '../lib/db';
import { MAX_SCORE, type RankInfo } from './quiz-engine';

export interface NewSession {
  paperId: string;
  questionIds: string[];
  answers: number[];
  score: number;
  title: string;
  userKey: string;
}

export interface SessionRecord {
  paperId: string;
  questionIds: string[];
  answers: number[];
  score: number;
  title: string;
  rank: RankInfo;
  createdAt: Date;
}

interface SessionRow extends RowDataPacket {
  paper_id: string;
  question_ids: unknown;
  answers: unknown;
  score: number;
  title: string;
  rank_type: string;
  rank_value: number;
  create_time: Date;
}

interface StatsRow extends RowDataPacket {
  score: number;
  cnt: number;
}

const SESSION_COLUMNS = 'paper_id, question_ids, answers, score, title, rank_type, rank_value, create_time';

function parseJsonArray<T>(value: unknown): T[] {
  if (Array.isArray(value)) {
    return value as T[];
  }
  if (typeof value === 'string') {
    const parsed: unknown = JSON.parse(value);
    if (Array.isArray(parsed)) {
      return parsed as T[];
    }
  }
  throw new Error('答卷 JSON 字段格式错误');
}

function toRecord(row: SessionRow): SessionRecord {
  const rank: RankInfo =
    row.rank_type === 'percentile'
      ? { type: 'percentile', value: Number(row.rank_value) }
      : { type: 'ordinal', value: Number(row.rank_value) };
  return {
    paperId: row.paper_id,
    questionIds: parseJsonArray<string>(row.question_ids),
    answers: parseJsonArray<number>(row.answers),
    score: Number(row.score),
    title: row.title,
    rank,
    createdAt: row.create_time,
  };
}

function isDuplicateEntry(error: unknown): boolean {
  return typeof error === 'object' && error !== null && (error as { code?: string }).code === 'ER_DUP_ENTRY';
}

/** 同一 paperId 已提交过不同的作答。 */
export class PaperAlreadySubmittedError extends Error {
  constructor(message = '这套题已交过卷') {
    super(message);
    this.name = 'PaperAlreadySubmittedError';
  }
}

function sameArray<T>(a: T[], b: T[]): boolean {
  return a.length === b.length && a.every((value, i) => value === b[i]);
}

function sameSubmission(record: SessionRecord, input: NewSession): boolean {
  return sameArray(record.questionIds, input.questionIds) && sameArray(record.answers, input.answers);
}

@Injectable()
export class QuizSessionRepository {
  /**
   * 交卷事务：读取分布（加锁）→ 计算排名 → 分布计数 +1 → 写入答卷。
   * 同一 paperId 已存在时直接返回，不重复计数。
   */
  async saveSubmission(input: NewSession, rankOf: (countsBefore: number[]) => RankInfo): Promise<void> {
    const pool = await getConnection();
    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();
      const [existing] = await conn.execute<SessionRow[]>(
        `SELECT ${SESSION_COLUMNS} FROM quiz_session WHERE paper_id = ?`,
        [input.paperId],
      );
      if (existing.length > 0) {
        await conn.commit();
        if (!sameSubmission(toRecord(existing[0]), input)) {
          throw new PaperAlreadySubmittedError();
        }
        return;
      }
      const [stats] = await conn.execute<StatsRow[]>('SELECT score, cnt FROM quiz_score_stats FOR UPDATE');
      const counts = Array.from({ length: MAX_SCORE + 1 }, () => 0);
      for (const row of stats) {
        counts[Number(row.score)] = Number(row.cnt);
      }
      const rank = rankOf(counts);
      const [updated] = await conn.execute<ResultSetHeader>(
        'UPDATE quiz_score_stats SET cnt = cnt + 1 WHERE score = ?',
        [input.score],
      );
      if (updated.affectedRows !== 1) {
        throw new Error(`得分分布表缺少 score=${input.score} 的行`);
      }
      await conn.execute(
        'INSERT INTO quiz_session (paper_id, question_ids, answers, score, title, rank_type, rank_value, user_key) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        [
          input.paperId,
          JSON.stringify(input.questionIds),
          JSON.stringify(input.answers),
          input.score,
          input.title,
          rank.type,
          rank.value,
          input.userKey,
        ],
      );
      await conn.commit();
    } catch (error: unknown) {
      await conn.rollback().catch(() => undefined);
      if (isDuplicateEntry(error)) {
        const [rows] = await conn.execute<SessionRow[]>(
          `SELECT ${SESSION_COLUMNS} FROM quiz_session WHERE paper_id = ?`,
          [input.paperId],
        );
        if (rows.length > 0 && !sameSubmission(toRecord(rows[0]), input)) {
          throw new PaperAlreadySubmittedError();
        }
        return;
      }
      throw error;
    } finally {
      conn.release();
    }
  }

  async findByPaperId(paperId: string, timeoutMs?: number): Promise<SessionRecord | null> {
    const pool = await getConnection();
    const sql = `SELECT ${SESSION_COLUMNS} FROM quiz_session WHERE paper_id = ?`;
    const [rows] = timeoutMs
      ? await pool.execute<SessionRow[]>({ sql, timeout: timeoutMs }, [paperId])
      : await pool.execute<SessionRow[]>(sql, [paperId]);
    return rows.length > 0 ? toRecord(rows[0]) : null;
  }
}
