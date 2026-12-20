import { describe, expect, it } from 'vitest'

import { CONTAINER_MESSAGES } from '../containerMessages'
import {
  boxesOverlap,
  clampToBay,
  containerModel,
  fromWorldCorner,
  isOutsideBay,
  loadRateOf,
  resolveContainerItems,
  resolveContainerMove,
  snapCm,
  snapPosition,
  toWorldBox,
  toWorldCorner,
} from '../containerModel'

import type { ContainerBay, ContainerItem } from '../containerTypes'

const bay: ContainerBay = { width: 200, depth: 100, height: 100 }
const box = (
  id: string,
  x: number,
  z: number,
  y = 0,
  size = { width: 50, depth: 50, height: 50 }
): ContainerItem => ({ id, label: id, size, position: { x, y, z } })

const m = CONTAINER_MESSAGES.ja

describe('格子への吸着', () => {
  it('10cm の格子へ丸める', () => {
    expect(snapCm(14)).toBe(10)
    expect(snapCm(15)).toBe(20)
    expect(snapCm(-4)).toBe(0)
    expect(Object.is(snapCm(-4), -0)).toBe(false)
    expect(snapPosition({ x: 23, y: 7, z: 96 })).toEqual({
      x: 20,
      y: 10,
      z: 100,
    })
  })

  it('格子を変えられる（1 なら cm 単位）', () => {
    expect(snapCm(13.4, 1)).toBe(13)
    expect(snapCm(13, 5)).toBe(15)
  })
})

describe('重なりとはみ出し', () => {
  it('面で接するだけなら重ならない', () => {
    expect(boxesOverlap(box('a', 0, 0), box('b', 50, 0))).toBe(false)
    expect(boxesOverlap(box('a', 0, 0), box('b', 0, 0, 50))).toBe(false)
    expect(boxesOverlap(box('a', 0, 0), box('b', 40, 10))).toBe(true)
  })

  it('荷台の外へ出たらはみ出し', () => {
    expect(isOutsideBay(box('a', 0, 0), bay)).toBe(false)
    expect(isOutsideBay(box('a', 160, 0), bay)).toBe(true)
    expect(isOutsideBay(box('a', 0, 60), bay)).toBe(true)
    expect(isOutsideBay(box('a', 0, 0, 60), bay)).toBe(true)
    expect(isOutsideBay(box('a', -10, 0), bay)).toBe(true)
  })

  it('状態ははみ出しを重なりより先に示し、overflow の指定も含める', () => {
    const resolved = resolveContainerItems(
      [
        box('a', 0, 0),
        box('b', 40, 0),
        box('c', 180, 0),
        { ...box('d', 100, 50), overflow: true },
      ],
      bay
    )
    expect(resolved.map((i) => i.status)).toEqual([
      'overlap',
      'overlap',
      'overflow',
      'overflow',
    ])
    expect(resolved[0].overlapsWith).toEqual(['b'])
  })

  it('荷台の中へ収める', () => {
    expect(
      clampToBay({ x: 190, y: -20, z: 80 }, box('a', 0, 0).size, bay)
    ).toEqual({ x: 150, y: 0, z: 50 })
  })
})

describe('積載率', () => {
  it('荷台の中の荷物の容積の割合（重なりは二重に数えない）', () => {
    const quarter = resolveContainerItems(
      [box('a', 0, 0), box('b', 50, 0)],
      bay
    )
    // 50^3 × 2 / (200 × 100 × 100)
    expect(loadRateOf(quarter, bay)).toBeCloseTo(0.125)
    const overlapped = resolveContainerItems(
      [box('a', 0, 0), box('b', 0, 0)],
      bay
    )
    expect(loadRateOf(overlapped, bay)).toBeCloseTo(0.0625)
    // はみ出した荷物は数えない
    const outside = resolveContainerItems([box('a', 180, 0)], bay)
    expect(loadRateOf(outside, bay)).toBe(0)
  })
})

describe('containerModel', () => {
  const model = containerModel({
    bay,
    items: [
      { ...box('a', 0, 0), weightKg: 12 },
      { ...box('b', 40, 0), weightKg: 8 },
      box('c', 180, 50),
    ],
    messages: m,
  })

  it('要約に積載率・個数・重さ・重なり・はみ出しを入れる', () => {
    expect(model.summary).toBe(
      '積載率 11%（容積）。3 個、重さ 20kg。確認が必要です（重なり 2 個、はみ出し 1 個）'
    )
    expect(model.overlapCount).toBe(2)
    expect(model.overflowCount).toBe(1)
    expect(model.totalWeightKg).toBe(20)
  })

  it('SpatialItem に寸法・位置・状態の文と重さを持たせる', () => {
    const [a, , c] = model.spatialItems
    expect(a.description).toBe(
      '50×50×50cm／横 0・奥 0・高さ 0cm／重なり（bと重なる）'
    )
    expect(a.value).toBe(12)
    expect(a.unit).toBe('kg')
    expect(c.description).toContain('はみ出し')
    expect(c.value).toBeUndefined()
    // 荷台の中心が原点（1 単位 = 1m）
    expect(a.position).toEqual([-0.75, -0.25])
  })

  it('問題が無ければそう書く', () => {
    const ok = containerModel({ bay, items: [box('a', 0, 0)], messages: m })
    expect(ok.summary).toContain('重なりとはみ出しはありません')
    expect(
      containerModel({
        bay,
        items: [box('a', 0, 0)],
        messages: CONTAINER_MESSAGES.en,
      }).summary
    ).toContain('No overlaps or overflow')
  })

  it('外接半径は荷台とはみ出した荷物を含む', () => {
    const inside = containerModel({ bay, items: [], messages: m })
    expect(model.sceneRadius).toBeGreaterThan(inside.sceneRadius)
  })
})

describe('立体の座標', () => {
  it('角の座標は cm と行き来できる', () => {
    const position = { x: 30, y: 20, z: 70 }
    expect(fromWorldCorner(toWorldCorner(position, bay), bay)).toEqual(position)
    expect(toWorldBox(box('a', 0, 0), bay)).toEqual({
      center: [-0.75, 0.25, -0.25],
      size: [0.5, 0.5, 0.5],
    })
  })
})

describe('resolveContainerMove', () => {
  const items = [box('a', 0, 0), box('b', 100, 0)]

  it('吸着して荷台へ収め、空いていれば確定できる', () => {
    expect(
      resolveContainerMove(items[0], { x: 43, y: 0, z: 74 }, items, bay)
    ).toEqual({ ok: true, position: { x: 40, y: 0, z: 50 } })
  })

  it('他の荷物と重なるなら確定できない', () => {
    const result = resolveContainerMove(
      items[0],
      { x: 90, y: 0, z: 0 },
      items,
      bay
    )
    expect(result.ok).toBe(false)
  })

  it('上に積むのは重ならない', () => {
    expect(
      resolveContainerMove(items[0], { x: 100, y: 50, z: 0 }, items, bay).ok
    ).toBe(true)
  })
})
