import { describe, expect, it, vi } from 'vitest'

import { spatialHit, spatialLabel } from '@/themes/spatialTokens'

import { gridVertices } from '../GroundGrid'
import { resolveHit } from '../HitProxy'
import {
  estimateLabelWidth,
  haloShadow,
  layoutLabels,
  type ProjectedLabel,
} from '../Label3D'
import {
  createInvalidateThrottle,
  type ThrottleClock,
} from '../useThrottledInvalidate'
import { runSceneTween } from '../useSceneTween'

describe('resolveHit', () => {
  it('候補が無ければ none、1 つなら single', () => {
    expect(resolveHit([])).toEqual({ kind: 'none' })
    expect(resolveHit([{ id: 'a', distancePx: 3 }])).toEqual({
      kind: 'single',
      id: 'a',
    })
  })

  it('最も近い候補から 8px 以内に別の候補があれば曖昧（近い順）', () => {
    const result = resolveHit([
      { id: 'b', distancePx: 9 },
      { id: 'a', distancePx: 2 },
      { id: 'c', distancePx: 30 },
    ])
    expect(result).toEqual({ kind: 'ambiguous', ids: ['a', 'b'] })
    expect(spatialHit.disambiguateGap).toBe(8)
  })

  it('離れていれば最も近いものを選ぶ。同じ id は 1 つに数える', () => {
    expect(
      resolveHit([
        { id: 'a', distancePx: 2 },
        { id: 'a', distancePx: 4 },
        { id: 'b', distancePx: 20 },
      ])
    ).toEqual({ kind: 'single', id: 'a' })
  })
})

const box = (
  id: string,
  x: number,
  priority = 0,
  inFront = true
): ProjectedLabel => ({
  id,
  x,
  y: 100,
  width: 40,
  height: 16,
  priority,
  inFront,
})

describe('layoutLabels', () => {
  it('重なる名札は優先度の低い方を点に畳む（消さない）', () => {
    const layout = layoutLabels([box('low', 100, 0), box('high', 110, 5)])
    expect([...layout.shown]).toEqual(['high'])
    expect([...layout.collapsed]).toEqual(['low'])
  })

  it('maxLabels を超えた分も点に畳む', () => {
    const boxes = Array.from({ length: 5 }, (_, i) => box(`l${i}`, i * 100, i))
    const layout = layoutLabels(boxes, 3)
    expect(layout.shown.size).toBe(3)
    expect(layout.collapsed.size).toBe(2)
    // 優先度の高い順に残る
    expect(layout.shown.has('l4')).toBe(true)
    expect(layout.shown.has('l0')).toBe(false)
  })

  it('カメラの後ろのものは出さない', () => {
    const layout = layoutLabels([box('back', 100, 0, false)])
    expect(layout.shown.size + layout.collapsed.size).toBe(0)
  })

  it('既定の上限はトークン', () => {
    const boxes = Array.from({ length: 80 }, (_, i) => box(`l${i}`, i * 100))
    expect(layoutLabels(boxes).shown.size).toBe(spatialLabel.maxLabels)
  })

  it('全角は 1em、半角は 0.6em で幅を見積もる', () => {
    expect(estimateLabelWidth('東京', 12)).toBe(24)
    expect(estimateLabelWidth('ab', 10)).toBeCloseTo(12)
  })

  it('縁取りは 8 方向', () => {
    expect(haloShadow('#fff', 2).split(', ')).toHaveLength(8)
  })
})

describe('createInvalidateThrottle', () => {
  const fakeClock = () => {
    let now = 0
    const timers: Array<{ at: number; fn: () => void }> = []
    const clock: ThrottleClock = {
      now: () => now,
      setTimeout: (fn, ms) => {
        const t = { at: now + ms, fn }
        timers.push(t)
        return t
      },
      clearTimeout: (handle) => {
        const i = timers.indexOf(handle as (typeof timers)[number])
        if (i >= 0) timers.splice(i, 1)
      },
    }
    const advance = (ms: number) => {
      now += ms
      for (const t of [...timers]) {
        if (t.at <= now) {
          timers.splice(timers.indexOf(t), 1)
          t.fn()
        }
      }
    }
    return { clock, advance }
  }

  it('30fps に間引き、間隔の中の要求は 1 回にまとめる（最後の要求は捨てない）', () => {
    const { clock, advance } = fakeClock()
    const invalidate = vi.fn()
    const throttle = createInvalidateThrottle(invalidate, 30, clock)
    throttle.request()
    expect(invalidate).toHaveBeenCalledTimes(1)
    throttle.request()
    throttle.request()
    expect(invalidate).toHaveBeenCalledTimes(1)
    advance(34)
    expect(invalidate).toHaveBeenCalledTimes(2)
  })

  it('cancel で予約を取り消す', () => {
    const { clock, advance } = fakeClock()
    const invalidate = vi.fn()
    const throttle = createInvalidateThrottle(invalidate, 30, clock)
    throttle.request()
    throttle.request()
    throttle.cancel()
    advance(100)
    expect(invalidate).toHaveBeenCalledTimes(1)
  })
})

describe('runSceneTween', () => {
  it('時間 0（reduced motion）なら補間せずに結果を渡して終える', () => {
    const onUpdate = vi.fn()
    const onComplete = vi.fn()
    runSceneTween({ from: 0, to: 10, durationMs: 0, onUpdate, onComplete })
    expect(onUpdate).toHaveBeenCalledTimes(1)
    expect(onUpdate).toHaveBeenCalledWith(10)
    expect(onComplete).toHaveBeenCalledTimes(1)
  })

  it('時間があれば補間して終わりに to へ着く', async () => {
    const values: number[] = []
    await new Promise<void>((resolve) =>
      runSceneTween({
        from: 0,
        to: 1,
        durationMs: 40,
        onUpdate: (v) => values.push(v),
        onComplete: resolve,
      })
    )
    expect(values[values.length - 1]).toBeCloseTo(1)
  })
})

describe('gridVertices', () => {
  it('分割数 + 1 本ずつ、縦横の線を作る', () => {
    // 1 本 = 2 頂点 × 3 成分、縦横で 2 本
    expect(gridVertices(10, 4)).toHaveLength((4 + 1) * 2 * 2 * 3)
  })
})
