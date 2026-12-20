import { describe, expect, it } from 'vitest'

import {
  boxesOverlap,
  isOutsideBay,
} from '@/components/spatial/container/containerModel'

import { DRIVERS, SHIPMENTS } from '~/data/logistics'
import { loadRate } from '~/utils/dispatch'
import {
  VEHICLE_BAY,
  parseDimensions,
  planLoad,
  vehicleBayOf,
  vehicleClassOf,
  type LoadPlanInput,
} from '~/utils/loadPlan'

const item = (
  id: string,
  dimensions: string,
  weight: number
): LoadPlanInput => ({ id, label: id, dimensions, weight })

describe('parseDimensions', () => {
  it('LxWxH を 奥行き・横・高さ に当てる', () => {
    expect(parseDimensions('80x60x50')).toEqual({
      width: 60,
      depth: 80,
      height: 50,
    })
  })

  it('× や空白、大文字の X も読む', () => {
    expect(parseDimensions(' 120 × 100 X 90 ')).toEqual({
      width: 100,
      depth: 120,
      height: 90,
    })
  })

  it('読めない・0 以下は null', () => {
    expect(parseDimensions('')).toBeNull()
    expect(parseDimensions('80x60')).toBeNull()
    expect(parseDimensions('80x0x50')).toBeNull()
    expect(parseDimensions('axbxc')).toBeNull()
  })

  it('台帳の寸法はすべて読める', () => {
    for (const s of SHIPMENTS) {
      if (s.dimensions) expect(parseDimensions(s.dimensions)).not.toBeNull()
    }
  })
})

describe('VEHICLE_BAY', () => {
  it('車格ごとの推定内寸', () => {
    expect(VEHICLE_BAY['2t']).toEqual({ width: 160, depth: 310, height: 170 })
    expect(VEHICLE_BAY['4t']).toEqual({ width: 210, depth: 620, height: 220 })
    expect(VEHICLE_BAY['10t']).toEqual({ width: 235, depth: 960, height: 240 })
  })

  it('車両名から車格を読む', () => {
    expect(vehicleClassOf('4tトラック')).toBe('4t')
    expect(vehicleClassOf('10tトラック')).toBe('10t')
    expect(vehicleClassOf('2tバン')).toBe('2t')
    expect(vehicleClassOf('軽バン')).toBeNull()
    expect(vehicleClassOf('3tトラック')).toBeNull()
  })

  it('台帳の車両はすべて荷台が引ける', () => {
    for (const d of DRIVERS) expect(vehicleBayOf(d.vehicle)).not.toBeNull()
  })
})

describe('planLoad', () => {
  const bay = VEHICLE_BAY['2t']

  it('重い順に奥の左から横へ並べる', () => {
    const plan = planLoad(
      [item('light', '50x50x50', 10), item('heavy', '50x50x50', 90)],
      { bay, maxLoadWeight: 2000 }
    )
    expect(plan.placed.map((p) => p.id)).toEqual(['heavy', 'light'])
    expect(plan.placed[0].position).toEqual({ x: 0, y: 0, z: 0 })
    expect(plan.placed[1].position).toEqual({ x: 50, y: 0, z: 0 })
  })

  it('横が埋まれば手前の行へ送る', () => {
    const plan = planLoad(
      [
        item('a', '60x80x50', 30),
        item('b', '60x80x50', 20),
        item('c', '60x80x50', 10),
      ],
      { bay, maxLoadWeight: 2000 }
    )
    // 横 160 に 80 幅が 2 つ。3 つ目は z=60 の行へ
    expect(plan.placed.map((p) => p.position)).toEqual([
      { x: 0, y: 0, z: 0 },
      { x: 80, y: 0, z: 0 },
      { x: 0, y: 0, z: 60 },
    ])
  })

  it('床が埋まれば段の上に積む', () => {
    const inputs = Array.from({ length: 4 }, (_, i) =>
      item(`p${i}`, '310x80x60', 100 - i)
    )
    const plan = planLoad(inputs, { bay, maxLoadWeight: 2000 })
    expect(plan.placed.map((p) => p.position.y)).toEqual([0, 0, 60, 60])
    expect(plan.unplaced).toEqual([])
  })

  it('入らない向きは 90° 回して試す', () => {
    // 伝票どおりだと横 200 で入らない。回せば横 100・奥行き 200
    const plan = planLoad([item('long', '100x200x50', 50)], {
      bay,
      maxLoadWeight: 2000,
    })
    expect(plan.placed[0].size).toEqual({ width: 100, depth: 200, height: 50 })
  })

  it('置いた荷物は重ならず、荷台からはみ出さない', () => {
    const inputs = SHIPMENTS.map((s) => ({
      id: s.id,
      label: s.trackingNo,
      dimensions: s.dimensions,
      weight: s.weight,
    }))
    const tenT = VEHICLE_BAY['10t']
    const plan = planLoad(inputs, { bay: tenT, maxLoadWeight: 100000 })
    for (const p of plan.placed) expect(isOutsideBay(p, tenT)).toBe(false)
    for (let i = 0; i < plan.placed.length; i++) {
      for (let j = i + 1; j < plan.placed.length; j++) {
        expect(boxesOverlap(plan.placed[i], plan.placed[j])).toBe(false)
      }
    }
  })

  it('載らない荷物を理由付きで返す', () => {
    const plan = planLoad(
      [
        item('ok', '50x50x50', 100),
        item('nosize', '', 10),
        item('huge', '400x400x400', 50),
        item('heavy', '50x50x50', 1950),
      ],
      { bay, maxLoadWeight: 2000 }
    )
    expect(plan.placed.map((p) => p.id)).toEqual(['heavy'])
    expect(
      Object.fromEntries(plan.unplaced.map((u) => [u.id, u.reason]))
    ).toEqual({
      ok: 'weight',
      huge: 'too-large',
      nosize: 'size-unknown',
    })
  })

  it('空きが尽きれば space で返す', () => {
    const inputs = Array.from({ length: 3 }, (_, i) =>
      item(`p${i}`, '310x160x170', 10 - i)
    )
    const plan = planLoad(inputs, { bay, maxLoadWeight: 2000 })
    expect(plan.placed).toHaveLength(1)
    expect(plan.unplaced.map((u) => u.reason)).toEqual(['space', 'space'])
  })

  it('同じ入力からは同じ配置（入力の順に依らない）', () => {
    const inputs = [
      item('b', '60x40x40', 20),
      item('a', '60x40x40', 20),
      item('c', '80x60x50', 40),
    ]
    const one = planLoad(inputs, { bay, maxLoadWeight: 2000 })
    const two = planLoad([...inputs].reverse(), { bay, maxLoadWeight: 2000 })
    expect(two).toEqual(one)
    // 同じ重さは id 順
    expect(one.placed.map((p) => p.id)).toEqual(['c', 'a', 'b'])
  })

  it('積載率は dispatch の loadRate と一致する', () => {
    const plan = planLoad([item('a', '50x50x50', 333)], {
      bay,
      maxLoadWeight: 2000,
    })
    expect(plan.weightRate).toBe(
      loadRate({ currentLoadWeight: 333, maxLoadWeight: 2000 })
    )
    // 配車表の積載量（driverLoad）を渡せばそれで計算する
    const withLoad = planLoad([item('a', '50x50x50', 333)], {
      bay,
      maxLoadWeight: 2000,
      loadWeight: 1200,
    })
    expect(withLoad.weightRate).toBe(
      loadRate({ currentLoadWeight: 1200, maxLoadWeight: 2000 })
    )
    // 最大積載量 0 でも NaN にしない
    expect(planLoad([], { bay, maxLoadWeight: 0 }).weightRate).toBe(0)
  })

  it('容積の積載率', () => {
    const plan = planLoad([item('a', '155x80x85', 10)], {
      bay,
      maxLoadWeight: 2000,
    })
    // 155*80*85 / (160*310*170) = 0.125
    expect(plan.volumeRate).toBe(13)
  })
})
