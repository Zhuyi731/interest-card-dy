import { Injectable } from '@nestjs/common';
import type { PoolConnection, ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { getConnection } from '../lib/db';
import { puzzleKey, type Action, type Mode, type RankInfo, type StatCount, type Status } from './lyric-engine';

export interface NewSession {
  sessionId: string;
  mode: Mode;
  puzzleDate: string;
  songId: string;
  initialChars: string[];
  userKey: string;
}

export interface SessionRecord {
  sessionId: string;
  mode: Mode;
  puzzleDate: string;
  songId: string;
  initialChars: string[];
  actions: Action[];
  status: Status;
  rank: RankInfo | null;
}

export interface Mutation {
  actions: Action[];
  status: Status;
}

interface SessionRow extends RowDataPacket {
  session_id: string;
  mode: string;
  puzzle_date: string;
  song_id: string;
  initial_chars: unknown;
  actions: unknown;
  status: string;
  rank_type: string;
  rank_value: number;
}

interface StatsRow extends RowDataPacket {
  guess_count: number;
  cnt: number;
}

interface TotalRow extends RowDataPacket {
  total: number | string | null;
}

const COLUMNS = 'session_id, mode, puzzle_date, song_id, initial_chars, actions, status, rank_type, rank_value';
const MAX_ATTEMPTS = 3;
const LOCK_WAIT_TIMEOUT_SECONDS = 5;

export class SessionNotFoundError extends Error {
  constructor(message = '这一局不存在') {
    super(message);
    this.name = 'SessionNotFoundError';
  }
}

/** 对局行内容损坏（JSON 字段 / 模式 / 状态不合法）。 */
export class SessionRowError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SessionRowError';
  }
}

function parseJson(value: unknown): unknown {
  if (typeof value !== 'string') return value;
  try {
    return JSON.parse(value);
  } catch {
    throw new SessionRowError('对局 JSON 字段格式错误');
  }
}

function toStringArray(value: unknown): string[] {
  const parsed = parseJson(value);
  if (!Array.isArray(parsed) || !parsed.every((item) => typeof item === 'string')) {
    throw new SessionRowError('对局 JSON 字段格式错误');
  }
  return parsed;
}

function toActions(value: unknown): Action[] {
  const parsed = parseJson(value);
  if (!Array.isArray(parsed)) throw new SessionRowError('对局 JSON 字段格式错误');
  return parsed.map((item: unknown) => {
    const record = item as { type?: unknown; chars?: unknown; matched?: unknown };
    if (record?.type === 'answer' && typeof record.matched === 'number' && Number.isInteger(record.matched)) {
      return { type: 'answer', chars: [], matched: record.matched };
    }
    if ((record.type !== 'guess' && record.type !== 'hint') || !Array.isArray(record.chars)) {
      throw new SessionRowError('对局 JSON 字段格式错误');
    }
    return { type: record.type, chars: toStringArray(record.chars) };
  });
}

function toMode(value: string): Mode {
  if (value === 'daily' || value === 'random') return value;
  throw new SessionRowError(`未知模式：${value}`);
}

function toStatus(value: string): Status {
  if (value === 'playing' || value === 'solved' || value === 'given_up') return value;
  throw new SessionRowError(`未知状态：${value}`);
}

function toRecord(row: SessionRow): SessionRecord {
  return {
    sessionId: row.session_id,
    mode: toMode(row.mode),
    puzzleDate: row.puzzle_date,
    songId: row.song_id,
    initialChars: toStringArray(row.initial_chars),
    actions: toActions(row.actions),
    status: toStatus(row.status),
    rank:
      row.rank_type === 'ordinal' || row.rank_type === 'percentile'
        ? { type: row.rank_type, value: Number(row.rank_value) }
        : null,
  };
}

const INSERT_SESSION_SQL =
  'INSERT INTO lyric_session (session_id, mode, puzzle_date, song_id, initial_chars, actions, guess_count, status, user_key) VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?)';

function insertSessionParams(input: NewSession): string[] {
  return [input.sessionId, input.mode, input.puzzleDate, input.songId, JSON.stringify(input.initialChars), '[]', 'playing', input.userKey];
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isRetryable(error: unknown): boolean {
  const code = typeof error === 'object' && error !== null ? (error as { code?: string }).code : undefined;
  return code === 'ER_LOCK_DEADLOCK' || code === 'ER_LOCK_WAIT_TIMEOUT';
}

@Injectable()
export class LyricSessionRepository {
  async create(input: NewSession): Promise<void> {
    const pool = await getConnection();
    await pool.execute(INSERT_SESSION_SQL, insertSessionParams(input));
  }

  async findBySessionId(sessionId: string, timeoutMs?: number): Promise<SessionRecord | null> {
    const pool = await getConnection();
    const sql = `SELECT ${COLUMNS} FROM lyric_session WHERE session_id = ?`;
    const [rows] = timeoutMs
      ? await pool.execute<SessionRow[]>({ sql, timeout: timeoutMs }, [sessionId])
      : await pool.execute<SessionRow[]>(sql, [sessionId]);
    return rows.length > 0 ? toRecord(rows[0]) : null;
  }

  /**
   * 锁住对局行后应用 mutator（猜字 / 提示 / 放弃）。本次由进行中变为猜出时，
   * 在同一事务内读取分布、计算排名、分布计数 +1。死锁或锁等待超时最多重试 3 次（带随机退避）。
   * 传入 create 时，先在同一事务内插入新对局（失败则连同其它改动一起回滚）。
   */
  async mutate(
    sessionId: string,
    mutator: (record: SessionRecord) => Mutation,
    rankOf: (countsBefore: StatCount[], guessCount: number) => RankInfo,
    create?: NewSession,
  ): Promise<SessionRecord> {
    for (let attempt = 1; ; attempt += 1) {
      try {
        return await this.mutateOnce(sessionId, mutator, rankOf, create);
      } catch (error: unknown) {
        if (attempt < MAX_ATTEMPTS && isRetryable(error)) {
          await sleep(20 + Math.floor(Math.random() * 61));
          continue;
        }
        throw error;
      }
    }
  }

  async countSolved(key: string, timeoutMs?: number): Promise<number> {
    const pool = await getConnection();
    const sql = 'SELECT COALESCE(SUM(cnt), 0) AS total FROM lyric_solve_stats WHERE puzzle_key = ? AND guess_count > 0';
    const [rows] = timeoutMs
      ? await pool.execute<TotalRow[]>({ sql, timeout: timeoutMs }, [key])
      : await pool.execute<TotalRow[]>(sql, [key]);
    return Number(rows[0]?.total ?? 0);
  }

  private async mutateOnce(
    sessionId: string,
    mutator: (record: SessionRecord) => Mutation,
    rankOf: (countsBefore: StatCount[], guessCount: number) => RankInfo,
    create?: NewSession,
  ): Promise<SessionRecord> {
    const pool = await getConnection();
    const conn = await pool.getConnection();
    let rollbackFailed = false;
    try {
      await conn.query(`SET SESSION innodb_lock_wait_timeout = ${LOCK_WAIT_TIMEOUT_SECONDS}`);
      await conn.beginTransaction();
      if (create) await conn.execute(INSERT_SESSION_SQL, insertSessionParams(create));
      const [rows] = await conn.execute<SessionRow[]>(
        `SELECT ${COLUMNS} FROM lyric_session WHERE session_id = ? FOR UPDATE`,
        [sessionId],
      );
      if (rows.length === 0) throw new SessionNotFoundError();
      const record = toRecord(rows[0]);
      const next = mutator(record);
      let rank = record.rank;
      if (record.status === 'playing' && next.status === 'solved') {
        rank = await this.recordSolve(
          conn,
          puzzleKey(record.mode, record.puzzleDate, record.songId),
          next.actions.length,
          rankOf,
        );
      }
      await conn.execute(
        'UPDATE lyric_session SET actions = ?, guess_count = ?, status = ?, rank_type = ?, rank_value = ? WHERE session_id = ?',
        [JSON.stringify(next.actions), next.actions.length, next.status, rank ? rank.type : '', rank ? rank.value : 0, sessionId],
      );
      await conn.commit();
      return { ...record, actions: next.actions, status: next.status, rank };
    } catch (error: unknown) {
      await conn.rollback().catch(() => {
        rollbackFailed = true;
      });
      throw error;
    } finally {
      if (rollbackFailed) conn.destroy();
      else conn.release();
    }
  }

  private async recordSolve(
    conn: PoolConnection,
    key: string,
    guessCount: number,
    rankOf: (countsBefore: StatCount[], guessCount: number) => RankInfo,
  ): Promise<RankInfo> {
    // 先锁住每题的标记行 (key, 0)，让同一题的所有猜出者串行，避免分布行加锁顺序不同导致死锁。
    await conn.execute(
      'INSERT INTO lyric_solve_stats (puzzle_key, guess_count, cnt) VALUES (?, 0, 0) ON DUPLICATE KEY UPDATE cnt = cnt',
      [key],
    );
    await conn.execute<RowDataPacket[]>(
      'SELECT id FROM lyric_solve_stats WHERE puzzle_key = ? AND guess_count = 0 FOR UPDATE',
      [key],
    );
    await conn.execute(
      'INSERT INTO lyric_solve_stats (puzzle_key, guess_count, cnt) VALUES (?, ?, 0) ON DUPLICATE KEY UPDATE cnt = cnt',
      [key, guessCount],
    );
    const [stats] = await conn.execute<StatsRow[]>(
      'SELECT guess_count, cnt FROM lyric_solve_stats WHERE puzzle_key = ? AND guess_count > 0 FOR UPDATE',
      [key],
    );
    const rank = rankOf(
      stats.map((row) => ({ guessCount: Number(row.guess_count), cnt: Number(row.cnt) })),
      guessCount,
    );
    const [updated] = await conn.execute<ResultSetHeader>(
      'UPDATE lyric_solve_stats SET cnt = cnt + 1 WHERE puzzle_key = ? AND guess_count = ?',
      [key, guessCount],
    );
    if (updated.affectedRows !== 1) throw new Error(`猜出分布表缺少 ${key} / ${guessCount} 的行`);
    return rank;
  }
}
