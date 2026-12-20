/**
 * CameraRig — 視点の操作（camera-controls）をトークンで縛る
 *
 * - 制約（pitch・向き・寄り）は spatialMath の cameraLimitsOf から取り、
 *   ドラッグでもキーボードでも同じ範囲を出ない
 * - 回転とパンに慣性を付けない（draggingSmoothTime 0）。ホイールの拡大だけ
 *   spatialInertia.wheelZoomSmoothing で滑らかにする（reduced motion では 0）
 * - 入力の割り当ては spatialInput.bindings に従う
 *   - orbit: 左で回転、右でパン（Shift + 左でもパン）
 *   - map: 左でパン、右で回転（Ctrl/⌘ + 左でも回転）
 * - 埋め込み時（協調ジェスチャー）: 修飾キー無しのホイールと 1 本指はページへ譲る
 *   - ホイールは NONE。Ctrl/⌘ を押しているときだけ寄る・引く
 *   - タッチは 1 本指 NONE、2 本指で寄る・回す
 *   - touch-action を pan-x pan-y に戻す（1 本指でページを送れるように）
 * - 動き終わり（rest）で moveend を出す。読み上げは一連の操作に 1 回だけ
 */

import { useFrame, useThree } from '@react-three/fiber'
import CameraControls from 'camera-controls'
import { useEffect, useMemo, useRef, useState } from 'react'

import { defaultViewOf } from '@/themes/spatialMath'
import {
  spatialInertia,
  spatialInput,
  type SpatialPointerAction,
} from '@/themes/spatialTokens'
import type {
  CameraChangeReason,
  CameraState,
  DataEncoding,
  SpatialProjection,
  SpatialViewApi,
} from '@/types/spatial'

import {
  applyControlLimits,
  createCameraControlsViewApi,
  installCameraControls,
  type CameraControlsViewApi,
  type FrameBounds,
} from './cameraControlsViewApi'
import { hasZoomModifier } from '../core/platform'

import type { OrthographicCamera } from 'three'

/** 入力の割り当ての流儀 */
export type CameraRigBindings = 'orbit' | 'map'

/** camera-controls の割り当ての型（パッケージが型を export していないため） */
type MouseButtons = CameraControls['mouseButtons']
type MouseAction = MouseButtons['left']
type Touches = CameraControls['touches']
type SingleTouchAction = Touches['one']

export interface ControlBindings {
  mouseButtons: MouseButtons
  touches: Touches
  /** 修飾キー付きの主ボタンの動作 */
  modifiedPrimary: MouseAction
  /** 埋め込み時に Ctrl/⌘ + ホイールで使う動作 */
  modifiedWheel: MouseButtons['wheel']
  /** 修飾キーの判定。orbit は Shift、map は Ctrl/⌘ */
  isModified: (e: {
    shiftKey: boolean
    ctrlKey: boolean
    metaKey: boolean
  }) => boolean
}

/**
 * トークンの割り当てを camera-controls の ACTION に直す（純関数）。
 * 正射影では「寄る」は DOLLY ではなく ZOOM（距離では大きさが変わらない）。
 */
export const controlBindings = (
  bindings: CameraRigBindings,
  embedded: boolean,
  projection: SpatialProjection
): ControlBindings => {
  const { ACTION } = CameraControls
  const ortho = projection === 'orthographic'
  const table = spatialInput.bindings[bindings]
  const mouse = (action: SpatialPointerAction): MouseAction => {
    switch (action) {
      case 'rotate':
        return ACTION.ROTATE
      case 'pan':
        return ACTION.TRUCK
      case 'dolly':
        return ortho ? ACTION.ZOOM : ACTION.DOLLY
      default:
        return ACTION.NONE
    }
  }
  const touchOne = (action: SpatialPointerAction): SingleTouchAction => {
    switch (action) {
      case 'rotate':
        return ACTION.TOUCH_ROTATE
      case 'pan':
        return ACTION.TOUCH_TRUCK
      default:
        return ACTION.NONE
    }
  }
  const dollyRotate = ortho
    ? ACTION.TOUCH_ZOOM_ROTATE
    : ACTION.TOUCH_DOLLY_ROTATE
  const dollyTruck = ortho ? ACTION.TOUCH_ZOOM_TRUCK : ACTION.TOUCH_DOLLY_TRUCK
  const wheel = embedded
    ? mouse(spatialInput.bindings.embedded.wheel)
    : mouse(table.wheel)
  return {
    mouseButtons: {
      left: mouse(table.primaryDrag),
      middle: mouse('dolly'),
      right: mouse(table.secondaryDrag),
      wheel,
    },
    touches: {
      one: embedded
        ? touchOne(spatialInput.bindings.embedded.touchOne)
        : touchOne(table.touchOne),
      // 2 本指は寄る＋回す（埋め込み時と map）、orbit の全画面では寄る＋パン
      two: embedded || bindings === 'map' ? dollyRotate : dollyTruck,
      three: ACTION.TOUCH_TRUCK,
    },
    modifiedPrimary: mouse(table.modifiedPrimaryDrag),
    modifiedWheel: mouse(table.wheel),
    isModified:
      bindings === 'orbit' ? (e) => e.shiftKey : (e) => hasZoomModifier(e),
  }
}

/** 埋め込み時の touch-action（1 本指のスクロールはページへ、ピンチは図へ） */
export const EMBEDDED_TOUCH_ACTION = 'pan-x pan-y'

export interface CameraRigProps {
  encoding: DataEncoding
  /** シーンの外接半径（ワールド） */
  sceneRadius: number
  /** 既定の視点。省略時は encoding の立体の既定（defaultViewOf） */
  home?: CameraState
  /** 入力の割り当て。既定は orbit */
  bindings?: CameraRigBindings
  /** ページに埋め込んでいるか（協調ジェスチャー）。全画面では false */
  embedded?: boolean
  /** false なら利用者は視点を動かせない（progress）。API からは動かせる */
  interactive?: boolean
  reducedMotion?: boolean
  /** 注視点の高さ */
  targetY?: number
  resolveBounds?: (ids?: readonly string[]) => FrameBounds | null
  /** SpatialViewApi を受け取る。外れるときは null */
  onApi?: (api: SpatialViewApi | null) => void
  onMoveEnd?: (camera: CameraState, reason: CameraChangeReason) => void
  onCrossfade?: (durationMs: number) => void
}

/** 正射影の zoom 1 に当たる camera.zoom（外接円が短辺に収まる） */
export const orthoBaseZoom = (
  size: { width: number; height: number },
  sceneRadius: number
) => Math.max(1e-6, Math.min(size.width, size.height) / (2 * sceneRadius))

const isStyledElement = (value: unknown): value is HTMLElement =>
  typeof value === 'object' &&
  value !== null &&
  typeof (value as HTMLElement).addEventListener === 'function' &&
  typeof (value as HTMLElement).style === 'object'

export const CameraRig = ({
  encoding,
  sceneRadius,
  home,
  bindings = 'orbit',
  embedded = spatialInput.cooperative.embedded,
  interactive = true,
  reducedMotion = false,
  targetY = 0,
  resolveBounds,
  onApi,
  onMoveEnd,
  onCrossfade,
}: CameraRigProps) => {
  const camera = useThree((s) => s.camera)
  const gl = useThree((s) => s.gl)
  const connected: unknown = useThree((s) => s.events.connected)
  const invalidate = useThree((s) => s.invalidate)
  const size = useThree((s) => s.size)
  // 入力は Canvas の外枠（events の接続先）で受ける。無ければ canvas 自体
  const domElement = isStyledElement(connected) ? connected : gl.domElement
  const [controls, setControls] = useState<CameraControls | null>(null)

  // 最新の値は ref で読む（変わるたびに controls を作り直さない）
  const latest = useRef({
    reducedMotion,
    resolveBounds,
    onApi,
    onMoveEnd,
    onCrossfade,
  })
  latest.current = {
    reducedMotion,
    resolveBounds,
    onApi,
    onMoveEnd,
    onCrossfade,
  }
  const baseZoom = useRef(orthoBaseZoom(size, sceneRadius))
  const viewportHeight = useRef(size.height)
  viewportHeight.current = size.height

  // 値で比べる（毎回新しいオブジェクトを渡されても作り直さない）
  const homePitch = home?.pitch
  const homeBearing = home?.bearing
  const homeZoom = home?.zoom
  const homeX = home?.center[0]
  const homeZ = home?.center[1]
  const homeCamera = useMemo<CameraState>(
    () =>
      homePitch !== undefined &&
      homeBearing !== undefined &&
      homeZoom !== undefined &&
      homeX !== undefined &&
      homeZ !== undefined
        ? {
            pitch: homePitch,
            bearing: homeBearing,
            zoom: homeZoom,
            center: [homeX, homeZ],
          }
        : defaultViewOf(encoding, 'spatial').camera,
    [encoding, homePitch, homeBearing, homeZoom, homeX, homeZ]
  )

  // controls は effect の中で作って捨てる（StrictMode の二重実行でも壊れない）
  useEffect(() => {
    installCameraControls()
    const c = new CameraControls(camera, domElement)
    c.draggingSmoothTime = 0
    c.smoothTime = spatialInertia.wheelZoomSmoothing / 1000
    c.dollyToCursor = true
    const wake = () => invalidate()
    c.addEventListener('update', wake)
    c.addEventListener('control', wake)
    c.addEventListener('wake', wake)
    c.addEventListener('transitionstart', wake)
    setControls(c)
    return () => {
      c.removeEventListener('update', wake)
      c.removeEventListener('control', wake)
      c.removeEventListener('wake', wake)
      c.removeEventListener('transitionstart', wake)
      c.dispose()
      setControls(null)
    }
  }, [camera, domElement, invalidate])

  // 動きを減らす設定では、ホイール・ピンチの拡大も滑らせない
  useEffect(() => {
    if (!controls) return
    controls.smoothTime = reducedMotion
      ? 0
      : spatialInertia.wheelZoomSmoothing / 1000
  }, [controls, reducedMotion])

  useFrame((_, delta) => {
    if (controls) controls.update(delta)
  }, -1)

  // SpatialViewApi
  const [api, setApi] = useState<CameraControlsViewApi | null>(null)
  useEffect(() => {
    if (!controls) return
    const created = createCameraControlsViewApi({
      controls,
      encoding,
      sceneRadius,
      home: homeCamera,
      targetY,
      isReducedMotion: () => latest.current.reducedMotion,
      getBaseZoom: () => baseZoom.current,
      getViewportHeight: () => viewportHeight.current,
      resolveBounds: (ids) => latest.current.resolveBounds?.(ids) ?? null,
      invalidate,
      onCrossfade: (ms) => latest.current.onCrossfade?.(ms),
    })
    applyControlLimits(controls, created.limits, {
      homeBearing: homeCamera.bearing,
      sceneRadius,
      baseZoom: baseZoom.current,
    })
    created.place(homeCamera)
    const off = created.onMoveEnd((state, reason) =>
      latest.current.onMoveEnd?.(state, reason)
    )
    setApi(created)
    latest.current.onApi?.(created)
    return () => {
      off()
      created.dispose()
      setApi(null)
      latest.current.onApi?.(null)
    }
  }, [controls, encoding, sceneRadius, homeCamera, targetY, invalidate])

  // 正射影は canvas の寸法で「全体が収まる」倍率が変わる。相対の寄りは保つ
  useEffect(() => {
    const next = orthoBaseZoom(size, sceneRadius)
    const prev = baseZoom.current
    baseZoom.current = next
    if (!controls || !api || api.projection !== 'orthographic') return
    if (Math.abs(next - prev) < 1e-9) return
    const ortho = controls.camera as OrthographicCamera
    const relative = ortho.zoom / prev
    applyControlLimits(controls, api.limits, {
      homeBearing: homeCamera.bearing,
      sceneRadius,
      baseZoom: next,
    })
    void controls.zoomTo(relative * next, false)
    controls.update(0)
    invalidate()
  }, [size, sceneRadius, controls, api, homeCamera, invalidate])

  // 入力の割り当てと協調ジェスチャー
  useEffect(() => {
    if (!controls || !api) return
    const table = controlBindings(bindings, embedded, api.projection)
    const { ACTION } = CameraControls
    controls.mouseButtons.left = table.mouseButtons.left
    controls.mouseButtons.middle = table.mouseButtons.middle
    controls.mouseButtons.right = table.mouseButtons.right
    controls.mouseButtons.wheel = table.mouseButtons.wheel
    controls.touches.one = table.touches.one
    controls.touches.two = table.touches.two
    controls.touches.three = table.touches.three
    controls.enabled = interactive
    // camera-controls は接続・有効化のたびに touch-action を none にする
    if (interactive && embedded)
      domElement.style.touchAction = EMBEDDED_TOUCH_ACTION

    // 修飾キーで主ボタンの動作を替える（camera-controls より先に見る）
    const onPointerDown = (e: PointerEvent) => {
      controls.mouseButtons.left = table.isModified(e)
        ? table.modifiedPrimary
        : table.mouseButtons.left
    }
    // 埋め込み時は Ctrl/⌘ + ホイール（トラックパッドのピンチを含む）だけ寄る
    const onWheel = (e: WheelEvent) => {
      if (!embedded) return
      controls.mouseButtons.wheel = hasZoomModifier(e)
        ? table.modifiedWheel
        : ACTION.NONE
    }
    domElement.addEventListener('pointerdown', onPointerDown, { capture: true })
    domElement.addEventListener('wheel', onWheel, {
      capture: true,
      passive: true,
    })
    return () => {
      domElement.removeEventListener('pointerdown', onPointerDown, {
        capture: true,
      })
      domElement.removeEventListener('wheel', onWheel, { capture: true })
    }
  }, [controls, api, bindings, embedded, interactive, domElement])

  return null
}
