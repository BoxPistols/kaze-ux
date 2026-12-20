/**
 * MapLibre の地図で SpatialViewApi を実装する
 *
 * 地図と three（camera-controls）で、ViewControls・キーボード・読み上げが
 * 同じ面（SpatialViewApi）だけを見るようにする。制約は spatialMath の
 * cameraLimitsOf('map') / clampCamera、移り方は transitionPlan に従い、
 * ここでは MapLibre の呼び出しへの読み替えだけを持つ。
 *
 * - jump → jumpTo、ease → easeTo、crossfade → jumpTo + onCrossfade（重ねて溶かすのは呼ぶ側）
 * - 動きを減らす設定のときは常に jumpTo
 * - 利用者の操作で北から bearingSnap（7°）以内に離したら北へ吸着する
 * - 移動のきっかけ（reason）は MapLibre の eventData に載せて moveend で受け取る
 *
 * maplibre-gl を import しない（型も構造で受ける）。地図の本体は
 * useKazeMap が動的 import で読み込む。
 */
import {
  cameraLimitsOf,
  clampCamera,
  cssEasingFn,
  normalizeBearing,
  snapBearing,
  transitionPlan,
  type CameraLimits,
} from '@/themes/spatialMath'
import { spatialDuration } from '@/themes/spatialTokens'
import type {
  CameraChangeReason,
  CameraMoveOptions,
  CameraState,
  SpatialItem,
  SpatialViewApi,
} from '@/types/spatial'

import { columnBounds } from './mapColumns'

/** moveend に載せて返ってくる値 */
interface KazeEventData {
  kazeReason?: CameraChangeReason
}

/** MapLibre の moveend の引数（使う所だけ） */
export interface MapMoveEndEventLike {
  kazeReason?: unknown
  originalEvent?: unknown
}

type LngLatPair = [number, number]

interface CameraOptionsLike {
  center?: LngLatPair
  zoom?: number
  pitch?: number
  bearing?: number
}

interface AnimationOptionsLike {
  duration?: number
  easing?: (t: number) => number
}

/** createMapLibreViewApi が使う MapLibre の Map の面 */
export interface MapLibreLike {
  getCenter(): { lng: number; lat: number }
  getZoom(): number
  getPitch(): number
  getBearing(): number
  jumpTo(options: CameraOptionsLike, eventData?: KazeEventData): unknown
  easeTo(
    options: CameraOptionsLike & AnimationOptionsLike,
    eventData?: KazeEventData
  ): unknown
  panBy(
    offset: LngLatPair,
    options?: AnimationOptionsLike,
    eventData?: KazeEventData
  ): unknown
  fitBounds(
    bounds: [LngLatPair, LngLatPair],
    options?: AnimationOptionsLike & {
      padding?: number
      maxZoom?: number
      bearing?: number
      pitch?: number
    },
    eventData?: KazeEventData
  ): unknown
  on(type: 'moveend', listener: (e: MapMoveEndEventLike) => void): unknown
  off(type: 'moveend', listener: (e: MapMoveEndEventLike) => void): unknown
}

export interface MapLibreViewApiOptions {
  /** 既定の視点（resetView の行き先） */
  home: CameraState
  /** 動きを減らすか。呼ぶたびに読む（設定の変更をすぐ反映する） */
  reducedMotion?: () => boolean
  /** 傾きと回転を許すか。平面だけの地図（MapLibre）は false */
  pitchEnabled?: boolean
  /** frame で寄せる対象（位置は [経度, 緯度]） */
  items?: () => readonly Pick<SpatialItem, 'id' | 'position'>[]
  /** frame の余白（px） */
  framePadding?: number
  /** 遠回りの回転を溶かして切り替えるとき（重ねる演出は呼ぶ側） */
  onCrossfade?: (durationMs: number) => void
}

export interface MapLibreViewApi extends SpatialViewApi {
  /** 既定の視点を差し替える（平面と立体の切り替えで変わる） */
  setHome: (home: CameraState) => void
  getHome: () => CameraState
  /** 地図の購読をやめる。地図を remove する前に呼ぶ */
  destroy: () => void
}

/** 1 つの対象へ寄せるときの拡大率の上限 */
const FRAME_MAX_ZOOM = 12
const DEFAULT_FRAME_PADDING = 48

const isReason = (value: unknown): value is CameraChangeReason =>
  value === 'user' ||
  value === 'keyboard' ||
  value === 'preset' ||
  value === 'reset' ||
  value === 'follow' ||
  value === 'frame' ||
  value === 'program'

/** 地図の視点を CameraState として読む */
export const readMapCamera = (map: MapLibreLike): CameraState => {
  const c = map.getCenter()
  return {
    pitch: map.getPitch(),
    bearing: normalizeBearing(map.getBearing()),
    zoom: map.getZoom(),
    center: [c.lng, c.lat],
  }
}

/** 平面だけの地図の制約（傾きは 0 に固定） */
const flatLimits = (limits: CameraLimits): CameraLimits => ({
  ...limits,
  pitch: { min: 0, max: 0 },
})

/**
 * MapLibre の地図に SpatialViewApi を被せる。
 * 戻り値の destroy は地図を remove する前に呼ぶ。
 */
export const createMapLibreViewApi = (
  map: MapLibreLike,
  options: MapLibreViewApiOptions
): MapLibreViewApi => {
  const {
    reducedMotion = () => false,
    pitchEnabled = true,
    items,
    framePadding = DEFAULT_FRAME_PADDING,
    onCrossfade,
  } = options
  const baseLimits = cameraLimitsOf('map', 'geo')
  const limits = pitchEnabled ? baseLimits : flatLimits(baseLimits)
  let home = clampCamera(options.home, limits)
  const listeners = new Set<
    (camera: CameraState, reason: CameraChangeReason) => void
  >()

  const getCamera = () => readMapCamera(map)

  /** 制約をかけて、transitionPlan どおりに動かす */
  const moveTo = (
    target: CameraState,
    { durationMs, reason = 'program' }: CameraMoveOptions = {}
  ) => {
    const from = getCamera()
    const to = clampCamera(
      pitchEnabled ? target : { ...target, bearing: 0 },
      limits
    )
    const reduced = reducedMotion()
    const plan = transitionPlan(from, to, { reducedMotion: reduced })
    const camera = {
      center: [to.center[0], to.center[1]] as LngLatPair,
      zoom: to.zoom,
      pitch: to.pitch,
      bearing: to.bearing,
    }
    const eventData = { kazeReason: reason }
    // 時間の指定は reduced motion より弱い（減らす設定では常に即時）
    const duration = reduced
      ? 0
      : (durationMs ?? (plan.kind === 'ease' ? plan.durationMs : 0))
    if (plan.kind === 'crossfade' && durationMs === undefined && !reduced) {
      map.jumpTo(camera, eventData)
      onCrossfade?.(plan.durationMs)
      return
    }
    if (duration <= 0) {
      map.jumpTo(camera, eventData)
      return
    }
    map.easeTo(
      {
        ...camera,
        duration,
        easing: plan.kind === 'ease' ? cssEasingFn(plan.easing) : undefined,
      },
      eventData
    )
  }

  const onMoveEnd = (e: MapMoveEndEventLike) => {
    const reason: CameraChangeReason = isReason(e.kazeReason)
      ? e.kazeReason
      : 'user'
    const camera = getCamera()
    // 手で回して北の近くで離したら、北へ吸着する（わずかな傾きの向きは読みにくい）
    if (reason === 'user' && pitchEnabled) {
      const snapped = snapBearing(camera.bearing)
      if (snapped !== camera.bearing) {
        moveTo(
          { ...camera, bearing: snapped },
          {
            reason: 'user',
            durationMs: spatialDuration('follow', reducedMotion()),
          }
        )
        return
      }
    }
    listeners.forEach((listener) => listener(camera, reason))
  }
  map.on('moveend', onMoveEnd)

  const api: MapLibreViewApi = {
    navigation: 'map',
    projection: 'perspective',
    getCamera,
    setCamera: (next, moveOptions) =>
      moveTo({ ...getCamera(), ...next }, moveOptions),
    zoomBy: (steps, moveOptions) => {
      const camera = getCamera()
      moveTo({ ...camera, zoom: camera.zoom + steps }, moveOptions)
    },
    rotateBy: (deg, moveOptions) => {
      if (!pitchEnabled) return
      const camera = getCamera()
      moveTo({ ...camera, bearing: camera.bearing + deg }, moveOptions)
    },
    pitchBy: (deg, moveOptions) => {
      if (!pitchEnabled) return
      const camera = getCamera()
      moveTo({ ...camera, pitch: camera.pitch + deg }, moveOptions)
    },
    panBy: (dx, dy, { durationMs, reason = 'program' } = {}) => {
      const reduced = reducedMotion()
      map.panBy(
        [dx, dy],
        {
          duration: reduced
            ? 0
            : (durationMs ?? spatialDuration('follow', false)),
        },
        { kazeReason: reason }
      )
    },
    resetNorth: ({ topDown, ...moveOptions } = {}) => {
      const camera = getCamera()
      moveTo(
        { ...camera, bearing: 0, pitch: topDown ? 0 : camera.pitch },
        moveOptions
      )
    },
    resetView: (moveOptions = {}) =>
      moveTo(home, { reason: 'reset', ...moveOptions }),
    frame: (ids, { durationMs, reason = 'frame' } = {}) => {
      const bounds = items ? columnBounds(items(), ids) : null
      if (!bounds) {
        moveTo(home, { durationMs, reason })
        return
      }
      const reduced = reducedMotion()
      map.fitBounds(
        bounds,
        {
          padding: framePadding,
          maxZoom: FRAME_MAX_ZOOM,
          duration: reduced
            ? 0
            : (durationMs ?? spatialDuration('focus', false)),
        },
        { kazeReason: reason }
      )
    },
    onMoveEnd: (listener) => {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    setHome: (next) => {
      home = clampCamera(next, limits)
    },
    getHome: () => home,
    destroy: () => {
      map.off('moveend', onMoveEnd)
      listeners.clear()
    },
  }
  return api
}
