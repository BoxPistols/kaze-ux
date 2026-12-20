import { describe, expect, it } from 'vitest'

import { kazeTokens } from '../kazeTokens'
import {
  mapCamera,
  mapCameraOf,
  mapColumn,
  mapDuration,
  mapGround,
  mapGroundOf,
  mapHillshadeShadow,
  mapMarker,
  mapMotion,
  mapRoute,
  mapRouteDashFrames,
  mapZoom,
} from '../mapTokens'
import { spatialDuration } from '../spatialTokens'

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

  it('spatialTokens へ寄せても、書き出し名と値は変わっていない', () => {
    // tokens.json と既存の利用側（Map3D・sky-kaze）の互換のために固定する
    expect(mapCamera).toEqual({
      flat: { pitch: 0, bearing: 0 },
      tilted: { pitch: 55, bearing: -12 },
    })
    expect(mapZoom).toEqual({ region: 7, focus: 8, min: 2.5 })
    expect(mapMotion).toEqual({
      focus: 800,
      tilt: 900,
      follow: 400,
      rise: 700,
      dashFrame: 60,
    })
    expect(mapMarker).toEqual({
      size: 44,
      stackGap: 40,
      ring: 14,
      stroke: { normal: 2.5, selected: 3.5 },
      pulse: { from: 16, to: 22, duration: 1200 },
      placeHeight: 24,
      declutterGap: 4,
      labelFontSize: 12,
    })
    expect(mapColumn.opacity).toBe(0.82)
    expect(mapGround).toEqual({ light: '#EEF1F4', dark: '#1A1F2B' })
  })

  it('mapDuration は spatialDuration の別名（地図だけの dashFrame も扱う）', () => {
    for (const kind of ['focus', 'tilt', 'follow', 'rise'] as const) {
      for (const reduced of [true, false]) {
        expect(mapDuration(kind, reduced)).toBe(spatialDuration(kind, reduced))
      }
    }
    expect(mapDuration('dashFrame', false)).toBe(mapMotion.dashFrame)
    expect(mapDuration('dashFrame', true)).toBe(0)
  })

  it('柱の足元は sky-kaze の値（半径 6km・台座 3000m・1 件 9000m）', () => {
    expect(mapColumn.footprint).toEqual({
      radiusKm: 6,
      baseM: 3000,
      stepM: 9000,
    })
  })

  it('mapGroundOf は mode に合わせた地と起伏の陰の色を返す', () => {
    expect(mapGroundOf('light')).toEqual({
      ground: mapGround.light,
      hillshadeShadow: mapHillshadeShadow.light,
    })
    // 以前 Map3D に直書きされていた値（ライト）を引き継ぐ
    expect(mapGroundOf('light').hillshadeShadow).toBe('#473B24')
    expect(mapGroundOf('dark')).toEqual({
      ground: mapGround.dark,
      hillshadeShadow: kazeTokens.color.sumi,
    })
  })
})
