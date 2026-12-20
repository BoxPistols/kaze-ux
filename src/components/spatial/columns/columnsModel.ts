/**
 * 行列の柱（compare）のモデル — 純関数
 *
 * 平面のヒートマップ（FlatColumns）・立体（ColumnsScene）・DOM の一覧
 * （SceneObjectList）が同じ値を見るよう、ここで一度だけ組み立てる。
 * three を import しない。
 *
 * - 量は 0〜1 へ正規化し、上限（max）を超える値は上限で止める（clamped）
 * - 0 は台座（薄い板）で描く。null は破線の枠。負の値は高さで表せないので、
 *   立体には出さず表にだけ出して注記を付ける
 */

import type { SpatialItem } from '@/types/spatial'

import type { ColumnsMessages } from './columnsMessages'

/** セルの位置（行・列の添字） */
export interface ColumnsCellRef {
  row: number
  column: number
}

/**
 * セルの種類。
 * - value: 正の値（高さ = 量）
 * - zero: 0（台座）
 * - missing: 値が無い（破線の枠）
 * - negative: 負の値（立体には出さない）
 */
export type ColumnsCellKind = 'value' | 'zero' | 'missing' | 'negative'

export interface ColumnsCell extends ColumnsCellRef {
  id: string
  rowLabel: string
  columnLabel: string
  label: string
  value: number | null
  kind: ColumnsCellKind
  /** 0〜1 に正規化した量（上限で止めた後）。missing・negative は 0 */
  t: number
  /** 上限を超えたので高さを止めたか */
  clamped: boolean
  /** 基準（reference）以上か */
  overReference: boolean
  /** 値の文（書式 + 単位）。missing は「値なし」 */
  text: string
  /** 地面上の位置 [x, z]（1 セル = 1 単位、中心が原点） */
  position: readonly [number, number]
  /** 柱の高さ（ワールド）。zero は台座の厚み、missing・negative は 0 */
  height: number
}

export interface ColumnsModelInput {
  rows: readonly string[]
  columns: readonly string[]
  values: readonly (readonly (number | null)[])[]
  unit: string
  format?: (value: number) => string
  /** 基準の値（基準板の高さ） */
  reference?: number
  /** 高さの上限。省略時は値と基準の最大 */
  max?: number
  messages: ColumnsMessages
}

export interface ColumnsModel {
  cells: readonly ColumnsCell[]
  rowCount: number
  columnCount: number
  /** 正規化に使った上限 */
  max: number
  /** 柱の最大の高さ（ワールド） */
  maxHeight: number
  /** 柱の底面の一辺（ワールド） */
  footprint: number
  /** 基準板の高さ（ワールド）。基準が無ければ null */
  referenceHeight: number | null
  /** シーンの外接半径（ワールド） */
  sceneRadius: number
  items: readonly SpatialItem[]
  summary: string
  /** 負の値があるか（注記を出す） */
  hasNegative: boolean
  hasMissing: boolean
  hasClamped: boolean
}

/** 柱の底面の一辺（セル 1 に対する比）。隙間で隣と分ける */
export const COLUMN_FOOTPRINT = 0.68
/** 0 の台座の厚み（ワールド） */
export const COLUMN_PLATE_HEIGHT = 0.04
/** 最も高い柱の高さ（行列の長辺に対する比）。上下に間延びさせない */
const HEIGHT_RATIO = 0.6
const MIN_MAX_HEIGHT = 1.6
const MAX_MAX_HEIGHT = 4.8

export const columnCellId = ({ row, column }: ColumnsCellRef) =>
  `r${row}-c${column}`

/** id から位置へ。形が違えば null */
export const parseColumnCellId = (id: string): ColumnsCellRef | null => {
  const m = /^r(\d+)-c(\d+)$/.exec(id)
  return m ? { row: Number(m[1]), column: Number(m[2]) } : null
}

const defaultFormat = (value: number) => value.toLocaleString()

/** 柱の高さ（ワールド）の上限を、行列の大きさから決める */
export const columnsMaxHeight = (rowCount: number, columnCount: number) =>
  Math.min(
    MAX_MAX_HEIGHT,
    Math.max(MIN_MAX_HEIGHT, Math.max(rowCount, columnCount) * HEIGHT_RATIO)
  )

const kindOf = (value: number | null | undefined): ColumnsCellKind => {
  if (value === null || value === undefined || !Number.isFinite(value))
    return 'missing'
  if (value < 0) return 'negative'
  if (value === 0) return 'zero'
  return 'value'
}

export const columnsModel = ({
  rows,
  columns,
  values,
  unit,
  format = defaultFormat,
  reference,
  max,
  messages,
}: ColumnsModelInput): ColumnsModel => {
  const rowCount = rows.length
  const columnCount = columns.length
  const valueText = (v: number) => `${format(v)}${unit}`

  // 上限: 指定があればそれ、無ければ正の値と基準の最大
  let observed = 0
  for (const row of values) {
    for (const v of row) {
      if (typeof v === 'number' && Number.isFinite(v) && v > observed)
        observed = v
    }
  }
  if (reference !== undefined && reference > observed) observed = reference
  const scale = max !== undefined && max > 0 ? max : observed > 0 ? observed : 1
  const maxHeight = columnsMaxHeight(rowCount, columnCount)

  const cells: ColumnsCell[] = []
  for (let r = 0; r < rowCount; r++) {
    for (let c = 0; c < columnCount; c++) {
      const raw = values[r]?.[c]
      const kind = kindOf(raw)
      const value = kind === 'missing' ? null : (raw as number)
      const ratio = kind === 'value' ? (value as number) / scale : 0
      const t = Math.min(1, Math.max(0, ratio))
      const height =
        kind === 'value'
          ? Math.max(COLUMN_PLATE_HEIGHT, t * maxHeight)
          : kind === 'zero'
            ? COLUMN_PLATE_HEIGHT
            : 0
      cells.push({
        id: columnCellId({ row: r, column: c }),
        row: r,
        column: c,
        rowLabel: rows[r],
        columnLabel: columns[c],
        label: messages.cellLabel(rows[r], columns[c]),
        value,
        kind,
        t,
        clamped: ratio > 1,
        overReference:
          reference !== undefined && value !== null && value >= reference,
        text: value === null ? messages.missing : valueText(value),
        position: [c - (columnCount - 1) / 2, r - (rowCount - 1) / 2],
        height,
      })
    }
  }

  const items: SpatialItem[] = cells.map((cell) => ({
    id: cell.id,
    label: cell.label,
    value: cell.value ?? undefined,
    unit,
    description:
      cell.kind === 'missing'
        ? messages.missing
        : cell.kind === 'negative'
          ? messages.negativeNote
          : cell.clamped
            ? messages.clamped(valueText(scale))
            : undefined,
    position: cell.position,
    elevation: cell.height,
    group: cell.rowLabel,
  }))

  // 要約: 最大・最小（負の値も含めて比べる。表と同じ値で語る）
  const present = cells.filter((cell) => cell.value !== null)
  const top = present.reduce<ColumnsCell | null>(
    (best, cell) =>
      best === null || (cell.value as number) > (best.value as number)
        ? cell
        : best,
    null
  )
  const bottom = present.reduce<ColumnsCell | null>(
    (best, cell) =>
      best === null || (cell.value as number) < (best.value as number)
        ? cell
        : best,
    null
  )
  const missing = cells.filter((cell) => cell.kind === 'missing').length
  const negative = cells.filter((cell) => cell.kind === 'negative').length
  const summary = messages.summary({
    max: top ? { label: top.label, value: top.text } : null,
    min: bottom ? { label: bottom.label, value: bottom.text } : null,
    count: present.length,
    missing,
    negative,
  })

  const referenceHeight =
    reference !== undefined && reference >= 0
      ? Math.min(1, reference / scale) * maxHeight
      : null

  return {
    cells,
    rowCount,
    columnCount,
    max: scale,
    maxHeight,
    footprint: COLUMN_FOOTPRINT,
    referenceHeight,
    sceneRadius:
      Math.hypot(columnCount / 2 + 0.5, rowCount / 2 + 0.5, maxHeight / 2) +
      0.25,
    items,
    summary,
    hasNegative: negative > 0,
    hasMissing: missing > 0,
    hasClamped: cells.some((cell) => cell.clamped),
  }
}

/** 立体に描くセル（柱と台座）。missing・negative は描かない */
export const drawableCells = (model: ColumnsModel) =>
  model.cells.filter((cell) => cell.kind === 'value' || cell.kind === 'zero')
