import { describe, expect, it } from 'vitest'

import { HUBS, SHIPMENTS, type Shipment } from '~/data/logistics'
import { odCellLabel, odMatrix, shipmentsInCell } from '~/utils/odMatrix'
import { hubCity } from '~/utils/shipment'

const leg = (id: string, originHub: string, destinationHub: string) =>
  ({ ...SHIPMENTS[0], id, originHub, destinationHub }) as Shipment

describe('odMatrix', () => {
  it('発地 × 着地 の件数を数える', () => {
    const m = odMatrix([
      leg('1', 'TKY-C', 'NGY-C'),
      leg('2', 'TKY-C', 'NGY-C'),
      leg('3', 'TKY-C', 'YKH-W'),
      leg('4', 'YKH-W', 'TKY-C'),
    ])
    expect(m.origins).toEqual(['TKY-C', 'YKH-W'])
    // 列は台帳（HUBS）の順
    const order = HUBS.map((h) => h.code)
    expect(m.destinations).toEqual(
      ['TKY-C', 'YKH-W', 'NGY-C'].sort(
        (a, b) => order.indexOf(a) - order.indexOf(b)
      )
    )
    const at = (o: string, d: string) =>
      m.values[m.origins.indexOf(o)][m.destinations.indexOf(d)]
    expect(at('TKY-C', 'NGY-C')).toBe(2)
    expect(at('TKY-C', 'YKH-W')).toBe(1)
    expect(at('YKH-W', 'TKY-C')).toBe(1)
    expect(at('YKH-W', 'NGY-C')).toBe(0)
    expect(m.total).toBe(4)
  })

  it('同じ拠点どうしは値なし（null）で、数えない', () => {
    const m = odMatrix([
      leg('1', 'TKY-C', 'YKH-W'),
      leg('2', 'YKH-W', 'TKY-C'),
      leg('3', 'TKY-C', 'TKY-C'),
    ])
    const r = m.origins.indexOf('TKY-C')
    const c = m.destinations.indexOf('TKY-C')
    expect(m.values[r][c]).toBeNull()
    expect(m.total).toBe(2)
  })

  it('見出しは地名', () => {
    const m = odMatrix([leg('1', 'TKY-C', 'NGY-C')])
    expect(m.rows).toEqual([hubCity('TKY-C')])
    expect(m.columns).toEqual([hubCity('NGY-C')])
  })

  it('台帳の荷物で、合計が区間を持つ荷物の数と一致する', () => {
    const m = odMatrix(SHIPMENTS)
    const sum = m.values.flat().reduce<number>((acc, v) => acc + (v ?? 0), 0)
    expect(sum).toBe(m.total)
    expect(m.total).toBe(
      SHIPMENTS.filter((s) => s.originHub !== s.destinationHub).length
    )
    expect(m.values).toHaveLength(m.rows.length)
    for (const row of m.values) expect(row).toHaveLength(m.columns.length)
  })

  it('空の一覧は空の行列', () => {
    expect(odMatrix([])).toEqual({
      origins: [],
      destinations: [],
      rows: [],
      columns: [],
      values: [],
      total: 0,
    })
  })
})

describe('shipmentsInCell', () => {
  const list = [
    leg('1', 'TKY-C', 'NGY-C'),
    leg('2', 'TKY-C', 'YKH-W'),
    leg('3', 'TKY-C', 'NGY-C'),
  ]
  const m = odMatrix(list)

  it('選んだ区間の荷物だけを返す', () => {
    const cell = {
      row: m.origins.indexOf('TKY-C'),
      column: m.destinations.indexOf('NGY-C'),
    }
    expect(shipmentsInCell(list, m, cell).map((s) => s.id)).toEqual(['1', '3'])
    expect(odCellLabel(m, cell)).toBe(
      `${hubCity('TKY-C')} → ${hubCity('NGY-C')}`
    )
  })

  it('選んでいなければ全件、範囲外は空', () => {
    expect(shipmentsInCell(list, m, null)).toHaveLength(3)
    expect(shipmentsInCell(list, m, { row: 9, column: 0 })).toEqual([])
  })
})
