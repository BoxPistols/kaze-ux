import { describe, expect, it } from 'vitest'

import {
  JOURNEY_PATH,
  JOURNEY_POINTS,
  JOURNEY_VIEW,
  JOURNEY_WORLD_RADIUS,
  ROAD_OUTLINE,
  depthScale,
  journeyPoint,
  journeyWorldPoint,
  journeyWorldSegment,
  remainingPath,
  traveledPath,
} from '../journeyPath'

const dist = (a: { x: number; y: number }, b: { x: number; y: number }) =>
  Math.hypot(a.x - b.x, a.y - b.y)

describe('道のりの曲線', () => {
  it('両端は発地と届け先に一致する', () => {
    expect(journeyPoint(0)).toEqual(JOURNEY_POINTS[0])
    expect(journeyPoint(1)).toEqual(JOURNEY_POINTS[JOURNEY_POINTS.length - 1])
  })

  it('範囲の外は端に丸める', () => {
    expect(journeyPoint(-1)).toEqual(journeyPoint(0))
    expect(journeyPoint(2)).toEqual(journeyPoint(1))
  })

  it('同じ割合だけ進めば、同じ長さだけ進む', () => {
    // 折れ線に沿った長さで測るので、弦の長さはほぼ等しくなる
    const steps = Array.from({ length: 11 }, (_, i) => journeyPoint(i / 10))
    const chords = steps.slice(1).map((p, i) => dist(steps[i], p))
    const max = Math.max(...chords)
    const min = Math.min(...chords)
    expect(max / min).toBeLessThan(1.1)
  })

  it('図の枠からはみ出さない', () => {
    for (const p of JOURNEY_POINTS) {
      expect(p.x).toBeGreaterThan(0)
      expect(p.x).toBeLessThan(JOURNEY_VIEW.width)
      expect(p.y).toBeGreaterThan(0)
      expect(p.y).toBeLessThan(JOURNEY_VIEW.height)
    }
  })
})

describe('進んだ道', () => {
  it('進んでいなければ線を引かない', () => {
    expect(traveledPath(0)).toBe('')
  })

  it('着いたら道の全体と同じになる', () => {
    expect(traveledPath(1)).toBe(JOURNEY_PATH)
  })

  it('途中なら車の位置で終わる', () => {
    const p = journeyPoint(0.5)
    expect(
      traveledPath(0.5).endsWith(`L${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    ).toBe(true)
  })
})

describe('奥行き', () => {
  it('手前（届け先）ほど大きい', () => {
    expect(depthScale(journeyPoint(1))).toBeGreaterThan(
      depthScale(journeyPoint(0))
    )
  })

  it('道の面は閉じた形で、手前ほど幅が広い', () => {
    expect(ROAD_OUTLINE.startsWith('M')).toBe(true)
    expect(ROAD_OUTLINE.endsWith('Z')).toBe(true)
    // 左右の縁の点。前半が左の縁、後半が右の縁（逆順）
    const pts = [...ROAD_OUTLINE.matchAll(/[ML]([\d.]+) ([\d.]+)/g)].map(
      (m) => ({ x: Number(m[1]), y: Number(m[2]) })
    )
    expect(pts).toHaveLength(JOURNEY_POINTS.length * 2)
    const widthAtStart = dist(pts[0], pts[pts.length - 1])
    const mid = pts.length / 2
    const widthAtGoal = dist(pts[mid - 1], pts[mid])
    expect(widthAtGoal).toBeGreaterThan(widthAtStart * 1.3)
  })
})

// 以下は DS へ移したときに足したもの（残りの道・立体への写し）
describe('残りの道', () => {
  it('着いたら線を引かず、出発前は道の全体', () => {
    expect(remainingPath(1)).toBe('')
    expect(remainingPath(0)).toBe(JOURNEY_PATH)
  })

  it('途中なら車の位置から始まる', () => {
    const p = journeyPoint(0.4)
    expect(
      remainingPath(0.4).startsWith(`M${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    ).toBe(true)
  })
})

describe('立体への写し', () => {
  it('上（発地）が奥（-z）、下（届け先）が手前（+z）になる', () => {
    const [, zStart] = journeyWorldPoint(journeyPoint(0))
    const [, zGoal] = journeyWorldPoint(journeyPoint(1))
    expect(zStart).toBeLessThan(zGoal)
  })

  it('道の点はすべて外接半径の内にある', () => {
    for (const p of JOURNEY_POINTS) {
      const [x, z] = journeyWorldPoint(p)
      expect(Math.hypot(x, z)).toBeLessThanOrEqual(JOURNEY_WORLD_RADIUS)
    }
  })

  it('区間は両端の点で始まり終わる。長さ 0 なら空', () => {
    const seg = journeyWorldSegment(0.2, 0.6)
    expect(seg[0]).toEqual(journeyWorldPoint(journeyPoint(0.2)))
    expect(seg[seg.length - 1]).toEqual(journeyWorldPoint(journeyPoint(0.6)))
    expect(journeyWorldSegment(0.5, 0.5)).toEqual([])
  })
})
