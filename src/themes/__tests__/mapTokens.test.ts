import { describe, expect, it } from 'vitest'

import {
  mapCamera,
  mapCameraOf,
  mapDuration,
  mapMarker,
  mapMotion,
  mapRoute,
  mapRouteDashFrames,
} from '../mapTokens'

describe('mapTokens', () => {
  it('既定の視点は真上で、立体は MapLibre の上限（60°）を超えない', () => {
    expect(mapCameraOf(false)).toEqual({ pitch: 0, bearing: 0 })
    expect(mapCameraOf(true)).toBe(mapCamera.tilted)
    expect(mapCamera.tilted.pitch).toBeGreaterThan(0)
    expect(mapCamera.tilted.pitch).toBeLessThanOrEqual(60)
  })

  it('視点の移動は 1 秒未満に収める', () => {
    expect(mapMotion.focus).toBeLessThan(1000)
    expect(mapMotion.tilt).toBeLessThan(1000)
    expect(mapMotion.follow).toBeLessThan(mapMotion.focus)
  })

  it('動きを減らす設定では移動を省く', () => {
    expect(mapDuration('tilt', true)).toBe(0)
    expect(mapDuration('focus', true)).toBe(0)
    expect(mapDuration('tilt', false)).toBe(mapMotion.tilt)
  })

  it('進んだ区間は、残りの区間より太く濃い', () => {
    expect(mapRoute.traveled.width).toBeGreaterThan(mapRoute.remaining.width)
    expect(mapRoute.traveled.opacity).toBeGreaterThan(
      mapRoute.remaining.opacity
    )
    expect(mapRoute.glow.width).toBeGreaterThan(mapRoute.traveled.width)
  })

  it('破線の各コマは同じ周期で、流しても線の密度が変わらない', () => {
    const period = (frame: number[]) => frame.reduce((a, b) => a + b, 0)
    const first = period(mapRouteDashFrames[0])
    for (const frame of mapRouteDashFrames) {
      expect(period(frame)).toBe(first)
    }
  })

  it('マーカーは指で押せる大きさで、重なりの間隔はそれより狭い', () => {
    expect(mapMarker.size).toBeGreaterThanOrEqual(44)
    expect(mapMarker.stackGap).toBeLessThan(mapMarker.size)
  })
})
