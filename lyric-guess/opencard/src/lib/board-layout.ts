import type { BoardLine, Cell } from '../../card-data/types'

/** 设计稿尺寸（px，与 index.css 一致）。运行时 px 会按屏宽缩放，所以行数要用实测行高换算。 */
export const LYRIC_CELL_PX = 16
export const LYRIC_GAP_PX = 2
export const LYRIC_ROW_GAP_PX = 3
export const FALLBACK_PER_ROW = 16
export const FALLBACK_ROWS = 3

export interface DisplayRow {
  key: string
  role: BoardLine['role']
  cells: Cell[]
}

export function wrapCells(cells: Cell[], perRow: number): Cell[][] {
  const size = Math.max(1, Math.floor(Number.isFinite(perRow) ? perRow : FALLBACK_PER_ROW))
  if (cells.length === 0) return [[]]
  const rows: Cell[][] = []
  for (let i = 0; i < cells.length; i += size) rows.push(cells.slice(i, i + size))
  return rows
}

export function toDisplayRows(lines: BoardLine[], perRow: number): DisplayRow[] {
  const rows: DisplayRow[] = []
  lines.forEach((line, lineIndex) => {
    wrapCells(line.cells, perRow).forEach((cells, rowIndex) => {
      rows.push({ key: `${lineIndex}-${rowIndex}`, role: line.role, cells })
    })
  })
  return rows
}

export function fitCount(available: number, item: number, gap: number): number {
  if (!(available > 0) || !(item > 0)) return 0
  return Math.max(0, Math.floor((available + gap) / (item + gap)))
}

/** windowRect 为歌词窗口实测尺寸，rowRect 为第一行歌词实测尺寸（行高 = 格子高）。 */
export function measureLayout(
  windowRect: { width: number; height: number },
  rowRect: { height: number },
): { perRow: number; rows: number } | null {
  if (!(rowRect.height > 0)) return null
  const scale = rowRect.height / LYRIC_CELL_PX
  const perRow = fitCount(windowRect.width / scale, LYRIC_CELL_PX, LYRIC_GAP_PX)
  const rows = fitCount(windowRect.height / scale, LYRIC_CELL_PX, LYRIC_ROW_GAP_PX)
  return perRow > 0 && rows > 0 ? { perRow, rows } : null
}
