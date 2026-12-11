/** 与 server/src/lyrics/lyric-engine.ts 的 isMaskable / extractGuessChars 规则一致。 */
/** 每次只能猜 1 个字。 */
export const MAX_GUESS_CHARS = 1

export function isMaskable(ch: string): boolean {
  if (Array.from(ch).length !== 1) return false
  const code = ch.codePointAt(0) ?? 0
  return (
    code === 0x3007 ||
    (code >= 0x30 && code <= 0x39) ||
    (code >= 0x41 && code <= 0x5a) ||
    (code >= 0x61 && code <= 0x7a) ||
    (code >= 0x3400 && code <= 0x4dbf) ||
    (code >= 0x4e00 && code <= 0x9fff) ||
    (code >= 0xf900 && code <= 0xfaff) ||
    (code >= 0x20000 && code <= 0x2ebef)
  )
}

/** 全角数字和字母转半角，与服务端 toHalfWidth 一致。 */
export function toHalfWidth(text: string): string {
  return text.replace(/[\uFF10-\uFF19\uFF21-\uFF3A\uFF41-\uFF5A]/g, (ch) => String.fromCodePoint((ch.codePointAt(0) ?? 0) - 0xfee0))
}

export function inputLength(text: string): number {
  return Array.from(text.trim()).length
}


/**
 * 检查输入：输入框不限长度，提交时只取第一个汉字/字母/数字。
 * ch 是要提交给服务端的那一个字（已转半角，服务端每次只收一个字）；
 * chars 是它归一化后的键（转小写），猜过的字为空数组。没有可猜的字时返回给玩家看的提示。
 */
export function checkGuess(
  text: string,
  known: readonly string[],
): { ch: string; chars: string[] } | { error: string } {
  const raw = Array.from(toHalfWidth(text.trim()))
  if (raw.length === 0) return { error: '先输入要猜的字' }
  const ch = raw.find(isMaskable)
  if (ch === undefined) return { error: '只能猜汉字、字母或数字' }
  const key = ch.toLowerCase()
  return { ch, chars: known.includes(key) ? [] : [key] }
}

export function newGuessChars(text: string, known: readonly string[]): string[] {
  const result = checkGuess(text, known)
  return 'chars' in result ? result.chars : []
}
