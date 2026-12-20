import { describe, expect, it } from 'vitest'

import { darkTheme, lightTheme } from '@/themes/theme'

import { createSceneTheme } from '../../core/sceneTheme'
import { columnColor } from '../columnsColor'
import { COLUMNS_MESSAGES } from '../columnsMessages'
import {
  COLUMN_PLATE_HEIGHT,
  columnCellId,
  columnsModel,
  drawableCells,
  parseColumnCellId,
} from '../columnsModel'

const messages = COLUMNS_MESSAGES.ja

const build = (
  values: (number | null)[][],
  extra: { max?: number; reference?: number } = {}
) =>
  columnsModel({
    rows: values.map((_, r) => `R${r}`),
    columns: values[0].map((_, c) => `C${c}`),
    values,
    unit: '件',
    messages,
    ...extra,
  })

describe('columnsModel', () => {
  it('最大で正規化し、高さは量に比例する', () => {
    const model = build([[2, 4, 8]])
    const [a, b, c] = model.cells
    expect(model.max).toBe(8)
    expect(c.t).toBe(1)
    expect(b.height / c.height).toBeCloseTo(0.5)
    expect(a.height / c.height).toBeCloseTo(0.25)
    expect(c.height).toBeCloseTo(model.maxHeight)
  })

  it('上限を超える値は上限で止め、注記する', () => {
    const model = build([[5, 20]], { max: 10 })
    const over = model.cells[1]
    expect(over.clamped).toBe(true)
    expect(over.t).toBe(1)
    expect(over.height).toBeCloseTo(model.maxHeight)
    expect(model.items[1].description).toBe(messages.clamped('10件'))
    expect(model.hasClamped).toBe(true)
  })

  it('0 は台座、null は値なし、負の値は立体に出さない', () => {
    const model = build([[0, null, -3, 6]])
    const [zero, missing, negative, value] = model.cells
    expect(zero.kind).toBe('zero')
    expect(zero.height).toBe(COLUMN_PLATE_HEIGHT)
    expect(missing.kind).toBe('missing')
    expect(missing.height).toBe(0)
    expect(missing.text).toBe(messages.missing)
    expect(negative.kind).toBe('negative')
    expect(negative.height).toBe(0)
    expect(model.items[2].description).toBe(messages.negativeNote)
    expect(model.items[2].value).toBe(-3)
    expect(model.items[1].value).toBeUndefined()
    expect(drawableCells(model).map((c) => c.id)).toEqual([zero.id, value.id])
    expect(model.hasNegative && model.hasMissing).toBe(true)
  })

  it('位置は中心が原点、1 セル = 1 単位', () => {
    const model = build([
      [1, 2, 3],
      [4, 5, 6],
    ])
    expect(model.cells[0].position).toEqual([-1, -0.5])
    expect(model.cells[5].position).toEqual([1, 0.5])
  })

  it('基準は上限の計算に入り、基準以上に印を付ける', () => {
    const model = build([[2, 6]], { reference: 10 })
    expect(model.max).toBe(10)
    expect(model.referenceHeight).toBeCloseTo(model.maxHeight)
    const withLow = build([[2, 6]], { reference: 5 })
    expect(withLow.cells.map((c) => c.overReference)).toEqual([false, true])
  })

  it('値が 1 つも無くても壊れない', () => {
    const model = build([[null, 0]])
    expect(model.max).toBe(1)
    expect(model.summary).toContain('最大は')
    const empty = build([[null]])
    expect(empty.summary).toBe(
      messages.summary({
        max: null,
        min: null,
        count: 0,
        missing: 1,
        negative: 0,
      })
    )
  })

  it('id と位置を相互に変換できる', () => {
    expect(parseColumnCellId(columnCellId({ row: 3, column: 11 }))).toEqual({
      row: 3,
      column: 11,
    })
    expect(parseColumnCellId('x')).toBeNull()
  })

  it('色は sceneTheme のランプから取り、多いほど地から離れる', () => {
    for (const theme of [lightTheme, darkTheme]) {
      const sceneTheme = createSceneTheme(theme.palette)
      const model = build([[1, 100]])
      expect(columnColor(model.cells[0], sceneTheme, 'ramp')).toBe(
        sceneTheme.data.ramp[0]
      )
      expect(columnColor(model.cells[1], sceneTheme, 'ramp')).toBe(
        sceneTheme.data.ramp[sceneTheme.data.ramp.length - 1]
      )
      expect(columnColor(model.cells[1], sceneTheme, 'single')).toBe(
        sceneTheme.data.base
      )
    }
  })
})
