import { randomUUID } from 'node:crypto';
import { Injectable, OnModuleInit } from '@nestjs/common';
import { SONGS } from './bank/songs';
import {
  LyricInputError,
  applyChoice,
  applyTitle,
  applyHint,
  beijingDateKey,
  buildBoard,
  computeRank,
  giveUp,
  matchesFilter,
  parseFilter,
  parseSong,
  pickDailySong,
  pickInitialChars,
  pickRandomSong,
  puzzleKey,
  seededRandom,
  solvedCountText,
  songFacet,
  validateSongs,
  type BoardView,
  type GameState,
  type Mode,
  type ParsedSong,
} from './lyric-engine';
import {
  LyricSessionRepository,
  SessionNotFoundError,
  SessionRowError,
  type Mutation,
  type NewSession,
  type SessionRecord,
} from './lyric-session.repository';
import type { ActionBody, ActionResponse, CardView, CatalogView, Identity, LandingView, Notice } from './lyric.types';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** 卡片读接口在 Feed 关键路径上，查对局限时。 */
const CARD_TIMEOUT_MS = 1500;
/** 卡片同时在途的对局查询上限，超过则直接回退到今日开局，避免慢库时请求堆积。 */
const MAX_CARD_LOOKUPS = 4;
/** 落地页读接口的限时。 */
const LANDING_SESSION_TIMEOUT_MS = 3000;
const LANDING_COUNT_TIMEOUT_MS = 1500;
/** 再来一首时查上一局用的是哪首歌（用来避开它）的限时；查不到就不避开。 */
const PREVIOUS_SESSION_TIMEOUT_MS = 1000;
const USER_KEY_MAX_LENGTH = 128;

const NOTICE_MISSING: Notice = { kind: 'missing', text: '上一局没找到，先玩今天的歌' };
const NOTICE_NEW_DAY: Notice = { kind: 'missing', text: '新的一天，换新歌了' };
const NOTICE_UNAVAILABLE: Notice = { kind: 'unavailable', text: '上一局暂时没加载出来，先玩今天的歌' };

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

function userKeyOf(identity: Identity): string {
  return (identity.openid || identity.anonymousOpenid || '').slice(0, USER_KEY_MAX_LENGTH);
}

function tail(value?: string): string {
  return value ? value.slice(-6) : '-';
}

function byId(a: ParsedSong, b: ParsedSong): number {
  if (a.id === b.id) return 0;
  return a.id < b.id ? -1 : 1;
}

function toMutation(state: GameState): Mutation {
  return { actions: state.actions, status: state.status };
}

interface Today {
  dateKey: string;
  song: ParsedSong;
  initialChars: string[];
}

@Injectable()
export class LyricService implements OnModuleInit {
  private readonly songs: ParsedSong[] = SONGS.map(parseSong).sort(byId);
  private readonly songById = new Map(this.songs.map((song) => [song.id, song]));
  private readonly facets = this.songs.map((song) => ({ song, facet: songFacet(song) }));
  /** 筛选面板用的歌曲维度表（按歌手排序，不含歌名和歌词）。 */
  private readonly catalog: CatalogView = {
    songs: this.facets
      .map(({ facet }) => facet)
      .sort((a, b) => a.artist.localeCompare(b.artist, 'zh-Hans-CN') || a.gender.localeCompare(b.gender)),
  };
  private todayCache: Today | null = null;
  private cardLookupsInFlight = 0;

  constructor(private readonly repository: LyricSessionRepository) {}

  onModuleInit(): void {
    const errors = validateSongs(SONGS);
    if (errors.length > 0) {
      throw new Error(`题库校验失败：${errors.join('；')}`);
    }
  }

  private today(now = new Date()): Today {
    const dateKey = beijingDateKey(now);
    if (this.todayCache?.dateKey === dateKey) return this.todayCache;
    const song = pickDailySong(this.songs, dateKey);
    const today: Today = { dateKey, song, initialChars: pickInitialChars(song, seededRandom(`${dateKey}:${song.id}`)) };
    this.todayCache = today;
    return today;
  }

  private openingBoard(today: Today = this.today()): BoardView {
    return buildBoard(
      { song: today.song, initialChars: today.initialChars, actions: [], status: 'playing' },
      { sessionId: null, mode: 'daily', dateKey: today.dateKey, rank: null },
    );
  }

  private stateOf(record: SessionRecord): GameState {
    const song = this.songById.get(record.songId);
    if (!song) throw new SessionNotFoundError('这首歌已从题库移除');
    return { song, initialChars: record.initialChars, actions: record.actions, status: record.status };
  }

  private boardOf(record: SessionRecord): BoardView {
    return buildBoard(this.stateOf(record), {
      sessionId: record.sessionId,
      mode: record.mode,
      dateKey: record.puzzleDate,
      rank: record.rank,
    });
  }

  /**
   * 对局不可用（不存在、歌被移除、往日的对局）时返回对应 notice；可用时返回 null。
   * 每天第一次进来都从今日一首开始：每日对局和随机对局都只在开局当天（puzzleDate）有效。
   * 2026-12-10 之前建的随机对局 puzzleDate 为空串，同样算往日对局。
   */
  private unusable(record: SessionRecord | null, today: Today): Notice | null {
    if (!record || !this.songById.has(record.songId)) return NOTICE_MISSING;
    if (record.puzzleDate !== today.dateKey) return NOTICE_NEW_DAY;
    return null;
  }

  getCatalog(): CatalogView {
    return this.catalog;
  }

  async getCardView(sessionId?: string): Promise<CardView> {
    const today = this.today();
    if (!sessionId) return { board: this.openingBoard(today), notice: null };
    if (!UUID_PATTERN.test(sessionId)) return { board: this.openingBoard(today), notice: NOTICE_MISSING };
    if (this.cardLookupsInFlight >= MAX_CARD_LOOKUPS) {
      return { board: this.openingBoard(today), notice: NOTICE_UNAVAILABLE };
    }
    let record: SessionRecord | null;
    this.cardLookupsInFlight += 1;
    // 计数随真实查询落定而减少（不是随超时包装），慢查询仍占着名额。
    const lookup = this.repository.findBySessionId(sessionId, CARD_TIMEOUT_MS).finally(() => {
      this.cardLookupsInFlight -= 1;
    });
    try {
      record = await withTimeout(lookup, CARD_TIMEOUT_MS);
    } catch (error: unknown) {
      if (error instanceof SessionRowError) return { board: this.openingBoard(today), notice: NOTICE_MISSING };
      console.error('[lyric] card session lookup failed', error);
      return { board: this.openingBoard(today), notice: NOTICE_UNAVAILABLE };
    }
    const notice = this.unusable(record, today);
    if (notice || !record) return { board: this.openingBoard(today), notice: notice ?? NOTICE_MISSING };
    return { board: this.boardOf(record), notice: null };
  }

  async getLandingView(sessionId?: string): Promise<LandingView> {
    const today = this.today();
    let record: SessionRecord | null = null;
    let notice: Notice | null = null;
    if (sessionId) {
      if (!UUID_PATTERN.test(sessionId)) {
        notice = NOTICE_MISSING;
      } else {
        try {
          record = await withTimeout(this.repository.findBySessionId(sessionId), LANDING_SESSION_TIMEOUT_MS);
          notice = this.unusable(record, today);
        } catch (error: unknown) {
          if (error instanceof SessionRowError) {
            notice = NOTICE_MISSING;
          } else {
            console.error('[lyric] landing session lookup failed', error);
            notice = NOTICE_UNAVAILABLE;
          }
          record = null;
        }
      }
    }
    if (record && !notice) {
      const key = puzzleKey(record.mode, record.puzzleDate, record.songId);
      return {
        board: this.boardOf(record),
        notice: null,
        solvedCountText: await this.solvedText(key, record.mode),
      };
    }
    return {
      board: this.openingBoard(today),
      notice,
      solvedCountText: await this.solvedText(puzzleKey('daily', today.dateKey, today.song.id), 'daily'),
    };
  }

  /** 完成人数文案；统计查询失败或超时时返回空串（前端不展示）。 */
  private async solvedText(key: string, mode: Mode): Promise<string> {
    try {
      return solvedCountText(await withTimeout(this.repository.countSolved(key), LANDING_COUNT_TIMEOUT_MS), mode);
    } catch (error: unknown) {
      console.error('[lyric] solved count failed', error);
      return '';
    }
  }

  async guess(body: ActionBody, identity: Identity): Promise<ActionResponse> {
    const { choiceIndex, choiceSetId, answerIndices, answerCount } = body;
    const answering = answerIndices !== undefined;
    if (typeof body !== 'object' || 'text' in body || typeof choiceSetId !== 'string' ||
        (answering ? choiceIndex !== undefined || !Array.isArray(answerIndices) : !Number.isInteger(choiceIndex))) {
      throw new LyricInputError('请点选字盘上的字');
    }
    const { sessionId, create } = this.ensureSession(body.sessionId, identity);
    this.log(answering ? 'answer' : 'guess', body.source, identity);
    await this.repository.mutate(
      sessionId,
      (record) => {
        if (record.puzzleDate !== this.today().dateKey) throw new LyricInputError('新的一天，换新歌了');
        const meta = { ...record, dateKey: record.puzzleDate };
        const state = this.stateOf(record);
        return toMutation(answering
          ? applyTitle(state, meta, answerIndices, choiceSetId, answerCount)
          : applyChoice(state, meta, choiceIndex, choiceSetId));
      },
      computeRank,
      create,
    );
    return { success: true, sessionId };
  }

  async hint(body: ActionBody, identity: Identity): Promise<ActionResponse> {
    const { sessionId, create } = this.ensureSession(body.sessionId, identity);
    this.log('hint', body.source, identity);
    await this.repository.mutate(
      sessionId,
      (record) => toMutation(applyHint(this.stateOf(record), Math.random)),
      computeRank,
      create,
    );
    return { success: true, sessionId };
  }

  async giveUp(body: ActionBody, identity: Identity): Promise<ActionResponse> {
    const sessionId = this.requireSessionId(body.sessionId);
    this.log('give-up', body.source, identity);
    await this.repository.mutate(sessionId, (record) => toMutation(giveUp(this.stateOf(record))), computeRank);
    return { success: true, sessionId };
  }

  /** 再来一首：按筛选条件抽歌，尽量避开上一局的歌和今日一首。 */
  async random(body: ActionBody, identity: Identity): Promise<ActionResponse> {
    const filter = parseFilter(body.filter);
    const pool = this.facets.filter(({ facet }) => matchesFilter(facet, filter)).map(({ song }) => song);
    if (pool.length === 0) throw new LyricInputError('题库里没有符合筛选的歌');
    const today = this.today();
    const previousSongId = await this.previousSongId(body.afterSessionId);
    const exclude = previousSongId ? [previousSongId, today.song.id] : [today.song.id];
    const song = pickRandomSong(pool, exclude, Math.random);
    const sessionId = randomUUID();
    await this.repository.create({
      sessionId,
      mode: 'random',
      // 随机对局也记下开局日期：第二天再进来时回到当天的每日一首。
      puzzleDate: today.dateKey,
      songId: song.id,
      initialChars: pickInitialChars(song, Math.random),
      userKey: userKeyOf(identity),
    });
    this.log('random', body.source, identity);
    return { success: true, sessionId };
  }

  /** 上一局的歌曲 id；没传、不合法、查不到或超时都返回 null（只是少避开一首，不影响开新局）。 */
  private async previousSongId(value: unknown): Promise<string | null> {
    if (typeof value !== 'string' || !UUID_PATTERN.test(value)) return null;
    try {
      const record = await withTimeout(
        this.repository.findBySessionId(value, PREVIOUS_SESSION_TIMEOUT_MS),
        PREVIOUS_SESSION_TIMEOUT_MS,
      );
      return record?.songId ?? null;
    } catch (error: unknown) {
      console.error('[lyric] previous session lookup failed', error);
      return null;
    }
  }

  private requireSessionId(value: unknown): string {
    if (typeof value !== 'string' || !UUID_PATTERN.test(value)) {
      throw new LyricInputError('对局 ID 不合法');
    }
    return value;
  }

  /** 无 sessionId 时由 mutate 在事务内创建今日对局，字盘校验失败时一并回滚。 */
  private ensureSession(
    value: unknown,
    identity: Identity,
  ): { sessionId: string; create?: NewSession } {
    if (value !== undefined && value !== null && value !== '') return { sessionId: this.requireSessionId(value) };
    const today = this.today();
    const sessionId = randomUUID();
    return {
      sessionId,
      create: {
        sessionId,
        mode: 'daily',
        puzzleDate: today.dateKey,
        songId: today.song.id,
        initialChars: today.initialChars,
        userKey: userKeyOf(identity),
      },
    };
  }

  private log(action: string, source: unknown, identity: Identity): void {
    const from = source === 'card' || source === 'landing' ? source : 'unknown';
    console.log(
      `[lyric] ${action} source=${from} openidTail=${tail(identity.openid)} anonymousTail=${tail(identity.anonymousOpenid)}`,
    );
  }
}
