import { afterEach, describe, expect, it, vi } from 'vitest'

import { mapCamera } from '@/themes/mapTokens'
import { spatialCamera, spatialMotion } from '@/themes/spatialTokens'
import type { CameraState } from '@/types/spatial'

import { createMapLibreViewApi, readMapCamera } from '../mapCameraApi'

import { FakeMap, resetFakeMapLibre } from './fakeMapLibre'

const home: CameraState = {
  center: [139.7, 35.6],
  zoom: 9,
  pitch: 0,
  bearing: 0,
}

const setup = (
  options: Partial<Parameters<typeof createMapLibreViewApi>[1]> = {},
  start: Partial<CameraState> = {}
) => {
  const camera = { ...home, ...start }
  const map = new FakeMap({
    container: document.createElement('div'),
    center: [camera.center[0], camera.center[1]],
    zoom: camera.zoom,
    pitch: camera.pitch,
    bearing: camera.bearing,
  })
  const api = createMapLibreViewApi(map, { home, ...options })
  return { map, api }
}

afterEach(() => {
  resetFakeMapLibre()
})

describe('createMapLibreViewApi', () => {
  it('地図の視点を CameraState として読む', () => {
    const { map, api } = setup({}, { bearing: 190 })
    expect(api.navigation).toBe('map')
    // 向きは (-180, 180] に収める
    expect(readMapCamera(map).bearing).toBe(-170)
    expect(api.getCamera().center).toEqual([139.7, 35.6])
  })

  it('pitch は 60 まで（cameraLimitsOf の map）', () => {
    const { map, api } = setup()
    api.setCamera({ pitch: 80 })
    expect(map.pitch).toBe(spatialCamera.pitch.max)
  })

  it('平面と立体の切り替えは transitionPlan の ease（時間とイージング付き）', () => {
    const { map, api } = setup()
    api.setCamera(mapCamera.tilted, { reason: 'preset' })
    expect(map.easeTo).toHaveBeenCalledTimes(1)
    const [options, eventData] = map.easeTo.mock.calls[0]
    expect(options).toMatchObject(mapCamera.tilted)
    expect((options as { duration: number }).duration).toBeGreaterThan(0)
    expect((options as { duration: number }).duration).toBeLessThanOrEqual(
      spatialMotion.flyMax
    )
    expect(eventData).toEqual({ kazeReason: 'preset' })
  })

  it('動きを減らす設定では jumpTo（移動を省く）', () => {
    const { map, api } = setup({ reducedMotion: () => true })
    api.setCamera(mapCamera.tilted)
    expect(map.easeTo).not.toHaveBeenCalled()
    expect(map.jumpTo).toHaveBeenCalledWith(
      expect.objectContaining(mapCamera.tilted),
      { kazeReason: 'program' }
    )
  })

  it('遠回りの回転は飛ばずに jumpTo + onCrossfade', () => {
    const onCrossfade = vi.fn()
    const { map, api } = setup({ onCrossfade }, { pitch: 30 })
    api.setCamera({ bearing: 150 })
    expect(map.easeTo).not.toHaveBeenCalled()
    expect(map.jumpTo).toHaveBeenCalled()
    expect(onCrossfade).toHaveBeenCalledWith(spatialMotion.crossfade)
  })

  it('利用者が北から 7° 以内で離したら北へ吸着する', () => {
    const { map, api } = setup({}, { pitch: 30 })
    const listener = vi.fn()
    api.onMoveEnd(listener)
    map.bearing = spatialCamera.bearingSnap - 1
    // 手の操作（eventData なし）の終わり
    map.emit('moveend', { originalEvent: {} })
    expect(map.bearing).toBe(0)
    expect(listener).toHaveBeenLastCalledWith(
      expect.objectContaining({ bearing: 0 }),
      'user'
    )

    map.bearing = spatialCamera.bearingSnap + 5
    map.emit('moveend', { originalEvent: {} })
    expect(map.bearing).toBe(spatialCamera.bearingSnap + 5)
  })

  it('moveend にきっかけ（reason）を載せて返す', () => {
    const { api } = setup()
    const listener = vi.fn()
    const off = api.onMoveEnd(listener)
    api.zoomBy(1, { reason: 'keyboard' })
    expect(listener).toHaveBeenLastCalledWith(
      expect.objectContaining({ zoom: 10 }),
      'keyboard'
    )
    off()
    api.zoomBy(1)
    expect(listener).toHaveBeenCalledTimes(1)
  })

  it('resetNorth は北、topDown なら真上にも戻す', () => {
    const { map, api } = setup({}, { pitch: 40, bearing: 30 })
    api.resetNorth()
    expect(map.bearing).toBe(0)
    expect(map.pitch).toBe(40)
    api.resetNorth({ topDown: true })
    expect(map.pitch).toBe(0)
  })

  it('resetView は home へ。setHome で差し替えられる', () => {
    const { map, api } = setup({}, { zoom: 12, pitch: 20 })
    api.resetView()
    expect(readMapCamera(map)).toEqual(home)
    const tiltedHome = { ...home, ...mapCamera.tilted }
    api.setHome(tiltedHome)
    expect(api.getHome()).toEqual(tiltedHome)
    api.resetView()
    expect(map.pitch).toBe(mapCamera.tilted.pitch)
  })

  it('frame は対象の範囲へ寄せ、対象が無ければ home へ', () => {
    const items = [
      { id: 'a', position: [135, 34] as const },
      { id: 'b', position: [140, 36] as const },
    ]
    const { map, api } = setup({ items: () => items }, { zoom: 5 })
    api.frame(['b'])
    expect(map.fitBounds).toHaveBeenCalledWith(
      [
        [140, 36],
        [140, 36],
      ],
      expect.objectContaining({ padding: expect.any(Number) }),
      { kazeReason: 'frame' }
    )
    api.frame(['missing'])
    expect(map.zoom).toBe(home.zoom)
  })

  it('傾きを許さない地図では、傾き・回転を受けない', () => {
    const { map, api } = setup({ pitchEnabled: false })
    api.pitchBy(20)
    api.rotateBy(30)
    api.setCamera({ pitch: 45, bearing: 20 })
    expect(map.pitch).toBe(0)
    expect(map.bearing).toBe(0)
  })

  it('destroy で地図の購読をやめる', () => {
    const { map, api } = setup()
    const listener = vi.fn()
    api.onMoveEnd(listener)
    api.destroy()
    map.emit('moveend', {})
    expect(listener).not.toHaveBeenCalled()
  })
})
