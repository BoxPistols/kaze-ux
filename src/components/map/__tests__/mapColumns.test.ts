import { describe, expect, it } from 'vitest'

import { mapColumn } from '@/themes/mapTokens'

import {
  columnBounds,
  columnFeatures,
  columnHeight,
  columnRing,
  columnStep,
  formatColumnValue,
  type MapColumnItem,
} from '../mapColumns'

const KM_PER_DEG_LAT = (6371 * Math.PI) / 180

describe('columnRing', () => {
  it('閉じた多角形を返す（最初と最後が同じ点）', () => {
    const ring = columnRing([139.7, 35.6])
    expect(ring.length).toBe(25)
    expect(ring[0]).toEqual(ring[ring.length - 1])
  })

  it('既定の半径は mapColumn.footprint.radiusKm', () => {
    const ring = columnRing([139.7, 35.6])
    // 最初の点は真北。緯度の差が半径にあたる
    const dLatKm = (ring[0][1] - 35.6) * KM_PER_DEG_LAT
    expect(dLatKm).toBeCloseTo(mapColumn.footprint.radiusKm, 6)
  })

  it('経度は cos(緯度) で割り戻し、地図の上で円に見える', () => {
    const lat = 60
    const ring = columnRing([0, lat], 10, 4)
    // 4 角形: 北・東・南・西
    const east = ring[1]
    const dLngKm = east[0] * KM_PER_DEG_LAT * Math.cos((lat * Math.PI) / 180)
    expect(dLngKm).toBeCloseTo(10, 6)
  })

  it('3 角形より少なくはしない', () => {
    expect(columnRing([0, 0], 1, 1).length).toBe(4)
  })
})

describe('columnHeight', () => {
  it('台座 + 量 × 1 件あたりの高さ（量に比例）', () => {
    const { baseM, stepM } = mapColumn.footprint
    expect(columnHeight(0)).toBe(baseM)
    expect(columnHeight(3)).toBe(baseM + 3 * stepM)
  })

  it('負の量は 0 とみなし、欠損は null（柱を立てない）', () => {
    expect(columnHeight(-5)).toBe(mapColumn.footprint.baseM)
    expect(columnHeight(undefined)).toBeNull()
    expect(columnHeight(Number.NaN)).toBeNull()
  })
})

describe('columnStep', () => {
  it('小さな量では既定の stepM のまま', () => {
    expect(columnStep([{ value: 3 }, { value: 10 }])).toBe(
      mapColumn.footprint.stepM
    )
  })

  it('大きな量では、いちばん高い柱が上限に収まるよう全体を縮める', () => {
    const step = columnStep([{ value: 600 }, { value: 1200 }], 12)
    expect(1200 * step).toBeCloseTo(12 * mapColumn.footprint.stepM)
    // 比は保つ
    expect((600 * step) / (1200 * step)).toBeCloseTo(0.5)
  })
})

const items: MapColumnItem[] = [
  {
    id: 'tokyo',
    label: '東京',
    value: 12,
    unit: '件',
    position: [139.7, 35.6],
  },
  {
    id: 'osaka',
    label: '大阪',
    value: 4,
    unit: '件',
    position: [135.5, 34.7],
    color: 'var(--kaze-secondary)',
  },
  { id: 'nagoya', label: '名古屋', position: [136.9, 35.2] },
]

describe('columnFeatures', () => {
  it('高さは進み（progress）をかけ、欠損は柱を作らない', () => {
    const half = columnFeatures(items, { progress: 0.5, color: 'primary' })
    expect(half.features.map((f) => f.id)).toEqual(['tokyo', 'osaka'])
    expect(half.features[0].properties.height).toBe(
      (columnHeight(12) as number) * 0.5
    )
    const flat = columnFeatures(items, { progress: 0, color: 'primary' })
    expect(flat.features.every((f) => f.properties.height === 0)).toBe(true)
  })

  it('色は対象の色、無ければ既定の色', () => {
    const fc = columnFeatures(items, { color: 'primary' })
    expect(fc.features[0].properties.color).toBe('primary')
    expect(fc.features[1].properties.color).toBe('var(--kaze-secondary)')
    expect(fc.features[0].geometry.type).toBe('Polygon')
  })
})

describe('columnBounds', () => {
  it('対象がすべて入る範囲。ids で絞れる', () => {
    expect(columnBounds(items)).toEqual([
      [135.5, 34.7],
      [139.7, 35.6],
    ])
    expect(columnBounds(items, ['osaka'])).toEqual([
      [135.5, 34.7],
      [135.5, 34.7],
    ])
    expect(columnBounds([])).toBeNull()
  })
})

describe('formatColumnValue', () => {
  it('数値 + 単位。欠損は「—」', () => {
    expect(formatColumnValue({ value: 1200, unit: '件' })).toBe('1,200件')
    expect(formatColumnValue({})).toBe('—')
  })
})
