import ReactThreeTestRenderer from '@react-three/test-renderer'
import CameraControls from 'camera-controls'
import { OrthographicCamera, PerspectiveCamera } from 'three'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { defaultViewOf } from '@/themes/spatialMath'
import { spatialCamera } from '@/themes/spatialTokens'
import type { CameraState, SpatialViewApi } from '@/types/spatial'

import { CameraRig, EMBEDDED_TOUCH_ACTION, controlBindings } from '../CameraRig'
import {
  applyControlLimits,
  createCameraControlsViewApi,
  installCameraControls,
  type CameraControlsViewApiOptions,
} from '../cameraControlsViewApi'

installCameraControls()
const { ACTION } = CameraControls

const RADIUS = 5

const makeApi = (
  encoding: CameraControlsViewApiOptions['encoding'],
  overrides: Partial<CameraControlsViewApiOptions> = {}
) => {
  const ortho = spatialCamera.projection[encoding] === 'orthographic'
  const camera = ortho
    ? new OrthographicCamera(-400, 400, 300, -300, 0.1, 1000)
    : new PerspectiveCamera(spatialCamera.fov, 4 / 3, 0.1, 1000)
  const controls = new CameraControls(camera)
  const home = defaultViewOf(encoding, 'spatial').camera
  const api = createCameraControlsViewApi({
    controls,
    encoding,
    sceneRadius: RADIUS,
    home,
    isReducedMotion: () => true,
    getBaseZoom: () => 60,
    getViewportHeight: () => 600,
    ...overrides,
  })
  api.place(home)
  return { api, controls, camera, home }
}

afterEach(() => {
  vi.useRealTimers()
})

describe('createCameraControlsViewApi: 制約（clamp）', () => {
  it('compare（正射影）は pitch 60 まで・向きは既定から ±45', () => {
    const { api, home } = makeApi('compare')
    api.setCamera({ pitch: 90 })
    expect(api.getCamera().pitch).toBeCloseTo(spatialCamera.pitch.max, 5)
    api.setCamera({ bearing: home.bearing + 120 })
    expect(api.getCamera().bearing).toBeCloseTo(
      home.bearing + spatialCamera.orbit.bearingFromHome,
      5
    )
    api.setCamera({ bearing: home.bearing - 120 })
    expect(api.getCamera().bearing).toBeCloseTo(
      home.bearing - spatialCamera.orbit.bearingFromHome,
      5
    )
  })

  it('寄りの範囲（正射影の倍率）を出ない', () => {
    const { api } = makeApi('compare')
    api.zoomBy(20)
    expect(api.getCamera().zoom).toBeCloseTo(
      spatialCamera.orbit.orthoZoom.max,
      5
    )
    api.zoomBy(-40)
    expect(api.getCamera().zoom).toBeCloseTo(
      spatialCamera.orbit.orthoZoom.min,
      5
    )
  })

  it('遠近（progress）は距離 1.5〜6r・pitch 15〜80', () => {
    const { api } = makeApi('progress')
    api.setCamera({ zoom: 100, pitch: 0 })
    expect(api.getCamera().zoom).toBeCloseTo(
      spatialCamera.orbit.distance.max,
      5
    )
    expect(api.getCamera().pitch).toBeCloseTo(spatialCamera.orbit.pitch.min, 5)
    // 1 段寄ると距離は半分
    api.zoomBy(1)
    expect(api.getCamera().zoom).toBeCloseTo(
      spatialCamera.orbit.distance.max / 2,
      5
    )
  })

  it('注視点は外接円の中に収める', () => {
    const { api } = makeApi('compare')
    api.setCamera({ center: [100, 0] })
    const [x, z] = api.getCamera().center
    expect(Math.hypot(x, z)).toBeCloseTo(RADIUS, 5)
  })

  it('利用者のドラッグも同じ範囲に縛る（camera-controls の制約に写す）', () => {
    const { api, controls, home } = makeApi('compare')
    applyControlLimits(controls, api.limits, {
      homeBearing: home.bearing,
      sceneRadius: RADIUS,
      baseZoom: 60,
    })
    const deg = Math.PI / 180
    expect(controls.maxPolarAngle).toBeCloseTo(spatialCamera.pitch.max * deg, 6)
    expect(controls.minPolarAngle).toBeCloseTo(0, 6)
    // bearing は azimuth の符号を反転したもの
    expect(controls.minAzimuthAngle).toBeCloseTo((-home.bearing - 45) * deg, 6)
    expect(controls.maxAzimuthAngle).toBeCloseTo((-home.bearing + 45) * deg, 6)
    expect(controls.maxZoom).toBeCloseTo(
      60 * spatialCamera.orbit.orthoZoom.max,
      6
    )
  })
})

describe('createCameraControlsViewApi: 時間と moveend', () => {
  it('reduced motion では補間せず即時に動き、moveend を 1 回出す', () => {
    const { api } = makeApi('compare')
    const onEnd = vi.fn()
    api.onMoveEnd(onEnd)
    api.rotateBy(15, { reason: 'keyboard' })
    expect(onEnd).toHaveBeenCalledTimes(1)
    expect(onEnd.mock.calls[0][1]).toBe('keyboard')
  })

  it('同じ視点への移動では moveend を出さない', () => {
    const { api } = makeApi('compare')
    const onEnd = vi.fn()
    api.onMoveEnd(onEnd)
    api.resetView()
    expect(onEnd).not.toHaveBeenCalled()
  })

  it('動きを減らさないときは補間し、終わってから moveend を出す', async () => {
    const { api } = makeApi('compare', { isReducedMotion: () => false })
    const ended = new Promise<CameraState>((resolve) =>
      api.onMoveEnd((state) => resolve(state))
    )
    const before = api.getCamera()
    api.rotateBy(15, { durationMs: 30 })
    // 補間が始まった直後はまだ着いていない
    expect(api.getCamera().bearing).toBeCloseTo(before.bearing, 0)
    const state = await ended
    expect(state.bearing).toBeCloseTo(before.bearing + 15, 3)
  })

  it('利用者の操作は、動き終わり（rest）で 1 回だけ moveend を出す', () => {
    const { api, controls } = makeApi('compare')
    const onEnd = vi.fn()
    api.onMoveEnd(onEnd)
    controls.dispatchEvent({ type: 'controlstart' })
    controls.dispatchEvent({ type: 'rest' })
    // ドラッグ中の rest では出さない
    expect(onEnd).not.toHaveBeenCalled()
    controls.dispatchEvent({ type: 'controlend' })
    controls.dispatchEvent({ type: 'rest' })
    controls.dispatchEvent({ type: 'sleep' })
    expect(onEnd).toHaveBeenCalledTimes(1)
    expect(onEnd.mock.calls[0][1]).toBe('user')
  })

  it('遠回りの回転は飛ばずに溶かして切り替える', () => {
    const onCrossfade = vi.fn()
    const { api } = makeApi('shape', {
      isReducedMotion: () => false,
      onCrossfade,
    })
    api.rotateBy(170)
    expect(onCrossfade).toHaveBeenCalledTimes(1)
  })
})

describe('controlBindings', () => {
  it('orbit は左で回転・右でパン、map はその逆', () => {
    const orbit = controlBindings('orbit', false, 'perspective')
    expect(orbit.mouseButtons.left).toBe(ACTION.ROTATE)
    expect(orbit.mouseButtons.right).toBe(ACTION.TRUCK)
    expect(orbit.modifiedPrimary).toBe(ACTION.TRUCK)
    expect(
      orbit.isModified({ shiftKey: true, ctrlKey: false, metaKey: false })
    ).toBe(true)
    const map = controlBindings('map', false, 'perspective')
    expect(map.mouseButtons.left).toBe(ACTION.TRUCK)
    expect(map.mouseButtons.right).toBe(ACTION.ROTATE)
    expect(
      map.isModified({ shiftKey: false, ctrlKey: false, metaKey: true })
    ).toBe(true)
  })

  it('埋め込み時はホイール NONE・1 本指 NONE・2 本指で寄る＋回す', () => {
    const b = controlBindings('orbit', true, 'perspective')
    expect(b.mouseButtons.wheel).toBe(ACTION.NONE)
    expect(b.modifiedWheel).toBe(ACTION.DOLLY)
    expect(b.touches.one).toBe(ACTION.NONE)
    expect(b.touches.two).toBe(ACTION.TOUCH_DOLLY_ROTATE)
  })

  it('正射影では寄るは ZOOM', () => {
    const b = controlBindings('orbit', false, 'orthographic')
    expect(b.mouseButtons.wheel).toBe(ACTION.ZOOM)
    expect(b.touches.two).toBe(ACTION.TOUCH_ZOOM_TRUCK)
  })
})

describe('CameraRig', () => {
  it('制約を camera-controls に写し、慣性を付けず、API を渡す', async () => {
    let api: SpatialViewApi | null = null
    const renderer = await ReactThreeTestRenderer.create(
      <CameraRig
        encoding='progress'
        sceneRadius={RADIUS}
        reducedMotion
        onApi={(a) => {
          api = a
        }}
      />
    )
    expect(api).not.toBeNull()
    const rig = api as unknown as SpatialViewApi
    expect(rig.projection).toBe('perspective')
    // pitch 90 を頼んでも 80（orbit の遠近の上限）で止まる
    rig.setCamera({ pitch: 90 })
    expect(rig.getCamera().pitch).toBeCloseTo(spatialCamera.orbit.pitch.max, 5)
    await renderer.unmount()
    expect(api).toBeNull()
  })

  it('埋め込み時は touch-action を pan-x pan-y に戻す', async () => {
    let element: HTMLElement | null = null
    const renderer = await ReactThreeTestRenderer.create(
      <CameraRig encoding='compare' sceneRadius={RADIUS} embedded />,
      {
        // 実際の DOM の canvas に繋ぐ
        onCreated: (state) => {
          element = state.gl.domElement
        },
      }
    )
    expect((element as HTMLElement | null)?.style.touchAction).toBe(
      EMBEDDED_TOUCH_ACTION
    )
    await renderer.unmount()
  })
})
