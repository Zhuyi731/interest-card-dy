/** 逐字猜歌名的纯规则。被 Node 原生 TS 直接测试，只用可擦除语法，不写运行时相对 import。 */

export type Mode = 'daily' | 'random';
export type Status = 'playing' | 'solved' | 'given_up';
export type ActionType = 'guess' | 'hint' | 'answer';

/** 歌手性别（乐队、组合按主唱算）。 */
export type SongGender = '男' | '女';
/** 歌曲类别。「抖音热歌」是另一个维度，用 hot 标记。 */
export type SongCategory = '流行' | '经典老歌';

export interface Song {
  id: string;
  title: string;
  artist: string;
  gender: SongGender;
  category: SongCategory;
  /** 抖音热歌。每日一首从 DAILY_START_DATE 起按 id 轮换，所以热歌的 id 排在最前面。 */
  hot?: boolean;
  lyrics: string;
}

export interface ParsedSong {
  id: string;
  title: string;
  artist: string;
  gender: SongGender;
  category: SongCategory;
  hot: boolean;
  lines: string[];
}

/** 全屏页的筛选维度：type 为 hot（抖音热歌）/ pop（流行）/ classic（经典老歌），gender 为 male / female。 */
export type SongType = 'hot' | 'pop' | 'classic';
export type FilterGender = 'male' | 'female';

export interface SongFilter {
  artist?: string;
  type?: SongType;
  gender?: FilterGender;
}

/** 一首歌在筛选维度上的取值（不含歌名、歌词）。 */
export interface SongFacet {
  artist: string;
  gender: FilterGender;
  types: SongType[];
}

export interface Action {
  type: ActionType;
  chars: string[];
  /** 答题只保存位置正确的数量，不保存玩家拼出的字串。 */
  matched?: number;
}

export interface GameState {
  song: ParsedSong;
  initialChars: string[];
  actions: Action[];
  status: Status;
}

export interface RankInfo {
  type: 'ordinal' | 'percentile';
  value: number;
}

export interface StatCount {
  guessCount: number;
  cnt: number;
}

/**
 * 遮住的格带 k = cellKey(board.keySeed, 归一化后的字)，前端据此当场判定猜中与否，不必等服务端往返；
 * u 表示原字是大写字母（揭开时用来还原大小写）。这只是混淆，不是保密：歌词本身是公开的流行歌。
 */
export type HiddenCell = { t: 'h'; k: string; u?: true };
export type Cell = HiddenCell | { t: 'c'; ch: string; fresh?: boolean } | { t: 'p'; ch: string };

export interface BoardLine {
  role: 'title' | 'artist' | 'lyric';
  cells: Cell[];
}

export interface LastGuess {
  hint?: true;
  hits: { ch: string; count: number }[];
  misses: string[];
}

export interface BoardResult {
  title: string;
  artist: string;
  guessCount: number;
  rankText: string;
}

export interface BoardView {
  sessionId: string | null;
  /** 遮挡格 k 的散列种子，见 cellKey。 */
  keySeed: string;
  /** 局内固定顺序。提交字盘标识和从 0 起的序号，不收玩家文本。 */
  choices: string[];
  answerChoices: string[];
  answerCount: number;
  lastMatch: number | null;
  choiceSetId: string;
  mode: Mode;
  dateLabel: string;
  status: Status;
  lines: BoardLine[];
  guessCount: number;
  hintsLeft: number;
  canHint: boolean;
  wrongChars: string[];
  knownChars: string[];
  revealedCount: number;
  totalCount: number;
  lastGuess: LastGuess | null;
  result: BoardResult | null;
}

export interface BoardMeta {
  sessionId: string | null;
  mode: Mode;
  dateKey: string;
  rank: RankInfo | null;
}

/** 每次只能猜 1 个字。 */
export const MAX_GUESS_CHARS = 1;
export const GUESS_REPEAT_MESSAGE = '这个字猜过了';
export const HINTS_PER_GAME = 3;
const ANSWER_KEYS = 16;
export const INITIAL_REVEAL_MIN = 2;
export const INITIAL_REVEAL_MAX = 6;
export const RANK_MIN_SAMPLE = 30;
export const LYRIC_LINE_MAX = 60;
export const MIN_LYRIC_LINES = 4;
export const MIN_LYRIC_MASKABLE = 20;
export const TITLE_ARTIST_MAX = 20;
export const MIN_OPENING_CHARS = 2;
export const SONG_ID_PATTERN = /^[a-z0-9-]{1,32}$/;
export const TEST_SONG_PREFIX = 'test-';
export const SONG_GENDERS: readonly SongGender[] = ['男', '女'];
export const SONG_CATEGORIES: readonly SongCategory[] = ['流行', '经典老歌'];
export const SONG_TYPES: readonly SongType[] = ['hot', 'pop', 'classic'];
export const FILTER_GENDERS: readonly FilterGender[] = ['male', 'female'];
/**
 * 每日一首轮换的第 0 天（北京时间）。从这天起按 id 顺序每天一首：第 d 天取 songs[(d − 起始日) mod n]。
 * 在 n 天之内，往题库末尾（更大的 id）追加新歌不会改变已经排好的日子。
 */
export const DAILY_START_DATE = '2026-12-10';

const BEIJING_OFFSET_MS = 8 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

export class LyricInputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'LyricInputError';
  }
}

export class GameOverError extends Error {
  constructor(message = '这一局已经结束') {
    super(message);
    this.name = 'GameOverError';
  }
}

/** 汉字（含扩展区与兼容区）、拉丁字母、数字可遮。 */
export function isMaskable(ch: string): boolean {
  if (Array.from(ch).length !== 1) return false;
  const code = ch.codePointAt(0) ?? 0;
  return (
    code === 0x3007 ||
    (code >= 0x30 && code <= 0x39) ||
    (code >= 0x41 && code <= 0x5a) ||
    (code >= 0x61 && code <= 0x7a) ||
    (code >= 0x3400 && code <= 0x4dbf) ||
    (code >= 0x4e00 && code <= 0x9fff) ||
    (code >= 0xf900 && code <= 0xfaff) ||
    (code >= 0x20000 && code <= 0x2ebef)
  );
}

/** 全角数字和字母转半角。 */
export function toHalfWidth(text: string): string {
  return text.replace(/[\uFF10-\uFF19\uFF21-\uFF3A\uFF41-\uFF5A]/g, (ch) => String.fromCodePoint((ch.codePointAt(0) ?? 0) - 0xfee0));
}

export function normalizeChar(ch: string): string {
  return ch.toLowerCase();
}

/** 遮挡格的字键：FNV-1a 32 位散列（seed + '|' + 归一化后的字），转 36 进制。卡面与落地页的 local-judge.ts 用同一算法。 */
export function cellKey(seed: string, ch: string): string {
  let hash = 2166136261;
  for (const part of `${seed}|${ch}`) {
    hash ^= part.codePointAt(0) ?? 0;
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

function maskableSet(text: string): Set<string> {
  const set = new Set<string>();
  for (const ch of Array.from(text)) {
    if (isMaskable(ch)) set.add(normalizeChar(ch));
  }
  return set;
}

function countInto(counts: Map<string, number>, text: string): void {
  for (const ch of Array.from(text)) {
    if (!isMaskable(ch)) continue;
    const key = normalizeChar(ch);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
}

/** 歌词中各字的出现次数，插入顺序即首次出现顺序。 */
function lyricCounts(song: ParsedSong): Map<string, number> {
  const counts = new Map<string, number>();
  for (const line of song.lines) countInto(counts, line);
  return counts;
}

/** 找线索只看歌词和歌手。歌名的字不参与命中次数。 */
function clueCounts(song: ParsedSong): Map<string, number> {
  const counts = new Map<string, number>();
  countInto(counts, song.artist);
  for (const line of song.lines) countInto(counts, line);
  return counts;
}

/** 全角转半角，并去掉变体选择符（如 ❤️ 后面的 U+FE0F）。 */
function cleanText(text: string): string {
  return toHalfWidth(text).replace(/[\uFE00-\uFE0F]/g, '');
}

export function parseSong(song: Song): ParsedSong {
  return {
    id: song.id,
    title: cleanText(song.title).trim(),
    artist: cleanText(song.artist).trim(),
    gender: song.gender,
    category: song.category,
    hot: song.hot === true,
    lines: cleanText(song.lyrics)
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line.length > 0),
  };
}

export function validateSongs(songs: readonly Song[]): string[] {
  if (songs.length === 0) return ['题库为空'];
  const errors: string[] = [];
  const seen = new Set<string>();
  for (const song of songs) {
    const id = typeof song.id === 'string' ? song.id : '';
    const label = `歌曲 ${id.slice(0, 40) || '(无 id)'}`;
    if (!SONG_ID_PATTERN.test(id)) {
      errors.push(`${label}：id 只能用小写字母、数字和连字符，长度 1-32`);
    } else if (seen.has(id)) {
      errors.push(`${label}：id 重复`);
    }
    if (id.startsWith(TEST_SONG_PREFIX)) errors.push(`${label}：id 不能以 ${TEST_SONG_PREFIX} 开头（测试歌不能上线）`);
    seen.add(id);
    if (!SONG_GENDERS.includes(song.gender)) errors.push(`${label}：gender 只能是 '男' 或 '女'`);
    if (!SONG_CATEGORIES.includes(song.category)) errors.push(`${label}：category 只能是 '流行' 或 '经典老歌'`);
    if (song.hot !== undefined && typeof song.hot !== 'boolean') errors.push(`${label}：hot 只能是 true 或 false`);
    const title = typeof song.title === 'string' ? song.title : '';
    const artist = typeof song.artist === 'string' ? song.artist : '';
    const checkName = (name: string, text: string): void => {
      if (/[\r\n]/.test(text)) errors.push(`${label}：${name}不能换行`);
      if (Array.from(text).length > TITLE_ARTIST_MAX) errors.push(`${label}：${name}不能超过 ${TITLE_ARTIST_MAX} 个字符`);
      if (maskableSet(cleanText(text)).size === 0) errors.push(`${label}：${name}至少要有 1 个可遮字符`);
    };
    checkName('歌名', title);
    if (maskableSet(cleanText(title)).size > ANSWER_KEYS) errors.push(`${label}：歌名不能超过 ${ANSWER_KEYS} 个不同字`);
    checkName('歌手', artist);
    if (typeof song.lyrics !== 'string') {
      errors.push(`${label}：缺少歌词`);
      continue;
    }
    if (song.lyrics.includes('`')) errors.push(`${label}：歌词里有反引号 \`，请删掉（会破坏 songs.ts 的模板字符串）`);
    if (song.lyrics.includes('${')) errors.push(`${label}：歌词里有 \${，请删掉（会破坏 songs.ts 的模板字符串）`);
    if (song.lyrics.includes('\\')) errors.push(`${label}：歌词里有反斜杠，请删掉（会破坏 songs.ts 的模板字符串）`);
    const parsed = parseSong({ ...song, id, title, artist, lyrics: song.lyrics });
    if (parsed.lines.length < MIN_LYRIC_LINES) errors.push(`${label}：歌词至少 ${MIN_LYRIC_LINES} 行`);
    let maskable = 0;
    parsed.lines.forEach((line, index) => {
      const chars = Array.from(line);
      maskable += chars.filter(isMaskable).length;
      if (chars.length > LYRIC_LINE_MAX) errors.push(`${label}：第 ${index + 1} 行超过 ${LYRIC_LINE_MAX} 个字符`);
    });
    if (maskable < MIN_LYRIC_MASKABLE) errors.push(`${label}：歌词可遮字符至少 ${MIN_LYRIC_MASKABLE} 个`);
    const excluded = new Set([...maskableSet(parsed.title), ...maskableSet(parsed.artist)]);
    const openers = [...lyricCounts(parsed).keys()].filter((ch) => !excluded.has(ch));
    if (openers.length < MIN_OPENING_CHARS) {
      errors.push(`${label}：歌词里至少要有 ${MIN_OPENING_CHARS} 个不在歌名、歌手里的不同可遮字符，否则开局没法揭字`);
    }
  }
  return errors;
}

/** FNV-1a 散列做种子的 mulberry32 伪随机数，返回 [0, 1)。 */
export function seededRandom(seed: string): () => number {
  let hash = 2166136261;
  for (const ch of seed) {
    hash ^= ch.codePointAt(0) ?? 0;
    hash = Math.imul(hash, 16777619);
  }
  let state = hash >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle<T>(items: T[], random: () => number): T[] {
  const out = items.slice();
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    const tmp = out[i];
    out[i] = out[j];
    out[j] = tmp;
  }
  return out;
}

/** 开局揭字：k 个（2–6）只在歌词出现一次、且不在歌名歌手中的字；不足时按出现次数从少到多补。 */
export function pickInitialChars(song: ParsedSong, random: () => number): string[] {
  const k = INITIAL_REVEAL_MIN + Math.floor(random() * (INITIAL_REVEAL_MAX - INITIAL_REVEAL_MIN + 1));
  const excluded = new Set([...maskableSet(song.title), ...maskableSet(song.artist)]);
  const candidates = [...lyricCounts(song).entries()].filter(([ch]) => !excluded.has(ch));
  const singles = shuffle(
    candidates.filter(([, count]) => count === 1).map(([ch]) => ch),
    random,
  );
  const picked = singles.slice(0, k);
  if (picked.length < k) {
    const rest = candidates
      .filter(([, count]) => count > 1)
      .sort((a, b) => a[1] - b[1])
      .map(([ch]) => ch);
    picked.push(...rest.slice(0, k - picked.length));
  }
  return picked;
}

const CHOICE_COUNT = 40;
const DECOY_COUNT = 10;
const DECOYS = [...maskableSet(
  '风花雪月星空云海雨天夜晨光梦心爱你我他她的了和在到是有等过要去来走留听说看想念笑哭见忘记' +
  '时分秒年春夏秋冬冷热远近人间城山河湖岸森林树叶草原路灯门窗船桥钟声歌舞蓝红白黑金色阳明暗' +
  '东南西北左右前后上下东西一二三千万百长短多少永别好慢快微小真情意愿回家身边手眼泪温柔拥抱',
)];

/** 每日首猜时 sessionId 会从空值变成 UUID，故每日的字盘只依赖日期和题目。 */
function buildChoices(state: GameState, meta: BoardMeta): Pick<BoardView, 'choices' | 'answerChoices' | 'choiceSetId'> {
  const { song, initialChars } = state;
  const round = meta.mode === 'daily' ? meta.dateKey : meta.sessionId;
  const seed = `${meta.mode}:${round}:${song.id}`;
  const random = seededRandom(seed);
  const counts = clueCounts(song);
  const selected = maskableSet(song.artist);
  const ranked = shuffle([...lyricCounts(song)], random).sort((a, b) => b[1] - a[1]);
  for (const [ch] of ranked) {
    if (selected.size >= CHOICE_COUNT - DECOY_COUNT) break;
    if (!initialChars.includes(ch)) selected.add(ch);
  }
  const decoys = shuffle(DECOYS.filter(ch => !counts.has(ch)), random);
  const choices = shuffle([...selected, ...decoys.slice(0, CHOICE_COUNT - selected.size)], random);
  // 前 40 个保留高频线索，后续批次覆盖所有未在开局揭开的歌词字。
  for (const [ch] of ranked) {
    if (!initialChars.includes(ch) && !selected.has(ch)) choices.push(ch);
  }
  // 独立的歌名字盘，干扰项与标题字符类型相近。重字可反复选同一个键。
  const answers = maskableSet(song.title);
  const alphabet = /^[a-z]+$/.test([...answers].join('')) ? [...'abcdefghijklmnopqrstuvwxyz'] : DECOYS;
  for (const ch of shuffle(alphabet, random)) {
    if (answers.size >= ANSWER_KEYS) break;
    answers.add(ch);
  }
  const answerChoices = shuffle([...answers], random);
  return { choices, answerChoices, choiceSetId: cellKey(seed, choices.join('') + ':' + answerChoices.join('')) };
}

/** 只消费服务端重建的选项，重复、跨局或跨日的点击都不记分。 */
export function applyChoice(state: GameState, meta: BoardMeta, index: unknown, setId: unknown): GameState {
  assertPlaying(state);
  const { choices, choiceSetId } = buildChoices(state, meta);
  if (setId !== choiceSetId || typeof index !== 'number' || !Number.isInteger(index) || index < 0 || index >= choices.length) {
    throw new LyricInputError('字盘已更新，请重新点选');
  }
  return applyGuess(state, choices[index]);
}

/** 唯一的胜利入口。行锁内核对提交序号，避免重发或两端同时提交重复计步。 */
export function applyTitle(
  state: GameState, meta: BoardMeta, indices: unknown, setId: unknown, expectedCount: unknown,
): GameState {
  assertPlaying(state);
  const { answerChoices, choiceSetId } = buildChoices(state, meta);
  if (choiceSetId !== setId) throw new LyricInputError('字盘已更新，请重新点选');
  const count = state.actions.filter(action => action.type === 'answer').length;
  if (count !== expectedCount) throw new LyricInputError('答题次数已变化，请刷新后再试');
  const title = Array.from(state.song.title).filter(isMaskable).map(normalizeChar);
  if (!Array.isArray(indices) || indices.length !== title.length) throw new LyricInputError('请先拼完整个歌名');
  let matched = 0;
  for (const [i, index] of indices.entries()) {
    if (!Number.isInteger(index) || index < 0 || index >= answerChoices.length) {
      throw new LyricInputError('请从歌名字盘选字');
    }
    if (answerChoices[index] === title[i]) matched++;
  }
  return {
    ...state,
    actions: [...state.actions, { type: 'answer', chars: [], matched }],
    status: matched === title.length ? 'solved' : 'playing',
  };
}

export function beijingDateKey(now: Date): string {
  return new Date(now.getTime() + BEIJING_OFFSET_MS).toISOString().slice(0, 10);
}

export function dayNumber(dateKey: string): number {
  const ms = Date.parse(`${dateKey}T00:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey) || Number.isNaN(ms) || new Date(ms).toISOString().slice(0, 10) !== dateKey) {
    throw new RangeError(`日期格式错误：${dateKey}`);
  }
  return Math.floor(ms / DAY_MS);
}

export function dateLabel(dateKey: string): string {
  return `${dateKey.slice(5, 7)}/${dateKey.slice(8, 10)}`;
}

/** sortedSongs 须已按 id 排序。从 startDate 那天的 sortedSongs[0] 开始，每天往后一首，轮完从头再来。 */
export function pickDailySong<T extends { id: string }>(
  sortedSongs: readonly T[],
  dateKey: string,
  startDate: string = DAILY_START_DATE,
): T {
  if (sortedSongs.length === 0) throw new RangeError('题库为空');
  const n = sortedSongs.length;
  const offset = dayNumber(dateKey) - dayNumber(startDate);
  return sortedSongs[((offset % n) + n) % n];
}

/**
 * 随机抽一首。excludeIds 按优先级从高到低排列（例如 [上一首, 今日一首]）：
 * 全部排除后没有歌可抽时，从最后一个开始逐个放回，直到有歌可抽。
 */
export function pickRandomSong<T extends { id: string }>(
  songs: readonly T[],
  excludeIds: readonly string[],
  random: () => number,
): T {
  if (songs.length === 0) throw new RangeError('题库为空');
  let pool: readonly T[] = songs;
  for (let keep = excludeIds.length; keep >= 0; keep -= 1) {
    const excluded = new Set(excludeIds.slice(0, keep));
    pool = songs.filter((song) => !excluded.has(song.id));
    if (pool.length > 0) break;
  }
  return pool[Math.min(pool.length - 1, Math.floor(random() * pool.length))];
}

export function songFacet(song: ParsedSong): SongFacet {
  const types: SongType[] = song.hot ? ['hot'] : [];
  types.push(song.category === '经典老歌' ? 'classic' : 'pop');
  return { artist: song.artist, gender: song.gender === '女' ? 'female' : 'male', types };
}

/** 落地页 src/lib/song-filter.ts 用同一套规则在本地数歌，测试交叉校验。 */
export function matchesFilter(facet: SongFacet, filter: SongFilter): boolean {
  if (filter.artist !== undefined && facet.artist !== filter.artist) return false;
  if (filter.type !== undefined && !facet.types.includes(filter.type)) return false;
  if (filter.gender !== undefined && facet.gender !== filter.gender) return false;
  return true;
}

/** 校验客户端传来的筛选条件。缺省或 null 表示不筛选；字段非法时报错。 */
export function parseFilter(raw: unknown): SongFilter {
  if (raw === undefined || raw === null) return {};
  if (typeof raw !== 'object' || Array.isArray(raw)) throw new LyricInputError('筛选条件格式不对');
  const input = raw as { artist?: unknown; type?: unknown; gender?: unknown };
  const filter: SongFilter = {};
  if (input.artist !== undefined && input.artist !== null && input.artist !== '') {
    if (typeof input.artist !== 'string' || Array.from(input.artist).length > TITLE_ARTIST_MAX) {
      throw new LyricInputError('歌手筛选不合法');
    }
    filter.artist = input.artist;
  }
  if (input.type !== undefined && input.type !== null && input.type !== '') {
    if (!SONG_TYPES.includes(input.type as SongType)) throw new LyricInputError('类型筛选不合法');
    filter.type = input.type as SongType;
  }
  if (input.gender !== undefined && input.gender !== null && input.gender !== '') {
    if (!FILTER_GENDERS.includes(input.gender as FilterGender)) throw new LyricInputError('性别筛选不合法');
    filter.gender = input.gender as FilterGender;
  }
  return filter;
}

export function knownChars(state: GameState): Set<string> {
  const set = new Set(state.initialChars);
  for (const action of state.actions) {
    for (const ch of action.chars) set.add(ch);
  }
  return set;
}

/**
 * 取出输入里要猜的字（转半角、转小写）；已经猜过的字返回空数组。
 * 输入为空、超过 1 个字、或不是汉字/字母/数字时报错。
 */
export function extractGuessChars(text: string, known: ReadonlySet<string>): string[] {
  const raw = Array.from(typeof text === 'string' ? toHalfWidth(text.trim()) : '');
  if (raw.length === 0) throw new LyricInputError('请输入要猜的字');
  if (raw.length > MAX_GUESS_CHARS) throw new LyricInputError('每次只能猜一个字');
  const ch = raw[0];
  if (!isMaskable(ch)) throw new LyricInputError('只能猜汉字、字母或数字');
  const key = normalizeChar(ch);
  return known.has(key) ? [] : [key];
}

function assertPlaying(state: GameState): void {
  if (state.status !== 'playing') throw new GameOverError();
}

export function applyGuess(state: GameState, text: string): GameState {
  assertPlaying(state);
  const fresh = extractGuessChars(text, knownChars(state));
  if (fresh.length === 0) throw new LyricInputError(GUESS_REPEAT_MESSAGE);
  return { ...state, actions: [...state.actions, { type: 'guess', chars: fresh }] };
}

export function hintsUsed(state: GameState): number {
  return state.actions.filter((action) => action.type === 'hint').length;
}

export function hintCandidates(state: GameState): string[] {
  const known = knownChars(state);
  const title = maskableSet(state.song.title);
  // 优先给能亮起多处的歌词字。即使只剩与歌名相同的字，也只揭歌词。
  const remaining = [...lyricCounts(state.song)].filter(([ch]) => !known.has(ch));
  const preferred = remaining.filter(([ch]) => !title.has(ch));
  return (preferred.length ? preferred : remaining).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([ch]) => ch);
}

export function applyHint(state: GameState, random: () => number): GameState {
  assertPlaying(state);
  if (hintsUsed(state) >= HINTS_PER_GAME) throw new LyricInputError('提示已经用完了');
  const candidates = hintCandidates(state);
  if (candidates.length === 0) throw new LyricInputError('没有可以提示的字了');
  const ch = candidates[Math.min(candidates.length - 1, Math.floor(random() * candidates.length))];
  return { ...state, actions: [...state.actions, { type: 'hint', chars: [ch] }] };
}

export function giveUp(state: GameState): GameState {
  assertPlaying(state);
  return { ...state, status: 'given_up' };
}

export function puzzleKey(mode: Mode, puzzleDate: string, songId: string): string {
  return mode === 'daily' ? `daily:${puzzleDate}` : `song:${songId}`;
}

/** countsBefore 为本局计入之前的分布。N < 30 给序号；否则给「猜测次数严格多于本局」的百分比。 */
export function computeRank(countsBefore: readonly StatCount[], guessCount: number): RankInfo {
  if (!Number.isInteger(guessCount) || guessCount < 1) throw new RangeError(`猜测次数不合法：${guessCount}`);
  let before = 0;
  let worse = 0;
  for (const row of countsBefore) {
    if (!Number.isInteger(row.guessCount) || row.guessCount < 1 || !Number.isInteger(row.cnt) || row.cnt < 0) {
      throw new RangeError('猜出分布数据不合法');
    }
    before += row.cnt;
    if (row.guessCount > guessCount) worse += row.cnt;
  }
  const n = before + 1;
  if (n < RANK_MIN_SAMPLE) return { type: 'ordinal', value: n };
  return { type: 'percentile', value: Math.floor((worse * 100) / (n - 1)) };
}

export function rankText(rank: RankInfo, mode: Mode): string {
  if (rank.type === 'percentile') return `超过了 ${rank.value}% 的猜歌人`;
  return mode === 'daily' ? `你是今天第 ${rank.value} 个猜出的` : `你是第 ${rank.value} 个猜出这首歌的`;
}

export function solvedCountText(count: number, mode: Mode): string {
  return mode === 'daily' ? `今日已有 ${count} 人猜出` : `这首歌已被 ${count} 人猜出`;
}

export function buildBoard(state: GameState, meta: BoardMeta): BoardView {
  const { song } = state;
  const finished = state.status !== 'playing';
  const known = knownChars(state);
  const last = state.actions.length > 0 ? state.actions[state.actions.length - 1] : null;
  const fresh = new Set(state.status === 'given_up' || !last ? [] : last.chars);
  const keySeed = meta.sessionId ?? `${meta.mode}:${meta.dateKey}`;
  const toCells = (text: string, title = false): Cell[] =>
    Array.from(text).map((ch): Cell => {
      if (!isMaskable(ch)) return { t: 'p', ch };
      // 不下发歌名的字键或大小写，揭歌词时不能通过键值匹配出答案。
      if (title && !finished) return { t: 'h', k: '' };
      if (title && state.status === 'solved') return { t: 'c', ch, fresh: true };
      const key = normalizeChar(ch);
      if (!finished && !known.has(key)) {
        return key === ch ? { t: 'h', k: cellKey(keySeed, key) } : { t: 'h', k: cellKey(keySeed, key), u: true };
      }
      return fresh.has(key) ? { t: 'c', ch, fresh: true } : { t: 'c', ch };
    });
  const lines: BoardLine[] = [
    { role: 'title', cells: toCells(song.title, true) },
    { role: 'artist', cells: toCells(song.artist) },
    ...song.lines.map((line): BoardLine => ({ role: 'lyric', cells: toCells(line) })),
  ];
  let revealedCount = 0;
  let totalCount = 0;
  for (const line of lines) {
    if (line.role !== 'lyric') continue;
    for (const cell of line.cells) {
      if (cell.t === 'p') continue;
      totalCount += 1;
      if (cell.t === 'c') revealedCount += 1;
    }
  }
  const counts = clueCounts(song);
  const wrongChars: string[] = [];
  for (const action of state.actions) {
    for (const ch of action.chars) {
      if (!counts.has(ch)) wrongChars.push(ch);
    }
  }
  const lastGuess: LastGuess | null = last && last.type !== 'answer'
    ? {
        ...(last.type === 'hint' ? { hint: true as const } : {}),
        hits: last.chars.filter((ch) => counts.has(ch)).map((ch) => ({ ch, count: counts.get(ch) ?? 0 })),
        misses: last.chars.filter((ch) => !counts.has(ch)),
      }
    : null;
  const hintsLeft = Math.max(0, HINTS_PER_GAME - hintsUsed(state));
  const answers = state.actions.filter(action => action.type === 'answer');
  return {
    sessionId: meta.sessionId,
    keySeed,
    ...(finished ? { choices: [], answerChoices: [], choiceSetId: '' } : buildChoices(state, meta)),
    answerCount: answers.length,
    lastMatch: finished ? null : answers.at(-1)?.matched ?? null,
    mode: meta.mode,
    dateLabel: meta.mode === 'daily' && meta.dateKey ? dateLabel(meta.dateKey) : '',
    status: state.status,
    lines,
    guessCount: state.actions.length,
    hintsLeft,
    canHint: !finished && hintsLeft > 0 && hintCandidates(state).length > 0,
    wrongChars,
    knownChars: [...known],
    revealedCount,
    totalCount,
    lastGuess,
    result: finished
      ? {
          title: song.title,
          artist: song.artist,
          guessCount: state.actions.length,
          rankText: state.status === 'solved' && meta.rank ? rankText(meta.rank, meta.mode) : '',
        }
      : null,
  };
}
