/**
 * 拠点間の OD 行列（発地 × 着地の件数）
 *
 * 配送結果で「どの区間に荷物が集まったか」を比べるための行列。
 * DS の Columns3D にそのまま渡せる形（rows / columns / values）で返す。
 * 同じ拠点どうし（対角）は区間として存在しないので値なし（null）にする
 */
import { hubCity } from './shipment'

import { HUBS, type Shipment } from '~/data/logistics'

export interface OdMatrix {
  /** 行（発地）の拠点コード */
  origins: string[]
  /** 列（着地）の拠点コード */
  destinations: string[]
  /** 行の見出し（地名） */
  rows: string[]
  /** 列の見出し（地名） */
  columns: string[]
  /** values[発地][着地] の件数。同じ拠点どうしは null */
  values: (number | null)[][]
  /** 数えた荷物の件数 */
  total: number
}

export interface OdCell {
  row: number
  column: number
}

/** 拠点の並び。台帳（HUBS）の順にし、台帳に無いコードは末尾にコード順で足す */
const hubOrder = (codes: ReadonlySet<string>): string[] => {
  const known = HUBS.map((h) => h.code).filter((c) => codes.has(c))
  const unknown = [...codes]
    .filter((c) => !HUBS.some((h) => h.code === c))
    .sort()
  return [...known, ...unknown]
}

/**
 * 荷物から OD 行列を作る。
 * 行・列には実際に使われた拠点だけを出す（全拠点を並べると空の行が目を散らす）
 */
export const odMatrix = (shipments: readonly Shipment[]): OdMatrix => {
  const origins = hubOrder(new Set(shipments.map((s) => s.originHub)))
  const destinations = hubOrder(new Set(shipments.map((s) => s.destinationHub)))
  const rowOf = new Map(origins.map((c, i) => [c, i]))
  const columnOf = new Map(destinations.map((c, i) => [c, i]))

  const values: (number | null)[][] = origins.map((o) =>
    destinations.map((d) => (o === d ? null : 0))
  )
  let total = 0
  for (const s of shipments) {
    const r = rowOf.get(s.originHub)
    const c = columnOf.get(s.destinationHub)
    if (r === undefined || c === undefined) continue
    const current = values[r][c]
    // 発地と着地が同じ荷物は区間として数えない（入力の不備）
    if (current === null) continue
    values[r][c] = current + 1
    total += 1
  }

  return {
    origins,
    destinations,
    rows: origins.map(hubCity),
    columns: destinations.map(hubCity),
    values,
    total,
  }
}

/** 選んだセル（区間）に当たる荷物。セルが無ければ全件 */
export const shipmentsInCell = <T extends Shipment>(
  shipments: readonly T[],
  matrix: Pick<OdMatrix, 'origins' | 'destinations'>,
  cell: OdCell | null
): T[] => {
  if (!cell) return [...shipments]
  const origin = matrix.origins[cell.row]
  const destination = matrix.destinations[cell.column]
  if (origin === undefined || destination === undefined) return []
  return shipments.filter(
    (s) => s.originHub === origin && s.destinationHub === destination
  )
}

/** 「東京 → 名古屋」。選んだ区間の見出しに使う */
export const odCellLabel = (
  matrix: Pick<OdMatrix, 'rows' | 'columns'>,
  cell: OdCell
): string =>
  `${matrix.rows[cell.row] ?? '?'} → ${matrix.columns[cell.column] ?? '?'}`
