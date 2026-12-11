import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fitCount, measureLayout, toDisplayRows, wrapCells } from '../src/lib/board-layout.ts'

const h = { t: 'h' as const }

test('wrapCells 按每行格数折行，空行保留一行', () => {
  assert.deepEqual(wrapCells([h, h, h, h, h], 2), [[h, h], [h, h], [h]])
  assert.deepEqual(wrapCells([], 4), [[]])
  assert.deepEqual(wrapCells([h, h], NaN), [[h, h]])
  assert.deepEqual(wrapCells([h, h], Infinity), [[h, h]])
})

test('toDisplayRows 给每行稳定的 key 和角色', () => {
  const rows = toDisplayRows([{ role: 'title', cells: [h, h, h] }, { role: 'lyric', cells: [h] }], 2)
  assert.deepEqual(rows.map((row) => row.key), ['0-0', '0-1', '1-0'])
  assert.deepEqual(rows.map((row) => row.role), ['title', 'title', 'lyric'])
})

test('fitCount 计算能完整放下的个数', () => {
  assert.equal(fitCount(100, 16, 2), 5)
  assert.equal(fitCount(0, 16, 2), 0)
})

test('measureLayout 用实测的一行高度换算缩放后再算', () => {
  // 设计稿格子 16、间距 2、行距 3；设备上一行实测 20（缩放 1.25）→ 设计宽 240、设计高 92
  // 每行格数 ⌊(240+2)/18⌋=13；行数 ⌊(92+3)/19⌋=5
  assert.deepEqual(measureLayout({ width: 300, height: 115 }, { height: 20 }), { perRow: 13, rows: 5 })
  assert.equal(measureLayout({ width: 300, height: 115 }, { height: 0 }), null)
  // 窗口高度不够放一行 → 行数为 0
  assert.equal(measureLayout({ width: 300, height: 10 }, { height: 20 }), null)
})
