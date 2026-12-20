import { describe, expect, it } from 'vitest'

import { SHIPMENTS } from '~/data/logistics'
import {
  HUB_COLUMN_BASE_M,
  HUB_COLUMN_STEP_M,
  hubColumnHeight,
  hubColumnRing,
  hubLoads,
} from '~/utils/hubColumns'
import { isClosed } from '~/utils/shipment'

describe('hubLoads', () => {
  it('閉じていない荷物だけを拠点ごとに数える', () => {
    const loads = hubLoads(SHIPMENTS)
    const open = SHIPMENTS.filter((s) => !isClosed(s))
    const total = [...loads.values()].reduce((a, b) => a + b, 0)
    expect(total).toBe(open.length)
    const hub = open[0].currentHub
    expect(loads.get(hub)).toBe(open.filter((s) => s.currentHub === hub).length)
  })

  it('荷物が無ければ空', () => {
    expect(hubLoads([]).size).toBe(0)
  })
})

describe('hubColumnHeight', () => {
  it('0 件でも台座の高さを残す', () => {
    expect(hubColumnHeight(0)).toBe(HUB_COLUMN_BASE_M)
  })

  it('件数に比例して高くなる', () => {
    expect(hubColumnHeight(3) - hubColumnHeight(1)).toBe(2 * HUB_COLUMN_STEP_M)
  })

  it('負の件数は 0 件として扱う', () => {
    expect(hubColumnHeight(-2)).toBe(HUB_COLUMN_BASE_M)
  })
})

describe('hubColumnRing', () => {
  const hub = { latitude: 35.6762, longitude: 139.6503 }

  it('閉じた六角形を返す', () => {
    const ring = hubColumnRing(hub)
    expect(ring).toHaveLength(7)
    expect(ring[6]).toEqual(ring[0])
  })

  it('拠点を中心に置く', () => {
    const ring = hubColumnRing(hub).slice(0, 6)
    const lng = ring.reduce((a, p) => a + p[0], 0) / 6
    const lat = ring.reduce((a, p) => a + p[1], 0) / 6
    expect(lng).toBeCloseTo(hub.longitude, 6)
    expect(lat).toBeCloseTo(hub.latitude, 6)
  })

  it('緯度に合わせて、経度方向の幅を広く取る', () => {
    // 六角形の向きは DS の columnRing に従うので、頂点ではなく広がりで比べる
    const ring = hubColumnRing(hub, 10)
    const half = (values: number[]) =>
      (Math.max(...values) - Math.min(...values)) / 2
    const dLng = half(ring.map((p) => p[0]))
    const dLat = half(ring.map((p) => p[1]))
    // 東西の広がりは、同じ距離の南北より多くの度数になる（cos(緯度) で割り戻す）
    const lngPerLat = dLng / dLat
    // 尖った向きの六角形は東西の幅が sin(60°) 倍になる。それを戻して比べる
    expect(lngPerLat / Math.sin(Math.PI / 3)).toBeGreaterThan(1)
  })
})
