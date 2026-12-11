import { test } from 'node:test'
import assert from 'node:assert/strict'
import { MAX_GUESS_CHARS, checkGuess, isMaskable, newGuessChars, toHalfWidth } from '../src/lib/guess-input.ts'
import {
  extractGuessChars,
  isMaskable as serverIsMaskable,
  toHalfWidth as serverToHalfWidth,
} from '../../server/src/lyrics/lyric-engine.ts'

test('isMaskable 抽样：汉字、字母、数字、〇可遮，标点不可遮', () => {
  for (const ch of ['我', 'a', 'Z', '7', '〇', '𠀀']) assert.equal(isMaskable(ch), true)
  for (const ch of ['，', ' ', '!']) assert.equal(isMaskable(ch), false)
})

test('提交时只取第一个汉字/字母/数字：转小写、跳过标点，猜过的字返回空', () => {
  assert.equal(MAX_GUESS_CHARS, 1)
  assert.deepEqual(checkGuess(' H ', []), { ch: 'H', chars: ['h'] })
  assert.deepEqual(checkGuess('风雪', []), { ch: '风', chars: ['风'] })
  assert.deepEqual(checkGuess('，。你好', []), { ch: '你', chars: ['你'] })
  assert.deepEqual(checkGuess('海风', ['海']), { ch: '海', chars: [] })
  assert.deepEqual(checkGuess('', []), { error: '先输入要猜的字' })
  assert.deepEqual(checkGuess('，！', []), { error: '只能猜汉字、字母或数字' })
  assert.deepEqual(newGuessChars('风雪', []), ['风'])
})

test('toHalfWidth 转全角数字和字母', () => {
  assert.equal(toHalfWidth('１９９７ＡＺａｚ，月'), '1997AZaz，月')
  assert.deepEqual(checkGuess('Ｈ', []), { ch: 'H', chars: ['h'] })
})

test('与服务端 isMaskable / toHalfWidth 逐码点一致', () => {
  for (let code = 0; code <= 0x2ffff; code += 1) {
    if (code >= 0xd800 && code <= 0xdfff) continue
    const ch = String.fromCodePoint(code)
    assert.equal(isMaskable(ch), serverIsMaskable(ch), `isMaskable U+${code.toString(16)}`)
    assert.equal(toHalfWidth(ch), serverToHalfWidth(ch), `toHalfWidth U+${code.toString(16)}`)
  }
})

test('checkGuess 取出的字服务端都接受，且归一化结果相同', () => {
  const samples: [string, string[]][] = [
    ['H', []],
    ['h', ['h']],
    ['海', ['海']],
    ['ｈ', []],
    ['１', ['1']],
    ['〇', []],
    ['𠀀', []],
    [' 月 ', []],
    ['，', []],
    ['！', []],
    ['风雪', []],
    ['𠀀𠀀', []],
    ['ＡＢ', []],
    ['  ', []],
  ]
  for (const [text, known] of samples) {
    const local = checkGuess(text, known)
    if ('error' in local) {
      assert.ok(!Array.from(text).some(isMaskable), text)
      continue
    }
    assert.equal(Array.from(local.ch).length, 1, text)
    assert.deepEqual(extractGuessChars(local.ch, new Set(known)), local.chars, text)
  }
})
