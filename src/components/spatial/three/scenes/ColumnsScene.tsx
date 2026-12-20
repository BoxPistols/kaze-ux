/**
 * ColumnsScene — 行列の柱（compare）の立体
 *
 * 殻（Columns3D）から `/* @__PURE__ *\/ lazy(() => import(...))` でだけ読む。
 *
 * - 正射影。真上（top）から斜め（iso）へ移って見せる（reduced では最初から iso）。
 *   視点の移動は transitionPlan に従い、向きは既定から ±45° まで（cameraLimitsOf）
 * - 柱は InstancedMesh 1 つ（1 draw call）。材質は useDataMaterial（無照明・
 *   面係数の頂点色）で、量の色は setColorAt で入れる
 * - 地面と格子（GroundGrid）、基準板、名札（Label3D）、当たり判定（HitProxy）、
 *   隠れた部分の輪郭（OcclusionReveal）
 * - ホバーは輪郭 2px、選択は 3.5px（sceneTheme.data.outlineWidth）
 * - 光は置かない（data は無照明）
 */

import { useThree, type ThreeEvent } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import {
  BoxGeometry,
  Color,
  Matrix4,
  PlaneGeometry,
  type InstancedMesh,
} from 'three'

import { spatialCamera, spatialDepth } from '@/themes/spatialTokens'
import type { CameraState, RenderTier, SpatialViewApi } from '@/types/spatial'

import { columnColor, type ColumnsTone } from '../../columns/columnsColor'
import {
  drawableCells,
  type ColumnsCell,
  type ColumnsModel,
} from '../../columns/columnsModel'
import { CameraRig } from '../CameraRig'
import { Line } from '../drei'
import { GroundGrid } from '../GroundGrid'
import { HitProxy, type HitResolution } from '../HitProxy'
import { Label3DLayer, type Label3DItem } from '../Label3D'
import { applyFaceShade, useDataMaterial } from '../materials'
import { OcclusionReveal } from '../OcclusionReveal'
import { SceneCanvas } from '../SceneCanvas'

import type { SceneTheme } from '../../core/sceneTheme'
import type { FrameBounds } from '../cameraControlsViewApi'

/** 乗算の単位元（色ではない）。量の色は setColorAt で入れ、頂点色の面係数と掛け合わせる */
const NEUTRAL = `#${new Color(1, 1, 1).getHexString()}`

/** 柱の既定の視点（斜め）。ViewControls の「元の視点に戻す」もここへ戻る */
export const COLUMNS_HOME: CameraState = {
  pitch: spatialCamera.preset.iso.pitch,
  bearing: spatialCamera.preset.iso.bearing,
  zoom: 1,
  center: [0, 0],
}

/** 入りの視点（真上）。ここから COLUMNS_HOME へ移る */
const COLUMNS_INTRO: Partial<CameraState> = {
  pitch: spatialCamera.preset.top.pitch,
  bearing: spatialCamera.preset.top.bearing,
}

/** 底面が y=0 に乗る単位の箱（面係数の頂点色つき） */
const createColumnGeometry = () => {
  const geometry = new BoxGeometry(1, 1, 1)
  geometry.translate(0, 0.5, 0)
  return applyFaceShade(geometry)
}

/** 箱の 12 本の辺（LineSegments 用に 2 点ずつ） */
export const boxEdgePoints = (
  center: readonly [number, number],
  size: number,
  height: number
): [number, number, number][] => {
  const h = size / 2
  const [x, z] = center
  const corners = (y: number): [number, number, number][] => [
    [x - h, y, z - h],
    [x + h, y, z - h],
    [x + h, y, z + h],
    [x - h, y, z + h],
  ]
  const bottom = corners(0)
  const top = corners(height)
  const points: [number, number, number][] = []
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4
    points.push(bottom[i], bottom[j], top[i], top[j], bottom[i], top[i])
  }
  return points
}

/** 地面の正方形の 4 辺（値の無いセルの破線の枠） */
const squarePoints = (
  center: readonly [number, number],
  size: number,
  y: number
): [number, number, number][] => {
  const h = size / 2
  const [x, z] = center
  const c: [number, number, number][] = [
    [x - h, y, z - h],
    [x + h, y, z - h],
    [x + h, y, z + h],
    [x - h, y, z + h],
  ]
  return [c[0], c[1], c[1], c[2], c[2], c[3], c[3], c[0]]
}

/** 対象のセルが収まる範囲（frame で寄せる） */
export const columnsBounds = (
  model: ColumnsModel,
  ids?: readonly string[]
): FrameBounds | null => {
  if (!ids || ids.length === 0) return null
  const cells = model.cells.filter((cell) => ids.includes(cell.id))
  if (cells.length === 0) return null
  const xs = cells.map((cell) => cell.position[0])
  const zs = cells.map((cell) => cell.position[1])
  const minX = Math.min(...xs)
  const maxX = Math.max(...xs)
  const minZ = Math.min(...zs)
  const maxZ = Math.max(...zs)
  const tallest = Math.max(...cells.map((cell) => cell.height))
  return {
    center: [(minX + maxX) / 2, (minZ + maxZ) / 2],
    radius: Math.max(
      1.2,
      Math.hypot(maxX - minX + 1, maxZ - minZ + 1, tallest) / 2
    ),
  }
}

export interface ColumnsSceneContentProps {
  model: ColumnsModel
  sceneTheme: SceneTheme
  tone: ColumnsTone
  selectedId: string | null
  /** 基準板の名札（例: 「基準 10件」） */
  referenceLabel?: string
  /** 名札を描くか（テストでは DOM を持たないので切る） */
  labels?: boolean
  /** 視点の操作（CameraRig）を置くか */
  camera?: boolean
  embedded?: boolean
  reducedMotion?: boolean
  onPick?: (resolution: HitResolution) => void
  onApi?: (api: SpatialViewApi | null) => void
}

/** 柱の群れ（InstancedMesh 1 つ） */
const ColumnInstances = ({
  cells,
  model,
  sceneTheme,
  tone,
  onPick,
  onHover,
}: {
  cells: readonly ColumnsCell[]
  model: ColumnsModel
  sceneTheme: SceneTheme
  tone: ColumnsTone
  onPick?: (resolution: HitResolution) => void
  onHover: (id: string | null) => void
}) => {
  const meshRef = useRef<InstancedMesh>(null)
  const invalidate = useThree((s) => s.invalidate)
  const geometry = useMemo(createColumnGeometry, [])
  useEffect(() => () => geometry.dispose(), [geometry])
  const material = useDataMaterial(NEUTRAL, { vertexColors: true })

  useLayoutEffect(() => {
    const mesh = meshRef.current
    if (!mesh) return
    const matrix = new Matrix4()
    const color = new Color()
    cells.forEach((cell, i) => {
      matrix.makeScale(model.footprint, cell.height, model.footprint)
      matrix.setPosition(cell.position[0], 0, cell.position[1])
      mesh.setMatrixAt(i, matrix)
      mesh.setColorAt(i, color.set(columnColor(cell, sceneTheme, tone)))
    })
    mesh.count = cells.length
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    mesh.computeBoundingSphere()
    invalidate()
  }, [cells, model.footprint, sceneTheme, tone, invalidate])

  const idOf = (e: ThreeEvent<PointerEvent | MouseEvent>) =>
    e.instanceId !== undefined ? (cells[e.instanceId]?.id ?? null) : null

  return (
    <instancedMesh
      // 本数が変わったら作り直す（args は作るときにしか読まれない）
      key={cells.length}
      ref={meshRef}
      args={[geometry, material, Math.max(1, cells.length)]}
      renderOrder={spatialDepth.layer.column}
      onClick={(e) => {
        const id = idOf(e)
        if (!id) return
        e.stopPropagation()
        onPick?.({ kind: 'single', id })
      }}
      onPointerMove={(e) => {
        e.stopPropagation()
        onHover(idOf(e))
      }}
      onPointerOut={() => onHover(null)}
    />
  )
}

/** 輪郭（ホバー 2px・選択 3.5px） */
const CellOutline = ({
  cell,
  footprint,
  color,
  width,
}: {
  cell: ColumnsCell
  footprint: number
  color: string
  width: number
}) => {
  const points = useMemo(
    () => boxEdgePoints(cell.position, footprint, Math.max(cell.height, 0.001)),
    [cell.position, footprint, cell.height]
  )
  return (
    <Line
      points={points}
      segments
      color={color}
      lineWidth={width}
      toneMapped={false}
      renderOrder={spatialDepth.layer.overlay}
    />
  )
}

/** 基準板。半透明の板と輪郭 */
const ReferencePlate = ({
  model,
  sceneTheme,
}: {
  model: ColumnsModel
  sceneTheme: SceneTheme
}) => {
  const height = model.referenceHeight ?? 0
  const width = model.columnCount
  const depth = model.rowCount
  const geometry = useMemo(
    () => new PlaneGeometry(width, depth),
    [width, depth]
  )
  useEffect(() => () => geometry.dispose(), [geometry])
  const material = useDataMaterial(sceneTheme.label.muted, { opacity: 0.12 })
  const outline = useMemo(() => squarePoints([0, 0], 1, height), [height])
  return (
    <group>
      <mesh
        geometry={geometry}
        material={material}
        position={[0, height, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        renderOrder={spatialDepth.layer.overlay}
      />
      <Line
        points={outline}
        segments
        scale={[width, 1, depth]}
        color={sceneTheme.label.muted}
        lineWidth={1.5}
        toneMapped={false}
      />
    </group>
  )
}

/**
 * Canvas の中身（テストでは test-renderer に直接渡す）。
 * SceneCanvas の外枠は ColumnsScene が付ける。
 */
export const ColumnsSceneContent = ({
  model,
  sceneTheme,
  tone,
  selectedId,
  referenceLabel,
  labels = true,
  camera = true,
  embedded = true,
  reducedMotion = false,
  onPick,
  onApi,
}: ColumnsSceneContentProps) => {
  const [hoverId, setHoverId] = useState<string | null>(null)
  const cells = useMemo(() => drawableCells(model), [model])
  const missing = useMemo(
    () => model.cells.filter((cell) => cell.kind === 'missing'),
    [model]
  )
  const missingPoints = useMemo(
    () =>
      missing.flatMap((cell) =>
        squarePoints(cell.position, model.footprint, 0.01)
      ),
    [missing, model.footprint]
  )
  const selected = cells.find((cell) => cell.id === selectedId) ?? null
  const hovered =
    hoverId !== null && hoverId !== selectedId
      ? (cells.find((cell) => cell.id === hoverId) ?? null)
      : null
  const unitBox = useMemo(createColumnGeometry, [])
  useEffect(() => () => unitBox.dispose(), [unitBox])

  const gridSize = Math.max(model.columnCount, model.rowCount) + 1
  const halfX = model.columnCount / 2
  const halfZ = model.rowCount / 2

  const labelItems = useMemo<Label3DItem[]>(() => {
    const rowLabels = Array.from({ length: model.rowCount }, (_, r) => {
      const cell = model.cells.find((c) => c.row === r)
      return {
        id: `row-${r}`,
        text: cell?.rowLabel ?? '',
        position: [-halfX - 0.4, 0, cell?.position[1] ?? 0] as const,
        priority: 100,
        // 左の縁から外へ伸ばす（長い名前が柱の上へかからないように）
        anchor: 'end' as const,
        // 軸の位置は格子で読めるので、入りきらない名前は点を残さず隠す
        // （点が柱の間に散らばると、値の印と見分けがつかない）
        collapse: 'hide' as const,
      }
    })
    const columnLabels = Array.from({ length: model.columnCount }, (_, c) => {
      const cell = model.cells.find((x) => x.column === c)
      return {
        id: `column-${c}`,
        text: cell?.columnLabel ?? '',
        position: [cell?.position[0] ?? 0, 0, -halfZ - 0.6] as const,
        priority: 100,
        collapse: 'hide' as const,
      }
    })
    const numbers = cells
      .filter((cell) => cell.kind === 'value')
      .map((cell) => ({
        id: `value-${cell.id}`,
        text: cell.text,
        position: [
          cell.position[0],
          cell.height + 0.05,
          cell.position[1],
        ] as const,
        priority: cell.t,
        kind: 'number' as const,
        // 柱そのものが在ることを示すので、入りきらない数値は点を残さず隠す
        // （値は一覧と表でいつでも読める）
        collapse: 'hide' as const,
      }))
    const reference =
      referenceLabel && model.referenceHeight !== null
        ? [
            {
              id: 'reference',
              text: referenceLabel,
              position: [halfX + 0.4, model.referenceHeight, halfZ] as const,
              priority: 90,
            },
          ]
        : []
    return [...rowLabels, ...columnLabels, ...reference, ...numbers]
  }, [model, cells, halfX, halfZ, referenceLabel])

  // 最初は真上から見せ、斜めへ移る（reduced では最初から斜め）
  const introduced = useRef(false)
  const handleApi = (api: SpatialViewApi | null) => {
    if (api && !introduced.current) {
      introduced.current = true
      if (!reducedMotion) {
        api.setCamera(COLUMNS_INTRO, { durationMs: 0, reason: 'program' })
        api.setCamera(COLUMNS_HOME, { reason: 'program' })
      }
    }
    onApi?.(api)
  }

  return (
    <>
      {camera && (
        <CameraRig
          encoding='compare'
          sceneRadius={model.sceneRadius}
          home={COLUMNS_HOME}
          embedded={embedded}
          reducedMotion={reducedMotion}
          targetY={model.maxHeight * 0.3}
          resolveBounds={(ids) => columnsBounds(model, ids)}
          onApi={handleApi}
        />
      )}
      <GroundGrid size={gridSize} divisions={gridSize} theme={sceneTheme} />
      <ColumnInstances
        cells={cells}
        model={model}
        sceneTheme={sceneTheme}
        tone={tone}
        onPick={onPick}
        onHover={setHoverId}
      />
      {cells.map((cell) => (
        <HitProxy
          key={cell.id}
          id={cell.id}
          position={[cell.position[0], cell.height, cell.position[1]]}
          radius={model.footprint / 2}
          onPick={onPick}
          onHoverChange={setHoverId}
        />
      ))}
      {missingPoints.length > 0 && (
        <Line
          points={missingPoints}
          segments
          dashed
          dashSize={0.08}
          gapSize={0.06}
          color={sceneTheme.data.missing}
          lineWidth={1.5}
          toneMapped={false}
        />
      )}
      {model.referenceHeight !== null && (
        <ReferencePlate model={model} sceneTheme={sceneTheme} />
      )}
      {hovered && (
        <CellOutline
          cell={hovered}
          footprint={model.footprint}
          color={sceneTheme.data.outline}
          width={sceneTheme.data.outlineWidth.hover}
        />
      )}
      {selected && (
        <>
          <CellOutline
            cell={selected}
            footprint={model.footprint}
            color={sceneTheme.data.outline}
            width={sceneTheme.data.outlineWidth.selected}
          />
          <OcclusionReveal
            geometry={unitBox}
            position={[selected.position[0], 0, selected.position[1]]}
            scale={[model.footprint, selected.height, model.footprint]}
            color={sceneTheme.data.outline}
          />
        </>
      )}
      {labels && <Label3DLayer items={labelItems} theme={sceneTheme.label} />}
    </>
  )
}

export interface ColumnsSceneProps extends Omit<
  ColumnsSceneContentProps,
  'labels' | 'camera'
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

/** 行列の柱（正射影の WebGL）。殻の renderSpatial から lazy で読む */
export const ColumnsScene = ({
  canvasId,
  tier,
  active,
  onReady,
  onLost,
  onDeclined,
  ...content
}: ColumnsSceneProps) => (
  <SceneCanvas
    id={canvasId}
    intent='data'
    tier={tier}
    orthographic
    active={active}
    onReady={onReady}
    onLost={onLost}
    onDeclined={onDeclined}>
    <ColumnsSceneContent {...content} />
  </SceneCanvas>
)
