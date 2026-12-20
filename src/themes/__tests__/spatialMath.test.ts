import { describe, expect, it } from 'vitest'

import { kazeTokens } from '../kazeTokens'
import { mapZoom } from '../mapTokens'
import {
  cameraLimitsOf,
  cameraReducer,
  cameraTransitionMs,
  clampCamera,
  compassPoint,
  cssEasingFn,
  cubicBezierFn,
  defaultViewOf,
  fitDistance,
  isAtHome,
  lightDirection,
  normalizeBearing,
  projectedHitRadius,
  resolveSpatialLighting,
  shortestBearingDelta,
  snapBearing,
  transitionPlan,
  traversalOrder,
} from '../spatialMath'
import { spatialCamera, spatialMotion } from '../spatialTokens'

import type { CameraReducerState } from '../spatialMath'
import type { CameraState, SpatialItem } from '../../types/spatial'

const cam = (pitch: number, bearing: number, zoom = 7): CameraState => ({
  pitch,
  bearing,
  zoom,
  center: [0, 0],
})

describe('角度', () => {
  it('normalizeBearing は (-180, 180] に収める', () => {
    expect(normalizeBearing(0)).toBe(0)
    expect(normalizeBearing(190)).toBe(-170)
    expect(normalizeBearing(-190)).toBe(170)
    expect(normalizeBearing(180)).toBe(180)
    expect(normalizeBearing(-180)).toBe(180)
    expect(normalizeBearing(720 + 45)).toBe(45)
  })

  it('shortestBearingDelta は近い方へ回る', () => {
    expect(shortestBearingDelta(170, -170)).toBe(20)
    expect(shortestBearingDelta(-170, 170)).toBe(-20)
    expect(shortestBearingDelta(0, 90)).toBe(90)
  })

  it('snapBearing は北から 7° 以内なら北へ吸着する', () => {
    expect(snapBearing(6.9)).toBe(0)
    expect(snapBearing(-7)).toBe(0)
    expect(snapBearing(7.1)).toBeCloseTo(7.1)
    expect(snapBearing(359)).toBe(0)
  })

  it('compassPoint は 16 方位', () => {
    expect(compassPoint(0)).toBe('N')
    expect(compassPoint(11)).toBe('N')
    expect(compassPoint(12)).toBe('NNE')
    expect(compassPoint(90)).toBe('E')
    expect(compassPoint(-12)).toBe('NNW')
    expect(compassPoint(180)).toBe('S')
    expect(compassPoint(-90)).toBe('W')
    expect(compassPoint(349)).toBe('N')
  })
})

describe('clampCamera / cameraLimitsOf', () => {
  it('地図は pitch 0〜60、zoom は地図の範囲、向きは自由', () => {
    const limits = cameraLimitsOf('map', 'geo')
    const c = clampCamera(cam(75, 200, 1), limits)
    expect(c.pitch).toBe(60)
    expect(c.bearing).toBe(-160)
    expect(c.zoom).toBe(mapZoom.min)
    expect(clampCamera(cam(-5, 0, 30), limits)).toMatchObject({
      pitch: 0,
      zoom: spatialCamera.zoom.max,
    })
  })

  it('compare は正射影で、向きは既定から ±45 まで', () => {
    const limits = cameraLimitsOf('orbit', 'compare')
    expect(limits.projection).toBe('orthographic')
    expect(clampCamera(cam(70, -80, 10), limits, 0)).toMatchObject({
      pitch: 60,
      bearing: -45,
      zoom: spatialCamera.orbit.orthoZoom.max,
    })
  })

  it('shape は正面・側面のため 90° まで寝かせられ、向きは自由', () => {
    const limits = cameraLimitsOf('orbit', 'shape')
    const side = spatialCamera.preset.side
    expect(
      clampCamera(cam(side.pitch, side.bearing, 1), limits, -45)
    ).toMatchObject({ pitch: 90, bearing: 90 })
  })

  it('遠近の orbit は pitch 15〜80、距離 1.5〜6r', () => {
    const limits = cameraLimitsOf('orbit', 'progress')
    expect(clampCamera(cam(0, 0, 10), limits)).toMatchObject({
      pitch: 15,
      zoom: 6,
    })
    expect(clampCamera(cam(89, 0, 0.1), limits)).toMatchObject({
      pitch: 80,
      zoom: 1.5,
    })
  })
})

describe('cameraTransitionMs / transitionPlan', () => {
  it('回転は 90°/s、傾きは 45°/s を超えない時間にし、flyMax で頭打ち', () => {
    expect(cameraTransitionMs(cam(0, 0), cam(0, 45))).toBe(500)
    expect(cameraTransitionMs(cam(0, 0), cam(18, 0))).toBe(400)
    expect(cameraTransitionMs(cam(0, 0), cam(40, 0))).toBe(889)
    expect(cameraTransitionMs(cam(0, 0), cam(55, 0))).toBe(spatialMotion.flyMax)
    expect(cameraTransitionMs(cam(0, 0), cam(0, 100))).toBe(
      spatialMotion.flyMax
    )
  })

  it('回転量が 108° を超えたら crossfade の時間を返す', () => {
    expect(cameraTransitionMs(cam(0, 0), cam(0, 108))).toBe(
      spatialMotion.flyMax
    )
    expect(cameraTransitionMs(cam(0, 0), cam(0, 109))).toBe(
      spatialMotion.crossfade
    )
  })

  it('小さな移動は baseMs を下限にし、reduced では 0', () => {
    expect(cameraTransitionMs(cam(0, 0), cam(0, 0))).toBe(spatialMotion.follow)
    expect(cameraTransitionMs(cam(0, 0), cam(0, 0), { baseMs: 800 })).toBe(800)
    expect(
      cameraTransitionMs(cam(0, 0), cam(55, -12), { reducedMotion: true })
    ).toBe(0)
  })

  it('transitionPlan: reduced と同じ視点は jump、遠回りは crossfade、それ以外は ease', () => {
    const top = cam(0, 0)
    const tilted = cam(55, -12)
    expect(transitionPlan(top, tilted, { reducedMotion: true })).toEqual({
      kind: 'jump',
      durationMs: 0,
      to: tilted,
    })
    expect(transitionPlan(top, top).kind).toBe('jump')
    expect(transitionPlan(top, cam(0, 150))).toEqual({
      kind: 'crossfade',
      durationMs: spatialMotion.crossfade,
      to: cam(0, 150),
    })
    const ease = transitionPlan(top, tilted)
    expect(ease.kind).toBe('ease')
    if (ease.kind === 'ease') {
      expect(ease.durationMs).toBeLessThanOrEqual(spatialMotion.flyMax)
      expect(ease.easing).toBe(kazeTokens.motion.ease.kaze)
    }
  })
})

describe('defaultViewOf', () => {
  it('data は既定が真上。spatial を選んだときだけ傾ける', () => {
    expect(defaultViewOf('compare').camera).toMatchObject({
      pitch: 0,
      bearing: 0,
    })
    expect(defaultViewOf('compare', 'spatial')).toMatchObject({
      preset: 'iso',
      projection: 'orthographic',
      navigation: 'orbit',
      interactive: true,
    })
    expect(defaultViewOf('shape', 'table').preset).toBe('top')
  })

  it('地図は真上 → tilted', () => {
    expect(defaultViewOf('geo').camera).toMatchObject({
      pitch: 0,
      bearing: 0,
      zoom: mapZoom.region,
    })
    expect(defaultViewOf('geo', 'spatial').camera).toMatchObject(
      spatialCamera.preset.tilted
    )
    expect(defaultViewOf('geo').navigation).toBe('map')
  })

  it('道のりは固定の斜め視点で、操作を受けない', () => {
    const view = defaultViewOf('progress', 'spatial')
    expect(view.interactive).toBe(false)
    expect(view.projection).toBe('perspective')
    expect(view.camera.zoom).toBeCloseTo(fitDistance(), 5)
    expect(fitDistance()).toBeCloseTo(3.162, 2)
  })
})

describe('cameraReducer', () => {
  const mapState = (): CameraReducerState => ({
    camera: cam(0, 0, 7),
    home: cam(0, 0, 7),
    limits: cameraLimitsOf('map', 'geo'),
  })

  it('どの操作の結果も制約の中に収まる', () => {
    let s = mapState()
    for (let i = 0; i < 10; i++)
      s = cameraReducer(s, { type: 'pitchBy', deg: 10 })
    expect(s.camera.pitch).toBe(60)
    for (let i = 0; i < 20; i++)
      s = cameraReducer(s, { type: 'zoomBy', steps: -1 })
    expect(s.camera.zoom).toBe(mapZoom.min)
  })

  it('変わらない操作は同じ state を返す', () => {
    const s = mapState()
    expect(cameraReducer(s, { type: 'pitchBy', deg: -10 })).toBe(s)
    expect(cameraReducer(s, { type: 'reset' })).toBe(s)
  })

  it('ドラッグを離したら北の近くは北へ吸着し、reset で既定へ戻る', () => {
    let s = cameraReducer(mapState(), { type: 'rotateBy', deg: 5 })
    expect(isAtHome(s)).toBe(false)
    s = cameraReducer(s, { type: 'release' })
    expect(s.camera.bearing).toBe(0)
    s = cameraReducer(s, { type: 'preset', name: 'tilted' })
    expect(s.camera).toMatchObject({ pitch: 55, bearing: -12 })
    s = cameraReducer(s, { type: 'resetNorth', topDown: true })
    expect(s.camera).toMatchObject({ pitch: 0, bearing: 0 })
    s = cameraReducer(s, { type: 'panBy', dx: 1, dy: 2 })
    s = cameraReducer(s, { type: 'reset' })
    expect(isAtHome(s)).toBe(true)
  })

  it('遠近の orbit は寄ると距離が縮む。向きは既定から ±45 まで', () => {
    let s: CameraReducerState = {
      camera: cam(35, -20, 3),
      home: cam(35, -20, 3),
      limits: cameraLimitsOf('orbit', 'progress'),
    }
    s = cameraReducer(s, { type: 'zoomBy', steps: 1 })
    expect(s.camera.zoom).toBe(1.5)
    s = cameraReducer(s, { type: 'rotateBy', deg: 90 })
    expect(s.camera.bearing).toBe(25)
  })

  it('正射影は寄ると拡大率が上がる', () => {
    const s: CameraReducerState = {
      camera: cam(0, 0, 1),
      home: cam(0, 0, 1),
      limits: cameraLimitsOf('orbit', 'compare'),
    }
    expect(cameraReducer(s, { type: 'zoomBy', steps: 1 }).camera.zoom).toBe(2)
  })
})

describe('traversalOrder', () => {
  const item = (id: string, x: number, y: number): SpatialItem => ({
    id,
    label: id,
    position: [x, y],
  })

  it('北が上のときは、上から下・左から右', () => {
    const items = [item('c', 0, 0), item('b', 1, 1), item('a', 0, 1)]
    expect(traversalOrder(items).map((i) => i.id)).toEqual(['a', 'b', 'c'])
  })

  it('向きを回すと、画面の向きで並べ直す', () => {
    // 東を上にする（bearing 90）と、x が大きいものが上に来る
    const items = [item('west', -1, 0), item('east', 1, 0)]
    expect(traversalOrder(items, 90).map((i) => i.id)).toEqual(['east', 'west'])
  })

  it('位置の無いものは後ろ、押せないものは除く', () => {
    const items: SpatialItem[] = [
      { id: 'free', label: 'free' },
      item('p', 0, 0),
      { ...item('off', 0, 5), disabled: true },
    ]
    expect(traversalOrder(items).map((i) => i.id)).toEqual(['p', 'free'])
  })
})

describe('projectedHitRadius', () => {
  it('小さく見えるものも、押せる大きさは 24 / 44 の半分を下回らない', () => {
    const far = projectedHitRadius(0.1, {
      projection: 'perspective',
      distance: 100,
      viewportHeightPx: 600,
    })
    expect(far.projectedRadiusPx).toBeLessThan(12)
    expect(far.hitRadiusPx).toBe(12)
    const coarse = projectedHitRadius(
      0.1,
      { projection: 'perspective', distance: 100, viewportHeightPx: 600 },
      'coarse'
    )
    expect(coarse.hitRadiusPx).toBe(22)
    expect(coarse.worldHitRadius).toBeGreaterThan(0.1)
  })

  it('大きく見えるものは見た目のまま', () => {
    const near = projectedHitRadius(2, {
      projection: 'orthographic',
      pxPerUnit: 30,
    })
    expect(near.projectedRadiusPx).toBe(60)
    expect(near.hitRadiusPx).toBe(60)
    expect(near.worldHitRadius).toBe(2)
  })

  it('遠近では画角の正接で割る（fov 36.87 で半分の高さが距離の 1/3）', () => {
    const r = projectedHitRadius(1, {
      projection: 'perspective',
      distance: 3,
      viewportHeightPx: 600,
    })
    expect(r.projectedRadiusPx).toBeCloseTo(300, 0)
  })
})

describe('cubicBezierFn', () => {
  it('端は 0 と 1、線形の曲線は恒等', () => {
    const linear = cubicBezierFn(0, 0, 1, 1)
    for (const t of [0, 0.25, 0.5, 0.75, 1]) expect(linear(t)).toBeCloseTo(t, 5)
  })

  it('kaze の曲線は立ち上がりが鋭い（半分の時間で 8 割を超える）', () => {
    const kaze = cssEasingFn(kazeTokens.motion.ease.kaze)
    expect(kaze(0)).toBe(0)
    expect(kaze(1)).toBe(1)
    expect(kaze(0.5)).toBeGreaterThan(0.8)
  })

  it('読めない指定は線形', () => {
    expect(cssEasingFn('ease')(0.3)).toBeCloseTo(0.3)
  })
})

describe('resolveSpatialLighting', () => {
  const input = {
    rimColor: 'rim',
    skyColor: 'sky',
    groundColor: 'ground',
  }

  it('ライトは縁の光なし、ダークは縁の光で輪郭を拾う', () => {
    const light = resolveSpatialLighting({ ...input, mode: 'light' })
    const dark = resolveSpatialLighting({ ...input, mode: 'dark' })
    expect(light.rim.intensity).toBe(0)
    expect(dark.rim.intensity).toBeGreaterThan(0)
    expect(dark.key.intensity).toBeLessThan(light.key.intensity)
    expect(light.key.color).toBe(kazeTokens.color.washi)
    expect(dark.rim.color).toBe('rim')
    expect(light.hemisphere).toMatchObject({ sky: 'sky', ground: 'ground' })
  })

  it('環境光は下限を割らず、影は elevation と同じ色', () => {
    const dark = resolveSpatialLighting({ ...input, mode: 'dark' })
    expect(dark.hemisphere.intensity).toBeGreaterThanOrEqual(dark.ambientMin)
    expect(dark.shadow.color).toBe(`rgb(${kazeTokens.shadowRgb.dark})`)
    expect(dark.toneMapping).toBe('ACESFilmic')
  })

  it('主光は上手前から（単位ベクトル）', () => {
    const [x, y, z] = lightDirection(0, 60)
    expect(Math.hypot(x, y, z)).toBeCloseTo(1, 6)
    expect(y).toBeGreaterThan(0)
    expect(x).toBeCloseTo(0, 6)
  })
})
