/**
 * WindScene — 意匠（decor）の立体「風の庭」
 *
 * 殻（DecorStage）から `/* @__PURE__ *\/ lazy(() => import(...))` でだけ読む。
 * tier が medium 以上・画面内・idle・動きを減らさない、のときだけ読まれる。
 *
 * - 構図は DepthStack と同じ decorScenes（和紙の層・浅葱の風・基本立体・墨の稜線）。
 *   層の奥行き（depth）を高さに読み替える（hero の視点は真上に近いので、高いほど手前）
 * - 光は KazeLighting、材質は kaze の washi（紙・風の帯）と sumi（基本立体）。金属感 0.1 以下
 * - 風の帯は InstancedMesh（なめらかな曲線の区間ごとに 1 インスタンス）
 * - 接地影は ContactShadows（frames=1。最初の 1 回だけ描く）
 * - 視点は spatialCamera.preset.hero で固定。操作は受けない
 * - 動き: ゆっくり回る（spatialDecor.maxRotateDegPerSec 以下）。30fps に間引き、
 *   動き始めて 5 秒（spatialDecor.autoStopMs）で止め、frameloop を never にする。
 *   reduced では 1 枚描いて止める
 * - マウス・ペン（pointer: fine）のときだけ、ポインタに合わせて ±6° の視差。
 *   動かしている間だけ描き直し、止まれば never に戻る
 */

import { useFrame, useThree } from '@react-three/fiber'
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MutableRefObject,
  type ReactNode,
} from 'react'
import {
  BoxGeometry,
  CylinderGeometry,
  Matrix4,
  Object3D,
  PlaneGeometry,
  SphereGeometry,
  TetrahedronGeometry,
  type BufferGeometry,
  type Group,
  type InstancedMesh,
  type PerspectiveCamera,
} from 'three'

import { kazeTokens } from '@/themes/kazeTokens'
import {
  spatialCamera,
  spatialDecor,
  spatialMaterial,
  spatialShadow,
} from '@/themes/spatialTokens'
import type { RenderTier } from '@/types/spatial'

import {
  FINE_POINTER_QUERY,
  useMediaQueryMatch,
} from '../../core/hooks/useMediaQueryMatch'
import { tiltFromPointer } from '../../core/hooks/usePointerTilt'
import { mixColor } from '../../core/sceneTheme'
import {
  DECOR_VIEWBOX,
  DECOR_WIND_MAX_OPACITY,
  maxDepthOf,
  paperColorAt,
  sampleSmooth,
  type DecorPalette,
  type DecorPaperLayer,
  type DecorScene,
  type DecorSolidLayer,
  type DecorWindLayer,
} from '../../decor/decorScenes'
import { ContactShadows, Edges, Line } from '../drei'
import { KazeLighting } from '../KazeLighting'
import { useKazeMaterial } from '../materials'
import { SceneCanvas } from '../SceneCanvas'
import { useThrottledFrameLoop } from '../useThrottledInvalidate'

import type { SceneTheme } from '../../core/sceneTheme'

/** viewBox の 100 を 1 とする */
const WORLD_PER_UNIT = 1 / 100
/** 層 1 段の高さ（ワールド） */
const LAYER_RISE = 0.16
/** 紙の厚み（ワールド） */
const PAPER_THICKNESS = 0.02
/** 構図の外接半径（ワールド）。視点の距離を決める */
export const WIND_SCENE_RADIUS =
  (Math.hypot(DECOR_VIEWBOX.width, DECOR_VIEWBOX.height) / 2) * WORLD_PER_UNIT
/** 風が流れる速さ（ワールド / 秒） */
const WIND_FLOW = 0.05
/** 帯の曲線を区間に分ける細かさ（芯の点 1 区間あたり） */
const RIBBON_SAMPLES = 6
/**
 * 露出。three r155 以降の光の単位（物理的な強さ）では、spatialLight の強さ
 * （主光 1.0 など）のままだと和紙が灰色に沈む。光の比（主光・補助光・縁の光・
 * 環境光の釣り合い）は保ったまま、この意匠の canvas だけ明るさを持ち上げる
 */
export const WIND_EXPOSURE = { light: 1.6, dark: 2.4 } as const
/** ポインタを止めてから描き直しをやめるまで（ms） */
const POINTER_SLEEP_MS = spatialDecor.returnMs * 2

const toRad = (deg: number) => (deg * Math.PI) / 180

/** viewBox の点を地面の [x, z] にする（中心が原点） */
export const decorToWorld = (x: number, y: number): [number, number] => [
  (x - DECOR_VIEWBOX.width / 2) * WORLD_PER_UNIT,
  (y - DECOR_VIEWBOX.height / 2) * WORLD_PER_UNIT,
]

/** 層の高さ。奥（depth が大きい）ほど低い */
export const layerHeight = (depth: number, maxDepth: number) =>
  (maxDepth - depth) * LAYER_RISE

/**
 * 動き始めてからの時間（ms）で、群の回転（度）を返す。
 * spatialDecor.maxRotateDegPerSec 以下の速さで回り、autoStopMs で止まる
 */
export const windRotationDeg = (elapsedMs: number): number =>
  (Math.min(Math.max(0, elapsedMs), spatialDecor.autoStopMs) / 1000) *
  spatialDecor.maxRotateDegPerSec

/** 描いてよいか（false のとき frameloop は never） */
export const windSceneRunning = ({
  active,
  settled,
  awake,
}: {
  active: boolean
  /** 自動の動きが終わった（5 秒・reduced では最初の 1 枚） */
  settled: boolean
  /** ポインタの視差・寸法の変化で一時的に描き直す */
  awake: boolean
}) => active && (!settled || awake)

/** hero の固定視点（pitch 0 が真上、bearing 0 が北 = 奥 -z） */
export const windCameraPose = (aspect: number) => {
  const { pitch, bearing } = spatialCamera.preset.hero
  const p = toRad(pitch)
  const theta = toRad(-bearing)
  const halfV = Math.tan(toRad(spatialCamera.fov / 2))
  const halfH = halfV * Math.max(0.1, aspect)
  const distance = WIND_SCENE_RADIUS / Math.min(halfV, halfH)
  return {
    position: [
      distance * Math.sin(p) * Math.sin(theta),
      distance * Math.cos(p),
      distance * Math.sin(p) * Math.cos(theta),
    ] as [number, number, number],
    target: [0, 0, 0] as [number, number, number],
  }
}

const FixedCamera = () => {
  const camera = useThree((s) => s.camera)
  const size = useThree((s) => s.size)
  const invalidate = useThree((s) => s.invalidate)
  useEffect(() => {
    const pose = windCameraPose(size.height > 0 ? size.width / size.height : 1)
    camera.position.set(...pose.position)
    camera.lookAt(...pose.target)
    if ((camera as PerspectiveCamera).isPerspectiveCamera) {
      const perspective = camera as PerspectiveCamera
      perspective.fov = spatialCamera.fov
      perspective.near = 0.1
      perspective.far = 100
      perspective.updateProjectionMatrix()
    }
    invalidate()
  }, [camera, size.width, size.height, invalidate])
  return null
}

/**
 * 帯の形（長さ 1・幅 1 の上向きの板。区間ごとに伸ばして並べる）。
 * 厚みを持たせると、半透明の区間の端どうしが重なって縞に見える
 */
export const createRibbonGeometry = (): BufferGeometry =>
  new PlaneGeometry(1, 1).rotateX(-Math.PI / 2)

/** 帯の区間（なめらかな曲線の標本 2 つずつ）。InstancedMesh の 1 インスタンスになる */
export interface RibbonSegment {
  /** 区間の中心 [x, y, z] */
  center: [number, number, number]
  /** 進む向き（ラジアン、y 軸まわり） */
  angle: number
  length: number
  width: number
}

export const ribbonSegments = (
  winds: readonly DecorWindLayer[],
  maxDepth: number
): RibbonSegment[] =>
  winds.flatMap((wind) => {
    const y = layerHeight(wind.depth, maxDepth) + 0.05
    const samples = sampleSmooth(wind.points, RIBBON_SAMPLES)
    return samples.slice(0, -1).map((point, i) => {
      const [ax, az] = decorToWorld(point[0], point[1])
      const next = samples[i + 1]
      const [bx, bz] = decorToWorld(next[0], next[1])
      return {
        center: [(ax + bx) / 2, y, (az + bz) / 2] as [number, number, number],
        angle: -Math.atan2(bz - az, bx - ax),
        // 区間の継ぎ目が切れないよう、帯の幅の半分だけ重ねる
        length:
          Math.hypot(bx - ax, bz - az) + wind.width * WORLD_PER_UNIT * 0.5,
        width: wind.width * WORLD_PER_UNIT,
      }
    })
  })

/**
 * 立体が乗る面の高さ。立体の点（viewBox）を含む紙のうち、立体と同じか奥の層で
 * 最も手前の紙の上面。どの紙にも乗らなければ地面（0）
 */
export const supportHeightOf = (
  solid: DecorSolidLayer,
  scene: DecorScene
): number => {
  const maxDepth = maxDepthOf(scene)
  const papers = scene.layers.filter(
    (l): l is DecorPaperLayer =>
      l.kind === 'paper' &&
      l.depth >= solid.depth &&
      solid.x >= l.x &&
      solid.x <= l.x + l.width &&
      solid.y >= l.y &&
      solid.y <= l.y + l.height
  )
  if (papers.length === 0) return 0
  const nearest = Math.min(...papers.map((p) => p.depth))
  return layerHeight(nearest, maxDepth) + PAPER_THICKNESS / 2
}

/** 基本立体の形（底面が y=0 に乗る） */
export const createSolidGeometry = (layer: DecorSolidLayer): BufferGeometry => {
  const r = (layer.size / 2) * WORLD_PER_UNIT
  const geometry =
    layer.shape === 'sphere'
      ? new SphereGeometry(r, 40, 20)
      : layer.shape === 'cube'
        ? new BoxGeometry(r * 1.3, r * 1.3, r * 1.3)
        : layer.shape === 'tetrahedron'
          ? new TetrahedronGeometry(r * 1.15)
          : new CylinderGeometry(r * 0.8, r * 0.8, r * 1.4, 40)
  geometry.computeBoundingBox()
  geometry.translate(0, -(geometry.boundingBox?.min.y ?? 0), 0)
  return geometry
}

const Paper = ({
  color,
  edge,
  position,
  size,
  rotate,
}: {
  color: string
  /** 紙の縁（墨の稜線と同じ色）。同じ色の紙が重なっても層が分かれて見える */
  edge: string
  position: [number, number, number]
  size: [number, number]
  rotate: number
}) => {
  const material = useKazeMaterial('washi', color)
  return (
    <mesh
      material={material}
      position={position}
      rotation={[0, -toRad(rotate), 0]}
      receiveShadow
      castShadow>
      <boxGeometry args={[size[0], PAPER_THICKNESS, size[1]]} />
      <Edges color={edge} />
    </mesh>
  )
}

const Solid = ({
  layer,
  palette,
  height,
}: {
  layer: DecorSolidLayer
  palette: DecorPalette
  height: number
}) => {
  const geometry = useMemo(() => createSolidGeometry(layer), [layer])
  useEffect(() => () => geometry.dispose(), [geometry])
  const material = useKazeMaterial('sumi', palette.solid.top)
  const [x, z] = decorToWorld(layer.x, layer.y)
  return (
    <mesh
      geometry={geometry}
      material={material}
      position={[x, height, z]}
      rotation={[0, 0, -toRad(layer.tilt)]}>
      {spatialMaterial.sumi.edge && (
        <Edges color={palette.ridge} threshold={20} />
      )}
    </mesh>
  )
}

const Winds = ({
  winds,
  maxDepth,
  color,
  paper,
  elapsedRef,
}: {
  winds: readonly DecorWindLayer[]
  maxDepth: number
  color: string
  /** 帯を溶かす下地（手前の和紙） */
  paper: string
  elapsedRef: MutableRefObject<number>
}) => {
  const meshRef = useRef<InstancedMesh>(null)
  const geometry = useMemo(() => createRibbonGeometry(), [])
  useEffect(() => () => geometry.dispose(), [geometry])
  const segments = useMemo(
    () => ribbonSegments(winds, maxDepth),
    [winds, maxDepth]
  )
  // 帯の不透明度（DECOR_WIND_MAX_OPACITY 以下）で、浅葱を和紙に溶かした色。
  // 半透明の板を並べると、曲がり目で区間が重なった所だけ濃い縞になる。
  // 和紙の上に置いたときと同じ色を不透明で塗り、縞を出さない
  const meanOpacity =
    winds.reduce((sum, w) => sum + w.opacity, 0) / Math.max(1, winds.length)
  const material = useKazeMaterial(
    'washi',
    mixColor(paper, color, Math.min(meanOpacity, DECOR_WIND_MAX_OPACITY))
  )
  const scratch = useMemo(() => new Object3D(), [])
  const matrix = useMemo(() => new Matrix4(), [])

  const place = useCallback(
    (elapsedMs: number) => {
      const mesh = meshRef.current
      if (!mesh) return
      const drift =
        (Math.min(elapsedMs, spatialDecor.autoStopMs) / 1000) * WIND_FLOW
      segments.forEach((segment, i) => {
        scratch.position.set(
          segment.center[0] + Math.cos(segment.angle) * drift,
          segment.center[1],
          segment.center[2] - Math.sin(segment.angle) * drift
        )
        scratch.rotation.set(0, segment.angle, 0)
        scratch.scale.set(segment.length, 1, segment.width)
        scratch.updateMatrix()
        matrix.copy(scratch.matrix)
        mesh.setMatrixAt(i, matrix)
      })
      mesh.instanceMatrix.needsUpdate = true
    },
    [segments, scratch, matrix]
  )

  useEffect(() => place(elapsedRef.current), [place, elapsedRef])
  useFrame(() => place(elapsedRef.current))

  return (
    <instancedMesh ref={meshRef} args={[geometry, material, segments.length]} />
  )
}

export interface WindSceneContentProps {
  scene: DecorScene
  palette: DecorPalette
  sceneTheme: SceneTheme
  tier: RenderTier
  reducedMotion: boolean
  /** 自動の動きを進めてよいか（画面内・自動の動きが終わっていない） */
  animate?: boolean
  /** ポインタの視差を描き直している間 */
  awake?: boolean
  /** ポインタの位置（-1〜1）。視差に使う */
  pointer?: MutableRefObject<{ x: number; y: number }>
  /** 自動の動きが終わった（5 秒・reduced では最初の 1 枚） */
  onSettled?: () => void
  /** 接地影を描くか（テストでは切る） */
  shadows?: boolean
}

const NO_POINTER = { current: { x: 0, y: 0 } }

/** Canvas の中身（テストでは test-renderer に直接渡す） */
export const WindSceneContent = ({
  scene,
  palette,
  sceneTheme,
  tier,
  reducedMotion,
  animate = false,
  awake = false,
  pointer = NO_POINTER,
  onSettled,
  shadows = true,
}: WindSceneContentProps) => {
  const groupRef = useRef<Group>(null)
  const elapsedRef = useRef(0)
  const gl = useThree((s) => s.gl)
  const exposure = WIND_EXPOSURE[sceneTheme.mode]
  useEffect(() => {
    const previous = gl.toneMappingExposure
    gl.toneMappingExposure = exposure
    return () => {
      gl.toneMappingExposure = previous
    }
  }, [gl, exposure])
  const maxDepth = maxDepthOf(scene)
  const settledRef = useRef(false)
  const onSettledRef = useRef(onSettled)
  onSettledRef.current = onSettled

  const settle = useCallback(() => {
    if (settledRef.current) return
    settledRef.current = true
    // 描画の途中で殻の state を変えない
    globalThis.setTimeout(() => onSettledRef.current?.(), 0)
  }, [])

  const moving = animate && !reducedMotion
  // 残りの時間だけ 30fps で描く（画面外から戻っても 5 秒を数え直さない）
  useThrottledFrameLoop({
    running: moving,
    autoStopMs: Math.max(0, spatialDecor.autoStopMs - elapsedRef.current),
    onStop: settle,
  })
  // 視差を動かしている間だけ 30fps で描く
  useThrottledFrameLoop({
    running: awake && !reducedMotion,
    autoStopMs: POINTER_SLEEP_MS * 4,
  })

  useFrame((_, delta) => {
    if (moving) {
      // 画面外から戻った最初のコマで大きく進まないよう、1 コマの上限を切る
      elapsedRef.current = Math.min(
        spatialDecor.autoStopMs,
        elapsedRef.current + Math.min(delta, 0.1) * 1000
      )
    }
    const group = groupRef.current
    if (group) {
      const tilt = reducedMotion
        ? { rotateX: 0, rotateY: 0 }
        : tiltFromPointer(
            pointer.current.x,
            pointer.current.y,
            spatialDecor.tiltArt
          )
      group.rotation.set(
        toRad(tilt.rotateX),
        toRad(windRotationDeg(elapsedRef.current) + tilt.rotateY),
        0
      )
    }
    // reduced では最初の 1 枚を描いたら止める
    if (reducedMotion || !animate) settle()
  })

  const papers = scene.layers.filter((l) => l.kind === 'paper')
  const ridges = scene.layers.filter((l) => l.kind === 'ridge')
  const winds = scene.layers.filter((l) => l.kind === 'wind')
  const solids = scene.layers.filter((l) => l.kind === 'solid')

  return (
    <>
      <FixedCamera />
      <KazeLighting
        lighting={sceneTheme.decor.lighting}
        tier={tier}
        sceneRadius={WIND_SCENE_RADIUS}
      />
      <group ref={groupRef}>
        {papers.map((layer, i) => {
          const [x, z] = decorToWorld(
            layer.x + layer.width / 2,
            layer.y + layer.height / 2
          )
          return (
            <Paper
              key={`paper-${i}`}
              color={paperColorAt(palette, layer.depth, maxDepth)}
              edge={palette.ridge}
              position={[x, layerHeight(layer.depth, maxDepth), z]}
              size={[
                layer.width * WORLD_PER_UNIT,
                layer.height * WORLD_PER_UNIT,
              ]}
              rotate={layer.rotate}
            />
          )
        })}
        {ridges.flatMap((layer, i) =>
          layer.lines.map((line, j) => (
            <Line
              key={`ridge-${i}-${j}`}
              points={line.map(([px, py]) => {
                const [x, z] = decorToWorld(px, py)
                return [
                  x,
                  layerHeight(layer.depth, maxDepth) + PAPER_THICKNESS,
                  z,
                ] as [number, number, number]
              })}
              color={palette.ridge}
              lineWidth={1}
              dashed={layer.dashed}
              dashSize={0.04}
              gapSize={0.03}
            />
          ))
        )}
        {winds.length > 0 && (
          <Winds
            winds={winds}
            maxDepth={maxDepth}
            color={palette.wind}
            paper={palette.paper}
            elapsedRef={elapsedRef}
          />
        )}
        {solids.map((layer, i) => (
          <Solid
            key={`solid-${i}`}
            layer={layer}
            palette={palette}
            height={supportHeightOf(layer, scene)}
          />
        ))}
        {shadows &&
          solids.map((layer, i) => {
            // 接地影は立体の足もとだけ（紙どうしの段差には落とさない）
            const [x, z] = decorToWorld(layer.x, layer.y)
            const size = layer.size * WORLD_PER_UNIT
            return (
              <ContactShadows
                key={`contact-${i}`}
                frames={1}
                position={[x, supportHeightOf(layer, scene) + 0.002, z]}
                scale={size * 2.4}
                far={size * 1.2}
                blur={spatialShadow.contact.blurRatio}
                opacity={spatialShadow.contact.opacity[sceneTheme.mode]}
                color={`rgb(${kazeTokens.shadowRgb[sceneTheme.mode]})`}
              />
            )
          })}
      </group>
    </>
  )
}

export interface WindSceneProps {
  /** canvas の枠の id（殻の ctx.budgetId） */
  canvasId: string
  tier: RenderTier
  /** 画面内かつタブが見えているか（ctx.active） */
  active: boolean
  reducedMotion: boolean
  sceneTheme: SceneTheme
  scene: DecorScene
  palette: DecorPalette
  /** 描けないときに出す静止画 */
  fallback?: ReactNode
  onReady?: () => void
  onLost?: () => void
  /** 段を下げて WebGL で描かなくなった（殻が平面・静止画へ戻す） */
  onDeclined?: () => void
}

/** 風の庭（WebGL の意匠）。殻の renderSpatial から lazy で読む */
export const WindScene = ({
  canvasId,
  tier,
  active,
  reducedMotion,
  sceneTheme,
  scene,
  palette,
  fallback,
  onReady,
  onLost,
  onDeclined,
}: WindSceneProps) => {
  const wrapperRef = useRef<HTMLDivElement>(null)
  const pointer = useRef({ x: 0, y: 0 })
  const fine = useMediaQueryMatch(FINE_POINTER_QUERY)
  const parallax = fine && !reducedMotion
  const [settled, setSettled] = useState(false)
  const [awake, setAwake] = useState(false)

  // 視差: 殻は pointer-events: none なので、window でポインタを読む
  useEffect(() => {
    if (!parallax || typeof window === 'undefined') return
    let sleep = 0
    const wake = () => {
      setAwake(true)
      window.clearTimeout(sleep)
      sleep = window.setTimeout(() => setAwake(false), POINTER_SLEEP_MS)
    }
    const onMove = (e: PointerEvent) => {
      if (e.pointerType && e.pointerType !== 'mouse' && e.pointerType !== 'pen')
        return
      const rect = wrapperRef.current?.getBoundingClientRect()
      if (!rect || rect.width === 0 || rect.height === 0) return
      pointer.current = {
        x: ((e.clientX - rect.left) / rect.width) * 2 - 1,
        y: ((e.clientY - rect.top) / rect.height) * 2 - 1,
      }
      wake()
    }
    window.addEventListener('pointermove', onMove, { passive: true })
    window.addEventListener('resize', wake, { passive: true })
    return () => {
      window.clearTimeout(sleep)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('resize', wake)
    }
  }, [parallax])

  const running = windSceneRunning({ active, settled, awake })

  return (
    <div
      ref={wrapperRef}
      data-wind-running={running ? 'true' : 'false'}
      style={{ position: 'relative', width: '100%', height: '100%' }}>
      <SceneCanvas
        id={canvasId}
        intent='decor'
        tier={tier}
        active={running}
        camera={{ position: windCameraPose(4 / 3).position }}
        fallback={fallback}
        onReady={onReady}
        onLost={onLost}
        onDeclined={onDeclined}>
        <WindSceneContent
          scene={scene}
          palette={palette}
          sceneTheme={sceneTheme}
          tier={tier}
          reducedMotion={reducedMotion}
          animate={active && !settled}
          awake={awake}
          pointer={pointer}
          onSettled={() => setSettled(true)}
        />
      </SceneCanvas>
    </div>
  )
}
