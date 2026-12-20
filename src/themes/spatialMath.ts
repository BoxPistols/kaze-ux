/**
 * 空間（3D）の純関数
 *
 * 地図（MapLibre）と three（camera-controls）が同じ規則で視点を縛り、
 * 同じ時間で動くよう、計算はここに 1 つだけ置く。DOM・MUI・three に触れない
 * （DS コア層）。値は spatialTokens.ts から引き、直値を書かない。
 */

import { kazeTokens } from './kazeTokens'
import { mapZoom } from './mapTokens'
import {
  spatialCamera,
  spatialHit,
  spatialLight,
  spatialMotion,
  spatialShadow,
} from './spatialTokens'

import type {
  CameraState,
  CompassPoint,
  DataEncoding,
  SpatialItem,
  SpatialNavigation,
  SpatialPresetName,
  SpatialProjection,
  ViewMode,
} from '../types/spatial'

type Range = { readonly min: number; readonly max: number }

/** 角度・寄りの制約 */
export interface CameraLimits {
  navigation: SpatialNavigation
  projection: SpatialProjection
  pitch: Range
  zoom: Range
  /** 既定の向きから回せる幅（±度）。null なら制約なし */
  bearingFromHome: number | null
}

const clamp = (n: number, min: number, max: number) =>
  Math.min(max, Math.max(min, n))

/** 角度を (-180, 180] に収める */
export const normalizeBearing = (deg: number): number => {
  const r = (((deg % 360) + 540) % 360) - 180
  // -180 は 180 に寄せる（同じ向きを 2 通りに書かない）
  return r === -180 ? 180 : r
}

/** from から to へ回るときの最短の差（-180, 180] */
export const shortestBearingDelta = (from: number, to: number): number =>
  normalizeBearing(to - from)

/** 北から bearingSnap 以内なら北へ吸着する */
export const snapBearing = (
  bearing: number,
  snap: number = spatialCamera.bearingSnap
): number => {
  const b = normalizeBearing(bearing)
  return Math.abs(b) <= snap ? 0 : b
}

/**
 * 動かし方と符号化から制約を決める。
 * - map: pitch 0〜60、zoom は地図の範囲、向きは自由
 * - orbit + compare: 正射影。真上から iso まで（pitch 60 まで）、向きは ±45
 * - orbit + shape: 正射影。正面・側面のため pitch 90 まで、向きは自由
 * - orbit + 遠近（progress など）: pitch 15〜80、距離 1.5〜6r、向きは ±45
 */
export const cameraLimitsOf = (
  navigation: SpatialNavigation,
  encoding: DataEncoding
): CameraLimits => {
  const projection = spatialCamera.projection[encoding]
  if (navigation === 'map') {
    return {
      navigation,
      projection,
      pitch: spatialCamera.pitch,
      zoom: spatialCamera.zoom,
      bearingFromHome: null,
    }
  }
  const { orbit } = spatialCamera
  if (projection === 'orthographic') {
    const isShape = encoding === 'shape'
    return {
      navigation,
      projection,
      pitch: isShape
        ? {
            min: spatialCamera.preset.top.pitch,
            max: spatialCamera.preset.front.pitch,
          }
        : spatialCamera.pitch,
      zoom: orbit.orthoZoom,
      bearingFromHome: isShape ? null : orbit.bearingFromHome,
    }
  }
  return {
    navigation,
    projection,
    pitch: orbit.pitch,
    zoom: orbit.distance,
    bearingFromHome: orbit.bearingFromHome,
  }
}

/** 制約の中へ収める。roll は持たない（常に 0） */
export const clampCamera = (
  camera: CameraState,
  limits: CameraLimits,
  homeBearing = 0
): CameraState => {
  let bearing = normalizeBearing(camera.bearing)
  if (limits.bearingFromHome !== null) {
    const delta = clamp(
      shortestBearingDelta(homeBearing, bearing),
      -limits.bearingFromHome,
      limits.bearingFromHome
    )
    bearing = normalizeBearing(homeBearing + delta)
  }
  return {
    pitch: clamp(camera.pitch, limits.pitch.min, limits.pitch.max),
    bearing,
    zoom: clamp(camera.zoom, limits.zoom.min, limits.zoom.max),
    center: camera.center,
  }
}

/** 2 つの視点が同じか（浮動小数の誤差は無視する） */
export const sameCamera = (a: CameraState, b: CameraState, eps = 1e-6) =>
  Math.abs(a.pitch - b.pitch) < eps &&
  Math.abs(shortestBearingDelta(a.bearing, b.bearing)) < eps &&
  Math.abs(a.zoom - b.zoom) < eps &&
  Math.abs(a.center[0] - b.center[0]) < eps &&
  Math.abs(a.center[1] - b.center[1]) < eps

/**
 * 視点の移動にかける時間（ms）。
 * 回転は maxRotateSpeed（90°/s）、傾きは maxPitchSpeed（45°/s）を超えないよう
 * 時間を伸ばし、flyMax で頭打ちにする。回転量が crossfadeAboveDeg を超えるなら、
 * 飛ばずに crossfade の時間を返す（遠回りの回転は酔う）。
 * baseMs は回転が小さいときの下限（寄る・ずらすだけの移動）。
 */
export const cameraTransitionMs = (
  from: Pick<CameraState, 'pitch' | 'bearing'>,
  to: Pick<CameraState, 'pitch' | 'bearing'>,
  options: { reducedMotion?: boolean; baseMs?: number } = {}
): number => {
  if (options.reducedMotion) return 0
  const rotate = Math.abs(shortestBearingDelta(from.bearing, to.bearing))
  if (rotate > spatialMotion.crossfadeAboveDeg) return spatialMotion.crossfade
  const pitch = Math.abs(to.pitch - from.pitch)
  const needed = Math.max(
    (rotate / spatialMotion.maxRotateSpeed) * 1000,
    (pitch / spatialMotion.maxPitchSpeed) * 1000,
    options.baseMs ?? spatialMotion.follow
  )
  return Math.round(Math.min(needed, spatialMotion.flyMax))
}

/** 視点の移り方 */
export type TransitionPlan =
  /** 結果へ直接切り替える（reduced motion・同じ視点） */
  | { kind: 'jump'; durationMs: 0; to: CameraState }
  /** 補間して動く */
  | { kind: 'ease'; durationMs: number; easing: string; to: CameraState }
  /** 溶かして切り替える（遠回りの回転） */
  | { kind: 'crossfade'; durationMs: number; to: CameraState }

/**
 * from から to への移り方を決める。to は呼ぶ側で clampCamera を通しておく。
 * MapLibre なら jump → jumpTo、ease → easeTo、crossfade → 平面の重ね合わせ。
 */
export const transitionPlan = (
  from: CameraState,
  to: CameraState,
  options: { reducedMotion?: boolean; baseMs?: number } = {}
): TransitionPlan => {
  if (options.reducedMotion || sameCamera(from, to)) {
    return { kind: 'jump', durationMs: 0, to }
  }
  const rotate = Math.abs(shortestBearingDelta(from.bearing, to.bearing))
  if (rotate > spatialMotion.crossfadeAboveDeg) {
    return { kind: 'crossfade', durationMs: spatialMotion.crossfade, to }
  }
  return {
    kind: 'ease',
    durationMs: cameraTransitionMs(from, to, options),
    easing: kazeTokens.motion.ease.kaze,
    to,
  }
}

/** 符号化と表示の切り替えから決まる既定の視点 */
export interface DefaultView {
  camera: CameraState
  projection: SpatialProjection
  navigation: SpatialNavigation
  /** 利用者が視点を動かせるか（progress は固定） */
  interactive: boolean
  preset: SpatialPresetName
}

/** 外接球が画角に収まる距離（半径 r の倍率）。fov 36.87 で約 3.16 */
export const fitDistance = (fovDeg: number = spatialCamera.fov): number =>
  1 / Math.sin(((fovDeg / 2) * Math.PI) / 180)

/**
 * 既定の視点。data は平面（top）が既定で、spatial を選んだときだけ傾ける。
 * table は視点を持たないので flat と同じ値を返す。
 */
export const defaultViewOf = (
  encoding: DataEncoding,
  mode: ViewMode = 'flat'
): DefaultView => {
  const spatial = mode === 'spatial'
  const projection = spatialCamera.projection[encoding]
  const center: readonly [number, number] = [0, 0]

  if (encoding === 'geo') {
    const preset: SpatialPresetName = spatial ? 'tilted' : 'top'
    return {
      camera: { ...spatialCamera.preset[preset], zoom: mapZoom.region, center },
      projection,
      navigation: 'map',
      interactive: true,
      preset,
    }
  }
  if (encoding === 'progress') {
    // 道のりは固定の斜め視点。動かさない
    const limits = cameraLimitsOf('orbit', encoding)
    const preset: SpatialPresetName = 'oblique'
    return {
      camera: clampCamera(
        { ...spatialCamera.preset[preset], zoom: fitDistance(), center },
        limits,
        spatialCamera.preset[preset].bearing
      ),
      projection,
      navigation: 'orbit',
      interactive: false,
      preset,
    }
  }
  const preset: SpatialPresetName = spatial ? 'iso' : 'top'
  return {
    camera: { ...spatialCamera.preset[preset], zoom: 1, center },
    projection,
    navigation: 'orbit',
    interactive: true,
    preset,
  }
}

/** 視点の状態（useReducer 用） */
export interface CameraReducerState {
  camera: CameraState
  home: CameraState
  limits: CameraLimits
}

export type CameraAction =
  | { type: 'set'; camera: Partial<CameraState> }
  | { type: 'zoomBy'; steps: number }
  | { type: 'rotateBy'; deg: number }
  | { type: 'pitchBy'; deg: number }
  | { type: 'panBy'; dx: number; dy: number }
  | { type: 'preset'; name: SpatialPresetName }
  | { type: 'resetNorth'; topDown?: boolean }
  | { type: 'reset' }
  /** ドラッグを離した。北の近くなら吸着する */
  | { type: 'release' }

/** zoom の向き。map と正射影は大きいほど寄り、遠近の orbit は距離なので逆 */
const zoomSign = (limits: CameraLimits) =>
  limits.navigation === 'orbit' && limits.projection === 'perspective' ? -1 : 1

/**
 * 視点の状態遷移。どの操作の結果も必ず clampCamera を通す。
 * 値が変わらなければ同じ state を返す（再描画させない）。
 */
export const cameraReducer = (
  state: CameraReducerState,
  action: CameraAction
): CameraReducerState => {
  const { camera, home, limits } = state
  let next: CameraState
  switch (action.type) {
    case 'set':
      next = { ...camera, ...action.camera }
      break
    case 'zoomBy': {
      // 遠近の orbit は距離を倍率で縮める（1 段で 2 倍寄る）
      next =
        zoomSign(limits) < 0
          ? { ...camera, zoom: camera.zoom / 2 ** action.steps }
          : limits.navigation === 'map'
            ? { ...camera, zoom: camera.zoom + action.steps }
            : { ...camera, zoom: camera.zoom * 2 ** action.steps }
      break
    }
    case 'rotateBy':
      next = { ...camera, bearing: camera.bearing + action.deg }
      break
    case 'pitchBy':
      next = { ...camera, pitch: camera.pitch + action.deg }
      break
    case 'panBy':
      next = {
        ...camera,
        center: [camera.center[0] + action.dx, camera.center[1] + action.dy],
      }
      break
    case 'preset': {
      const p = spatialCamera.preset[action.name]
      next = { ...camera, pitch: p.pitch, bearing: p.bearing }
      break
    }
    case 'resetNorth':
      next = {
        ...camera,
        bearing: 0,
        pitch: action.topDown ? limits.pitch.min : camera.pitch,
      }
      break
    case 'reset':
      next = home
      break
    case 'release':
      next =
        limits.navigation === 'map'
          ? { ...camera, bearing: snapBearing(camera.bearing) }
          : camera
      break
  }
  const clamped = clampCamera(next, limits, home.bearing)
  return sameCamera(clamped, camera) ? state : { ...state, camera: clamped }
}

/** 既定の視点にいるか（リセットの有効・無効に使う） */
export const isAtHome = (state: CameraReducerState): boolean =>
  sameCamera(state.camera, state.home)

/**
 * ] と [ で巡回する順。画面の上から下、左から右（読む順）。
 * 位置は向き（bearing）だけ回して画面の向きに合わせる。
 * 位置の無いもの・押せないものは後ろへ（押せないものは除く）。
 */
export const traversalOrder = (
  items: readonly SpatialItem[],
  bearing = 0
): SpatialItem[] => {
  // 画面の上は向き bearing の方角（時計回り）。上成分 = 位置 · (sin, cos)
  const rad = (bearing * Math.PI) / 180
  const cos = Math.cos(rad)
  const sin = Math.sin(rad)
  const indexed = items
    .map((item, index) => ({ item, index }))
    .filter(({ item }) => !item.disabled)
  const placed = indexed.filter(({ item }) => item.position)
  const unplaced = indexed.filter(({ item }) => !item.position)
  const screen = (p: readonly [number, number]) => ({
    x: p[0] * cos - p[1] * sin,
    // 北（奥）を画面の上にする
    y: p[0] * sin + p[1] * cos,
  })
  placed.sort((a, b) => {
    const pa = screen(a.item.position as readonly [number, number])
    const pb = screen(b.item.position as readonly [number, number])
    if (Math.abs(pa.y - pb.y) > 1e-9) return pb.y - pa.y
    if (Math.abs(pa.x - pb.x) > 1e-9) return pa.x - pb.x
    return a.index - b.index
  })
  return [...placed, ...unplaced].map(({ item }) => item)
}

/** 当たり判定の大きさ */
export interface HitRadius {
  /** 見た目の半径（px） */
  projectedRadiusPx: number
  /** 押せる半径（px）。見た目が小さくても 24 / 44 の半分を下回らない */
  hitRadiusPx: number
  /** 押せる半径をワールドの長さに戻したもの（HitProxy の大きさ） */
  worldHitRadius: number
}

export type ProjectionInput =
  | {
      projection: 'perspective'
      /** カメラから対象までの距離（ワールド） */
      distance: number
      viewportHeightPx: number
      fovDeg?: number
    }
  | {
      projection: 'orthographic'
      /** ワールド 1 単位が画面で何 px か */
      pxPerUnit: number
    }

/**
 * 画面上の大きさから当たり判定を決める。
 * 遠くの対象ほど小さく見えるので、押せる大きさを画面の px で保証する。
 */
export const projectedHitRadius = (
  worldRadius: number,
  input: ProjectionInput,
  pointer: 'fine' | 'coarse' = 'fine'
): HitRadius => {
  const pxPerUnit =
    input.projection === 'orthographic'
      ? input.pxPerUnit
      : input.viewportHeightPx /
        2 /
        (Math.max(input.distance, 1e-6) *
          Math.tan((((input.fovDeg ?? spatialCamera.fov) / 2) * Math.PI) / 180))
  const projectedRadiusPx = worldRadius * pxPerUnit
  const hitRadiusPx = Math.max(projectedRadiusPx, spatialHit[pointer] / 2)
  return {
    projectedRadiusPx,
    hitRadiusPx,
    worldHitRadius: pxPerUnit > 0 ? hitRadiusPx / pxPerUnit : worldRadius,
  }
}

const COMPASS_POINTS: readonly CompassPoint[] = [
  'N',
  'NNE',
  'NE',
  'ENE',
  'E',
  'ESE',
  'SE',
  'SSE',
  'S',
  'SSW',
  'SW',
  'WSW',
  'W',
  'WNW',
  'NW',
  'NNW',
]

/** 向き（度）を 16 方位へ。文言は messages.spatial.compass で引く */
export const compassPoint = (bearing: number): CompassPoint => {
  const deg = (((bearing % 360) + 360) % 360) / 22.5
  return COMPASS_POINTS[Math.round(deg) % 16]
}

/**
 * CSS の cubic-bezier を時間 → 進み具合の関数にする（three の補間に使う）。
 * x から t を Newton 法で求め、収束しなければ二分法に切り替える。
 */
export const cubicBezierFn = (
  x1: number,
  y1: number,
  x2: number,
  y2: number
): ((t: number) => number) => {
  const cx = 3 * x1
  const bx = 3 * (x2 - x1) - cx
  const ax = 1 - cx - bx
  const cy = 3 * y1
  const by = 3 * (y2 - y1) - cy
  const ay = 1 - cy - by
  const sampleX = (t: number) => ((ax * t + bx) * t + cx) * t
  const sampleY = (t: number) => ((ay * t + by) * t + cy) * t
  const slopeX = (t: number) => (3 * ax * t + 2 * bx) * t + cx

  const solveT = (x: number) => {
    let t = x
    for (let i = 0; i < 8; i++) {
      const err = sampleX(t) - x
      if (Math.abs(err) < 1e-7) return t
      const d = slopeX(t)
      if (Math.abs(d) < 1e-6) break
      t -= err / d
    }
    let lo = 0
    let hi = 1
    t = x
    for (let i = 0; i < 40; i++) {
      const v = sampleX(t)
      if (Math.abs(v - x) < 1e-7) return t
      if (v < x) lo = t
      else hi = t
      t = (lo + hi) / 2
    }
    return t
  }

  return (progress: number) => {
    if (progress <= 0) return 0
    if (progress >= 1) return 1
    return sampleY(solveT(progress))
  }
}

/** 'cubic-bezier(a, b, c, d)' を関数にする。読めなければ線形 */
export const cssEasingFn = (css: string): ((t: number) => number) => {
  const m = css.match(
    /cubic-bezier\(\s*([-\d.]+)\s*,\s*([-\d.]+)\s*,\s*([-\d.]+)\s*,\s*([-\d.]+)\s*\)/
  )
  if (!m) return (t) => Math.min(1, Math.max(0, t))
  return cubicBezierFn(Number(m[1]), Number(m[2]), Number(m[3]), Number(m[4]))
}

/** 方位・仰角（度）から、光の来る向きの単位ベクトル [x, y, z]（y が上、-z が奥） */
export const lightDirection = (
  azimuth: number,
  elevation: number
): [number, number, number] => {
  const az = (azimuth * Math.PI) / 180
  const el = (elevation * Math.PI) / 180
  return [
    Math.sin(az) * Math.cos(el),
    Math.sin(el),
    Math.cos(az) * Math.cos(el),
  ]
}

/** resolveSpatialLighting に渡す素の色（MUI の palette に依存しない） */
export interface SpatialLightingInput {
  mode: 'light' | 'dark'
  /** 縁の光の色（palette.primary.light 相当） */
  rimColor: string
  /** 空の色（palette.background.default 相当） */
  skyColor: string
  /** 地の色（mapGround[mode] 相当） */
  groundColor: string
}

export interface ResolvedLight {
  color: string
  intensity: number
  direction: [number, number, number]
}

export interface SpatialLighting {
  key: ResolvedLight
  fill: ResolvedLight
  rim: ResolvedLight
  hemisphere: { sky: string; ground: string; intensity: number }
  ambientMin: number
  toneMapping: 'ACESFilmic'
  shadow: { color: string; opacity: number; contactOpacity: number }
}

/**
 * decor の光を、mode と素の色から組み立てる。data では使わない（無照明）。
 * テーマ（6 種）の違いは呼ぶ側が色として渡す。
 */
export const resolveSpatialLighting = (
  input: SpatialLightingInput
): SpatialLighting => {
  const { mode } = input
  const { key, fill, rim, hemisphere } = spatialLight
  return {
    key: {
      color: key.color,
      intensity: key.intensity[mode],
      direction: lightDirection(key.azimuth, key.elevation),
    },
    fill: {
      color: key.color,
      intensity: fill.intensity,
      direction: lightDirection(fill.azimuth, fill.elevation),
    },
    rim: {
      color: input.rimColor,
      intensity: rim.intensity[mode],
      direction: lightDirection(rim.azimuth, rim.elevation),
    },
    hemisphere: {
      sky: input.skyColor,
      ground: input.groundColor,
      intensity: Math.max(hemisphere.intensity[mode], spatialLight.ambientMin),
    },
    ambientMin: spatialLight.ambientMin,
    toneMapping: spatialLight.toneMapping.decor,
    shadow: {
      color: `rgb(${spatialShadow.cast.rgb[mode]})`,
      opacity: spatialShadow.cast.opacity[mode],
      contactOpacity: spatialShadow.contact.opacity[mode],
    },
  }
}
