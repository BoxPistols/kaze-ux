/**
 * JourneyScene3D — 道のり（progress）の立体
 *
 * 殻（JourneyScene）から `/* @__PURE__ *\/ lazy(() => import(...))` でだけ読む。
 * allowWebGL があり、tier が medium 以上・画面内・idle のときだけ読まれる。
 *
 * - 遠近。固定の斜め視点（oblique）で、利用者の操作は受けない
 * - 地面と格子（GroundGrid）、道の帯、進んだ区間は実線・残りは破線（mapRoute）
 * - 発地と届け先は製品の基本立体（logistics は四面体、eats は立方体）
 * - いまの位置は Html のアイコン（DOM）。名札も Html
 * - 接地影は ContactShadows（frames=1。最初の 1 回だけ描く）
 * - 光は置かない（data は無照明・面係数の頂点色）
 */

import { useThree } from '@react-three/fiber'
import { useEffect, useMemo, type ReactNode } from 'react'
import {
  BoxGeometry,
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  TetrahedronGeometry,
  type PerspectiveCamera,
} from 'three'

import { kazeTokens } from '@/themes/kazeTokens'
import { mapRoute, mapRouteDashFrames } from '@/themes/mapTokens'
import {
  spatialCamera,
  spatialDepth,
  spatialShadow,
  spatialWorld,
} from '@/themes/spatialTokens'
import type { RenderTier } from '@/types/spatial'

import {
  JOURNEY_VIEW,
  JOURNEY_WORLD_UNIT,
  journeyPoint,
  journeyWorldPoint,
  journeyWorldSegment,
} from '../../journey/journeyPath'
import { ContactShadows, Html, Line } from '../drei'
import { GroundGrid } from '../GroundGrid'
import { Label3D } from '../Label3D'
import { applyFaceShade, useDataMaterial } from '../materials'
import { SceneCanvas } from '../SceneCanvas'

import type { SceneTheme } from '../../core/sceneTheme'
import type { JourneyCarrier, JourneyStage } from '../../journey/journeyTypes'

/** 道の幅（ワールド）。図の道幅（中央で約 18px）に合わせる */
const ROAD_WIDTH = 18 * JOURNEY_WORLD_UNIT
/** 目印の基本立体の大きさ（ワールド） */
const LANDMARK_SIZE = 0.5
/** いまの位置の印を浮かせる高さ */
const MARKER_LIFT = 0.45
/** 運ぶものと製品の基本立体 */
const WORLD_OF: Record<JourneyCarrier, keyof typeof spatialWorld> = {
  truck: 'logistics',
  scooter: 'eats',
}

/**
 * 画面に収めたい点（ワールド）。道の帯の両縁・目印の上端・名札の位置・
 * いまの位置の印。遠近では手前ほど大きく写るので、外接の箱ではなく
 * 点そのものを写して確かめる
 */
const FIT_POINTS: readonly (readonly [number, number, number])[] = (() => {
  const points = journeyWorldSegment(0, 1)
  const half = ROAD_WIDTH / 2
  const out: [number, number, number][] = []
  points.forEach(([x, z]) => {
    out.push([x - half, 0, z - half], [x + half, 0, z + half])
    out.push([x, MARKER_LIFT, z])
  })
  const ends = [points[0], points[points.length - 1]]
  ends.forEach(([x, z]) => {
    // 名札（2 行）の上端と、目印の立体の足もと（前後左右）まで含める
    out.push(
      [x, LANDMARK_SIZE + 0.35 + 0.5, z],
      [x - 0.9, 0, z],
      [x + 0.9, 0, z],
      [x, 0, z - 0.6],
      [x, 0, z + 0.6]
    )
  })
  return out
})()

/** 道の中心（注視点） */
const ROAD_CENTER = (() => {
  const points = journeyWorldSegment(0, 1)
  const xs = points.map(([x]) => x)
  const zs = points.map(([, z]) => z)
  return [
    (Math.max(...xs) + Math.min(...xs)) / 2,
    (Math.max(...zs) + Math.min(...zs)) / 2,
  ] as const
})()

/** 画面の縁に残す余白（正規化座標。1 が縁）。名札と印が縁で切れないように */
const FRAME_FILL = 0.86

export interface JourneyCameraPose {
  position: [number, number, number]
  target: [number, number, number]
}

/** 注視点から距離 distance だけ引いた視点の位置 */
const poseAt = (
  distance: number,
  pitchRad: number,
  thetaRad: number,
  target: readonly [number, number]
): [number, number, number] => [
  target[0] + distance * Math.sin(pitchRad) * Math.sin(thetaRad),
  distance * Math.cos(pitchRad),
  target[1] + distance * Math.sin(pitchRad) * Math.cos(thetaRad),
]

/**
 * 点を視点から写したときの正規化座標の最大値（x は横、y は縦）。
 * three を使わずに、視点の基底（前・右・上）へ射影して求める（純関数）
 */
const projectedExtent = (
  position: readonly [number, number, number],
  target: readonly [number, number, number],
  halfH: number,
  halfV: number
) => {
  const f = [
    target[0] - position[0],
    target[1] - position[1],
    target[2] - position[2],
  ]
  const fl = Math.hypot(f[0], f[1], f[2])
  const fw = [f[0] / fl, f[1] / fl, f[2] / fl]
  // 右 = 前 × 上(0,1,0)
  const rl = Math.hypot(fw[2], fw[0]) || 1
  const right = [-fw[2] / rl, 0, fw[0] / rl]
  // 上 = 右 × 前
  const up = [
    right[1] * fw[2] - right[2] * fw[1],
    right[2] * fw[0] - right[0] * fw[2],
    right[0] * fw[1] - right[1] * fw[0],
  ]
  let maxX = 0
  let maxY = 0
  for (const p of FIT_POINTS) {
    const v = [p[0] - position[0], p[1] - position[1], p[2] - position[2]]
    const depth = v[0] * fw[0] + v[1] * fw[1] + v[2] * fw[2]
    if (depth <= 0) return { x: Infinity, y: Infinity }
    const x = (v[0] * right[0] + v[1] * right[1] + v[2] * right[2]) / depth
    const y = (v[0] * up[0] + v[1] * up[1] + v[2] * up[2]) / depth
    maxX = Math.max(maxX, Math.abs(x) / halfH)
    maxY = Math.max(maxY, Math.abs(y) / halfV)
  }
  return { x: maxX, y: maxY }
}

/**
 * 固定の斜め視点。spatialCamera.preset.oblique の角度で、道の全体
 * （帯・目印・名札・いまの位置）が画面に収まる距離まで引く。
 * 遠近では手前が大きく写るので、点を実際に写して二分探索で決める。
 * pitch 0 が真上、bearing 0 が北（奥 = -z）を向く。
 */
export const journeyCameraPose = (aspect: number): JourneyCameraPose => {
  const { pitch, bearing } = spatialCamera.preset.oblique
  const p = (pitch * Math.PI) / 180
  const theta = (-bearing * Math.PI) / 180
  const halfV = Math.tan(((spatialCamera.fov / 2) * Math.PI) / 180)
  const halfH = halfV * Math.max(0.1, aspect)
  const target = [ROAD_CENTER[0], 0, ROAD_CENTER[1]] as [number, number, number]
  const fits = (distance: number) => {
    const extent = projectedExtent(
      poseAt(distance, p, theta, ROAD_CENTER),
      target,
      halfH,
      halfV
    )
    return extent.x <= FRAME_FILL && extent.y <= FRAME_FILL
  }
  let lo = 1
  let hi = 400
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2
    if (fits(mid)) hi = mid
    else lo = mid
  }
  return { position: poseAt(hi, p, theta, ROAD_CENTER), target }
}

/** 視点を置く（操作は受けない。寸法が変わったら置き直す） */
const FixedCamera = () => {
  const camera = useThree((s) => s.camera)
  const size = useThree((s) => s.size)
  const invalidate = useThree((s) => s.invalidate)
  useEffect(() => {
    const aspect = size.height > 0 ? size.width / size.height : 1
    const pose = journeyCameraPose(aspect)
    camera.position.set(...pose.position)
    camera.lookAt(...pose.target)
    if ((camera as PerspectiveCamera).isPerspectiveCamera) {
      const perspective = camera as PerspectiveCamera
      perspective.fov = spatialCamera.fov
      perspective.near = 0.1
      perspective.far = 200
      perspective.updateProjectionMatrix()
    }
    invalidate()
  }, [camera, size.width, size.height, invalidate])
  return null
}

/** 道の帯（路面）。進む向きに直角に道幅の半分ずつ広げた三角形の帯 */
export const createRoadGeometry = (width: number = ROAD_WIDTH) => {
  const points = journeyWorldSegment(0, 1)
  const half = width / 2
  const positions: number[] = []
  points.forEach(([x, z], i) => {
    const [px, pz] = points[Math.max(0, i - 1)]
    const [nx, nz] = points[Math.min(points.length - 1, i + 1)]
    const dx = nx - px
    const dz = nz - pz
    const len = Math.hypot(dx, dz) || 1
    const ox = (-dz / len) * half
    const oz = (dx / len) * half
    positions.push(x + ox, 0, z + oz, x - ox, 0, z - oz)
  })
  const index: number[] = []
  for (let i = 0; i < points.length - 1; i++) {
    const a = i * 2
    index.push(a, a + 2, a + 1, a + 1, a + 2, a + 3)
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geometry.setIndex(index)
  geometry.computeVertexNormals()
  return geometry
}

/** 基本立体（底面が y=0 に乗る・面係数の頂点色つき） */
export const createLandmarkGeometry = (carrier: JourneyCarrier) => {
  const shape = spatialWorld[WORLD_OF[carrier]]
  const geometry =
    shape === 'tetrahedron'
      ? new TetrahedronGeometry(LANDMARK_SIZE * 0.7)
      : new BoxGeometry(LANDMARK_SIZE, LANDMARK_SIZE, LANDMARK_SIZE)
  geometry.computeBoundingBox()
  const minY = geometry.boundingBox?.min.y ?? 0
  geometry.translate(0, -minY, 0)
  return applyFaceShade(geometry)
}

/** 殻（MUI のテーマ）から渡す色。半透明は地に合成した不透明の色で渡す */
export interface JourneySceneColors {
  road: string
  traveled: string
  remaining: string
  landmark: string
  reached: string
  marker: string
  markerText: string
  markerBorder: string
  markerShadow: string
}

export interface JourneySceneContentProps {
  /** 表示する位置（殻が補間した値） */
  progress: number
  stage: JourneyStage
  carrier: JourneyCarrier
  originLabel: string
  destinationLabel: string
  sceneTheme: SceneTheme
  colors: JourneySceneColors
  /** いまの位置のアイコン（殻が DS のアイコンを渡す） */
  markerIcon: ReactNode
  /** Html（名札・印）を描くか（テストでは DOM を持たないので切る） */
  html?: boolean
  /** 接地影を描くか（テストでは切る） */
  shadows?: boolean
}

const Landmark = ({
  geometry,
  at,
  color,
}: {
  geometry: BufferGeometry
  at: readonly [number, number]
  color: string
}) => {
  const material = useDataMaterial(color, { vertexColors: true })
  return (
    <mesh
      geometry={geometry}
      material={material}
      position={[at[0], 0, at[1]]}
      renderOrder={spatialDepth.layer.target}
    />
  )
}

/** Canvas の中身（テストでは test-renderer に直接渡す） */
export const JourneySceneContent = ({
  progress,
  stage,
  carrier,
  originLabel,
  destinationLabel,
  sceneTheme,
  colors,
  markerIcon,
  html = true,
  shadows = true,
}: JourneySceneContentProps) => {
  const invalidate = useThree((s) => s.invalidate)
  const road = useMemo(() => createRoadGeometry(), [])
  useEffect(() => () => road.dispose(), [road])
  const landmark = useMemo(() => createLandmarkGeometry(carrier), [carrier])
  useEffect(() => () => landmark.dispose(), [landmark])
  const roadMaterial = useDataMaterial(colors.road)
  const landmarkColor = opaque(colors.landmark)
  const reachedColor = opaque(colors.reached)

  const start = journeyWorldPoint(journeyPoint(0))
  const goal = journeyWorldPoint(journeyPoint(1))
  const here = journeyWorldPoint(journeyPoint(progress))
  const traveled = useMemo(
    () => toLine(journeyWorldSegment(0, progress)),
    [progress]
  )
  const remaining = useMemo(
    () => toLine(journeyWorldSegment(progress, 1)),
    [progress]
  )
  const [, gap, dash] = mapRouteDashFrames[0]
  const unit = ROAD_WIDTH / 6

  // 位置が変われば 1 枚描き直す（demand は頼まれるまで描かない）
  useEffect(() => {
    invalidate()
  }, [progress, stage, invalidate])

  return (
    <>
      <FixedCamera />
      <GroundGrid size={24} divisions={24} theme={sceneTheme} />
      <mesh
        geometry={road}
        material={roadMaterial}
        position={[0, 0.004, 0]}
        renderOrder={spatialDepth.layer.route}
      />
      {remaining.length > 1 && (
        <Line
          points={remaining}
          color={colors.remaining}
          lineWidth={mapRoute.remaining.width}
          transparent
          opacity={mapRoute.remaining.opacity}
          dashed
          dashSize={dash * unit}
          gapSize={gap * unit}
          toneMapped={false}
          renderOrder={spatialDepth.layer.route}
        />
      )}
      {traveled.length > 1 && (
        <Line
          points={traveled}
          color={colors.traveled}
          lineWidth={mapRoute.traveled.width}
          transparent
          opacity={mapRoute.traveled.opacity}
          toneMapped={false}
          renderOrder={spatialDepth.layer.route}
        />
      )}
      <Landmark geometry={landmark} at={start} color={landmarkColor} />
      <Landmark
        geometry={landmark}
        at={goal}
        color={stage === 'arrived' ? reachedColor : landmarkColor}
      />
      {shadows && (
        <ContactShadows
          frames={1}
          position={[0, 0.002, 0]}
          scale={[24, 12]}
          far={2}
          blur={LANDMARK_SIZE * spatialShadow.contact.blurRatio}
          opacity={spatialShadow.contact.opacity[sceneTheme.mode]}
          color={`rgb(${kazeTokens.shadowRgb[sceneTheme.mode]})`}
        />
      )}
      {html && (
        <>
          <Label3D
            position={[start[0], LANDMARK_SIZE + 0.35, start[1]]}
            theme={sceneTheme.label}>
            {originLabel}
          </Label3D>
          <Label3D
            position={[goal[0], LANDMARK_SIZE + 0.35, goal[1]]}
            theme={sceneTheme.label}>
            {destinationLabel}
          </Label3D>
          <group position={[here[0], MARKER_LIFT, here[1]]}>
            <Html
              center
              zIndexRange={[
                spatialDepth.layer.target,
                spatialDepth.layer.ground,
              ]}
              pointerEvents='none'>
              {/* aria-hidden は中の要素に付ける（Html の props は three へ流れて落ちる） */}
              <span
                aria-hidden='true'
                data-journey-marker={stage}
                style={{
                  display: 'grid',
                  placeItems: 'center',
                  width: 36,
                  height: 36,
                  borderRadius: '50%',
                  background: colors.marker,
                  color: colors.markerText,
                  boxShadow: `${colors.markerShadow}, 0 0 0 1px ${colors.markerBorder}`,
                }}>
                {markerIcon}
              </span>
            </Html>
          </group>
        </>
      )}
    </>
  )
}

/** three の Color は透明度を持てない。万一 rgba が来ても不透明に読む */
const opaque = (color: string) => `#${new Color(color).getHexString()}`

/** 地面上の点列を、少し浮かせた 3 次元の点列にする（地面とちらつかない） */
const toLine = (points: [number, number][]): [number, number, number][] =>
  points.map(([x, z]) => [x, 0.02, z])

export interface JourneyScene3DProps extends Omit<
  JourneySceneContentProps,
  'html' | 'shadows'
> {
  /** canvas の枠の id（殻の ctx.budgetId） */
  canvasId: string
  tier: RenderTier
  /** 画面内かつタブが見えているか（ctx.active） */
  active: boolean
  onReady?: () => void
  onLost?: () => void
  /** 段を下げて WebGL で描かなくなった（殻が平面・静止画へ戻す） */
  onDeclined?: () => void
}

/** 道のり（遠近の WebGL）。殻の renderSpatial から lazy で読む */
export const JourneyScene3D = ({
  canvasId,
  tier,
  active,
  onReady,
  onLost,
  onDeclined,
  ...content
}: JourneyScene3DProps) => (
  <SceneCanvas
    id={canvasId}
    intent='data'
    tier={tier}
    active={active}
    camera={{
      position: journeyCameraPose(JOURNEY_VIEW.width / JOURNEY_VIEW.height)
        .position,
    }}
    onReady={onReady}
    onLost={onLost}
    onDeclined={onDeclined}>
    <JourneySceneContent {...content} />
  </SceneCanvas>
)
