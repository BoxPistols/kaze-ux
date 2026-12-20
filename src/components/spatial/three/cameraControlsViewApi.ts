/**
 * camera-controls で SpatialViewApi を実装する
 *
 * 地図（MapLibre）と three で、ViewControls・キーボード・読み上げが同じ面
 * （SpatialViewApi）だけを見るようにする。値の制約は spatialMath の
 * cameraLimitsOf / clampCamera / cameraReducer、移動の時間は transitionPlan
 * に従い、ここでは camera-controls との座標の読み替えだけを持つ。
 *
 * 座標の読み替え（CameraState → camera-controls）
 * - pitch（0 が真上）= polarAngle（0 が真上）
 * - bearing（0 が北＝奥 -z、時計回りに正）= -azimuthAngle
 * - zoom: 遠近は「外接半径 sceneRadius に対する距離の倍率」、
 *   正射影は「全体が収まる camera.zoom（baseZoom）に対する倍率」
 * - center: 地面の [x, z]。注視点の高さは targetY
 *
 * 補間は camera-controls の smoothTime ではなく、自前の補間
 * （runSceneTween）で時間とイージングをトークンどおりにする。
 * 動きを減らす設定のときは常に即時。
 */

import CameraControls from 'camera-controls'
import {
  Box3,
  MathUtils,
  Matrix4,
  Quaternion,
  Raycaster,
  Sphere,
  Spherical,
  Vector2,
  Vector3,
  Vector4,
  type OrthographicCamera,
  type PerspectiveCamera,
} from 'three'

import {
  cameraLimitsOf,
  cameraReducer,
  clampCamera,
  fitDistance,
  normalizeBearing,
  sameCamera,
  shortestBearingDelta,
  transitionPlan,
  type CameraAction,
  type CameraLimits,
} from '@/themes/spatialMath'
import { spatialCamera } from '@/themes/spatialTokens'
import type {
  CameraChangeReason,
  CameraMoveOptions,
  CameraState,
  DataEncoding,
  SpatialViewApi,
} from '@/types/spatial'

import { runSceneTween } from './useSceneTween'

let installed = false

/**
 * camera-controls に three を渡す（1 回だけ）。
 * three 全体ではなく使う部品だけを渡し、tree-shaking を効かせる。
 */
export const installCameraControls = () => {
  if (installed) return
  CameraControls.install({
    THREE: {
      Box3,
      MathUtils: { clamp: MathUtils.clamp },
      Matrix4,
      Quaternion,
      Raycaster,
      Sphere,
      Spherical,
      Vector2,
      Vector3,
      Vector4,
    },
  })
  installed = true
}

const DEG = Math.PI / 180

/** 正射影のときにカメラを置く距離（外接半径の倍率）。見た目には効かない */
const ORTHO_DISTANCE_RATIO = 4

/** frame() で寄せる対象の範囲（地面の中心と外接半径） */
export interface FrameBounds {
  center: readonly [number, number]
  radius: number
}

export interface CameraControlsViewApiOptions {
  controls: CameraControls
  encoding: DataEncoding
  /** シーンの外接半径（ワールド） */
  sceneRadius: number
  /** 既定の視点。省略時は encoding の立体の既定 */
  home: CameraState
  /** 注視点の高さ */
  targetY?: number
  /** 呼ぶたびに今の設定を読む（OS とアプリの「動きを減らす」） */
  isReducedMotion: () => boolean
  /** 正射影の zoom 1 に当たる camera.zoom（全体が収まる値） */
  getBaseZoom?: () => number
  /** canvas の高さ（px）。panBy の px をワールドへ直すのに使う */
  getViewportHeight: () => number
  /** 対象の範囲。無ければ frame() は全体（既定の視点）に戻す */
  resolveBounds?: (ids?: readonly string[]) => FrameBounds | null
  /** 描き直しを頼む（frameloop='demand'） */
  invalidate?: () => void
  /** 遠回りの回転を、飛ばずに溶かして切り替えるとき（殻が重ねて見せる） */
  onCrossfade?: (durationMs: number) => void
}

export interface CameraControlsViewApi extends SpatialViewApi {
  readonly limits: CameraLimits
  /** 制約をかけて即時に置く。moveend は出さない（初期化・寸法の変化用） */
  place: (camera: CameraState) => void
  /** 補間と購読をやめる */
  dispose: () => void
}

/**
 * 制約を camera-controls に写す。ユーザーのドラッグもこの範囲を出ない。
 * azimuth は bearing の符号を反転したもの。
 */
export const applyControlLimits = (
  controls: CameraControls,
  limits: CameraLimits,
  options: { homeBearing: number; sceneRadius: number; baseZoom: number }
) => {
  const { homeBearing, sceneRadius, baseZoom } = options
  controls.minPolarAngle = limits.pitch.min * DEG
  controls.maxPolarAngle = limits.pitch.max * DEG
  if (limits.bearingFromHome === null) {
    controls.minAzimuthAngle = -Infinity
    controls.maxAzimuthAngle = Infinity
  } else {
    const homeAzimuth = -homeBearing * DEG
    controls.minAzimuthAngle = homeAzimuth - limits.bearingFromHome * DEG
    controls.maxAzimuthAngle = homeAzimuth + limits.bearingFromHome * DEG
  }
  if (limits.projection === 'perspective') {
    controls.minDistance = limits.zoom.min * sceneRadius
    controls.maxDistance = limits.zoom.max * sceneRadius
  } else {
    controls.minZoom = limits.zoom.min * baseZoom
    controls.maxZoom = limits.zoom.max * baseZoom
  }
}

/** 注視点を外接円の中へ収める（全体を見失わないように） */
const clampCenter = (
  center: readonly [number, number],
  radius: number
): readonly [number, number] => {
  const len = Math.hypot(center[0], center[1])
  if (len <= radius || len === 0) return center
  const k = radius / len
  return [center[0] * k, center[1] * k]
}

export const createCameraControlsViewApi = (
  options: CameraControlsViewApiOptions
): CameraControlsViewApi => {
  installCameraControls()
  const {
    controls,
    encoding,
    sceneRadius,
    home,
    targetY = 0,
    isReducedMotion,
    getViewportHeight,
    resolveBounds,
    onCrossfade,
  } = options
  const invalidate = options.invalidate ?? (() => {})
  const getBaseZoom = options.getBaseZoom ?? (() => 1)
  const camera = controls.camera as PerspectiveCamera | OrthographicCamera
  const limits = cameraLimitsOf('orbit', encoding)
  const ortho = limits.projection === 'orthographic'
  const listeners = new Set<
    (camera: CameraState, reason: CameraChangeReason) => void
  >()
  const target = new Vector3()

  let stopTween: (() => void) | null = null
  // 利用者の操作（ドラッグ・ホイール）が動き終わったら 1 回だけ知らせる
  let userMoving = false
  let dragging = false

  const emit = (state: CameraState, reason: CameraChangeReason) => {
    for (const listener of [...listeners]) listener(state, reason)
  }

  const getCamera = (): CameraState => {
    controls.getTarget(target, false)
    const zoom = ortho
      ? camera.zoom / Math.max(getBaseZoom(), 1e-6)
      : controls.distance / sceneRadius
    return {
      pitch: controls.polarAngle / DEG,
      bearing: normalizeBearing(-controls.azimuthAngle / DEG),
      zoom,
      center: [target.x, target.z],
    }
  }

  /**
   * 状態をそのまま camera-controls へ写す（補間なし）。
   * azimuth は今の値に最も近い周回を選ぶ（累積する値なので、遠回りさせない）。
   */
  const apply = (state: CameraState) => {
    const current = controls.azimuthAngle
    let azimuth = -state.bearing * DEG
    azimuth += 2 * Math.PI * Math.round((current - azimuth) / (2 * Math.PI))
    void controls.moveTo(state.center[0], targetY, state.center[1], false)
    void controls.rotateTo(azimuth, state.pitch * DEG, false)
    if (ortho) {
      void controls.dollyTo(sceneRadius * ORTHO_DISTANCE_RATIO, false)
      void controls.zoomTo(state.zoom * getBaseZoom(), false)
    } else {
      void controls.dollyTo(state.zoom * sceneRadius, false)
    }
    controls.update(0)
    invalidate()
  }

  const cancelTween = () => {
    stopTween?.()
    stopTween = null
  }

  /** 制約をかけてから、時間の規則どおりに動かす */
  const moveTo = (next: CameraState, moveOptions: CameraMoveOptions = {}) => {
    cancelTween()
    const reason = moveOptions.reason ?? 'program'
    const from = getCamera()
    const to = clampCamera(
      { ...next, center: clampCenter(next.center, sceneRadius) },
      limits,
      home.bearing
    )
    if (sameCamera(from, to)) return
    const reduced = isReducedMotion()
    const plan = transitionPlan(from, to, { reducedMotion: reduced })
    const durationMs = reduced ? 0 : (moveOptions.durationMs ?? plan.durationMs)

    if (plan.kind === 'crossfade' && !reduced) {
      onCrossfade?.(plan.durationMs)
    }
    if (plan.kind !== 'ease' || durationMs <= 0) {
      apply(to)
      emit(getCamera(), reason)
      return
    }
    const bearingDelta = shortestBearingDelta(from.bearing, to.bearing)
    stopTween = runSceneTween({
      from: 0,
      to: 1,
      durationMs,
      onUpdate: (t) => {
        apply({
          pitch: from.pitch + (to.pitch - from.pitch) * t,
          bearing: from.bearing + bearingDelta * t,
          zoom: from.zoom + (to.zoom - from.zoom) * t,
          center: [
            from.center[0] + (to.center[0] - from.center[0]) * t,
            from.center[1] + (to.center[1] - from.center[1]) * t,
          ],
        })
      },
      onComplete: () => {
        stopTween = null
        emit(getCamera(), reason)
      },
    })
  }

  const dispatch = (
    action: CameraAction,
    moveOptions: CameraMoveOptions = {}
  ) => {
    const next = cameraReducer({ camera: getCamera(), home, limits }, action)
    moveTo(next.camera, moveOptions)
  }

  /** 画面の 1px がワールドで何単位か（注視点の深さで測る） */
  const worldPerPx = () => {
    const h = Math.max(1, getViewportHeight())
    if (ortho) return 1 / Math.max(camera.zoom, 1e-6)
    const fov = (camera as PerspectiveCamera).fov ?? spatialCamera.fov
    return (2 * controls.distance * Math.tan((fov / 2) * DEG)) / h
  }

  // 利用者の操作の始まりと終わり
  const onControlStart = () => {
    cancelTween()
    userMoving = true
    dragging = true
  }
  const onControl = () => {
    cancelTween()
    userMoving = true
  }
  const onControlEnd = () => {
    dragging = false
  }
  const onRest = () => {
    if (!userMoving || dragging) return
    userMoving = false
    emit(getCamera(), 'user')
  }
  controls.addEventListener('controlstart', onControlStart)
  controls.addEventListener('control', onControl)
  controls.addEventListener('controlend', onControlEnd)
  controls.addEventListener('rest', onRest)
  controls.addEventListener('sleep', onRest)

  return {
    navigation: 'orbit',
    projection: limits.projection,
    limits,
    place: (next) => {
      cancelTween()
      apply(
        clampCamera(
          { ...next, center: clampCenter(next.center, sceneRadius) },
          limits,
          home.bearing
        )
      )
    },
    getCamera,
    setCamera: (next, moveOptions) =>
      moveTo({ ...getCamera(), ...next }, moveOptions),
    zoomBy: (steps, moveOptions) =>
      dispatch({ type: 'zoomBy', steps }, moveOptions),
    rotateBy: (deg, moveOptions) =>
      dispatch({ type: 'rotateBy', deg }, moveOptions),
    pitchBy: (deg, moveOptions) =>
      dispatch({ type: 'pitchBy', deg }, moveOptions),
    panBy: (dx, dy, moveOptions) => {
      // 画面の右・上を地面の向きへ直す（bearing だけ回す）
      const current = getCamera()
      const k = worldPerPx()
      const b = current.bearing * DEG
      const right: [number, number] = [Math.cos(b), Math.sin(b)]
      const forward: [number, number] = [Math.sin(b), -Math.cos(b)]
      moveTo(
        {
          ...current,
          center: [
            current.center[0] + (right[0] * dx - forward[0] * dy) * k,
            current.center[1] + (right[1] * dx - forward[1] * dy) * k,
          ],
        },
        moveOptions
      )
    },
    resetNorth: (moveOptions) =>
      dispatch(
        { type: 'resetNorth', topDown: moveOptions?.topDown },
        { reason: 'reset', ...moveOptions }
      ),
    resetView: (moveOptions) =>
      dispatch({ type: 'reset' }, { reason: 'reset', ...moveOptions }),
    frame: (ids, moveOptions) => {
      const bounds = resolveBounds?.(ids) ?? null
      if (!bounds) {
        moveTo(
          { ...getCamera(), center: home.center, zoom: home.zoom },
          { reason: 'frame', ...moveOptions }
        )
        return
      }
      const radius = Math.max(bounds.radius, 1e-6)
      const zoom = ortho
        ? sceneRadius / radius
        : (radius * fitDistance()) / sceneRadius
      moveTo(
        { ...getCamera(), center: bounds.center, zoom },
        { reason: 'frame', ...moveOptions }
      )
    },
    onMoveEnd: (listener) => {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    dispose: () => {
      cancelTween()
      listeners.clear()
      controls.removeEventListener('controlstart', onControlStart)
      controls.removeEventListener('control', onControl)
      controls.removeEventListener('controlend', onControlEnd)
      controls.removeEventListener('rest', onRest)
      controls.removeEventListener('sleep', onRest)
    },
  }
}
