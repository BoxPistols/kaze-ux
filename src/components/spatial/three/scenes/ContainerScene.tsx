/**
 * ContainerScene — 積み付け（shape）の立体
 *
 * 殻（ContainerView3D）から `/* @__PURE__ *\/ lazy(() => import(...))` でだけ読む。
 *
 * - 等角の正射影（iso）。上・正面・側面の視点は shape のときだけ使える
 * - 荷物は useDataMaterial（無照明・面係数の頂点色）と墨色の Edges
 * - 荷台は霞（kasumi）の濃さの床と枠。data は無照明なので、霞・墨は
 *   材質の種類ではなく色と濃さ（spatialMaterial.kasumi.opacity）で表す
 * - editable のときは useGroundDrag で床に沿って動かす。動かしている荷物には
 *   床の影と垂線を描き、高さと位置を読み取れるようにする
 * - 光は置かない（data は無照明）
 */

import { type ThreeEvent } from '@react-three/fiber'
import { useEffect, useMemo, useRef, useState } from 'react'
import { BoxGeometry, PlaneGeometry } from 'three'

import { contrastRatio } from '@/themes/contrast'
import {
  spatialCamera,
  spatialDepth,
  spatialMaterial,
} from '@/themes/spatialTokens'
import type { CameraState, RenderTier, SpatialViewApi } from '@/types/spatial'

import { containerItemColor } from '../../container/containerColor'
import {
  CM_PER_UNIT,
  fromWorldCorner,
  snapCm,
  toWorldBox,
  toWorldCorner,
  type ContainerModel,
} from '../../container/containerModel'
import { CameraRig } from '../CameraRig'
import { Edges, Html, Line } from '../drei'
import { HitProxy, type HitResolution } from '../HitProxy'
import { labelTextStyle } from '../Label3D'
import { applyFaceShade, useDataMaterial } from '../materials'
import { SceneCanvas } from '../SceneCanvas'
import {
  useGroundDrag,
  type GroundDragMode,
  type GroundPoint,
} from '../useGroundDrag'

import type {
  ContainerItemStatus,
  ContainerPosition,
  ContainerResolvedItem,
} from '../../container/containerTypes'
import type { SceneTheme } from '../../core/sceneTheme'
import type { FrameBounds } from '../cameraControlsViewApi'

/** 積み付けの既定の視点（等角） */
export const CONTAINER_HOME: CameraState = {
  pitch: spatialCamera.preset.iso.pitch,
  bearing: spatialCamera.preset.iso.bearing,
  zoom: 1,
  center: [0, 0],
}

/** 名札の重なりの順（Label3D と同じ） */
const LABEL_Z_RANGE = [spatialDepth.layer.label, spatialDepth.layer.ground]

/** 中心と寸法から箱の 12 本の辺（LineSegments 用に 2 点ずつ） */
export const boxEdgeSegments = (
  center: readonly [number, number, number],
  size: readonly [number, number, number]
): [number, number, number][] => {
  const [cx, cy, cz] = center
  const [hx, hy, hz] = [size[0] / 2, size[1] / 2, size[2] / 2]
  const corners = (y: number): [number, number, number][] => [
    [cx - hx, y, cz - hz],
    [cx + hx, y, cz - hz],
    [cx + hx, y, cz + hz],
    [cx - hx, y, cz + hz],
  ]
  const bottom = corners(cy - hy)
  const top = corners(cy + hy)
  const points: [number, number, number][] = []
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4
    points.push(bottom[i], bottom[j], top[i], top[j], bottom[i], top[i])
  }
  return points
}

/** 床の 1m ごとの線（荷台の中だけ） */
export const floorGridSegments = (
  width: number,
  depth: number,
  step = 1
): [number, number, number][] => {
  const points: [number, number, number][] = []
  const y = 0.001
  for (let x = -width / 2 + step; x < width / 2 - 1e-6; x += step) {
    points.push([x, y, -depth / 2], [x, y, depth / 2])
  }
  for (let z = -depth / 2 + step; z < depth / 2 - 1e-6; z += step) {
    points.push([-width / 2, y, z], [width / 2, y, z])
  }
  return points
}

/** 対象の荷物が収まる範囲（frame で寄せる） */
export const containerBounds = (
  model: ContainerModel,
  ids?: readonly string[]
): FrameBounds | null => {
  if (!ids || ids.length === 0) return null
  const boxes = model.items
    .filter((item) => ids.includes(item.id))
    .map((item) => toWorldBox(item, model.bay))
  if (boxes.length === 0) return null
  const minX = Math.min(...boxes.map((b) => b.center[0] - b.size[0] / 2))
  const maxX = Math.max(...boxes.map((b) => b.center[0] + b.size[0] / 2))
  const minZ = Math.min(...boxes.map((b) => b.center[2] - b.size[2] / 2))
  const maxZ = Math.max(...boxes.map((b) => b.center[2] + b.size[2] / 2))
  const top = Math.max(...boxes.map((b) => b.center[1] + b.size[1] / 2))
  return {
    center: [(minX + maxX) / 2, (minZ + maxZ) / 2],
    radius: Math.max(0.5, Math.hypot(maxX - minX, maxZ - minZ, top) / 2),
  }
}

/** ドラッグの位置（ワールドの角）を cm へ。吸着を外したときは 1cm 単位 */
export const dragPointToCm = (
  point: GroundPoint,
  mode: GroundDragMode,
  model: ContainerModel
): ContainerPosition => {
  const raw = fromWorldCorner(point, model.bay)
  const grid = mode === 'unsnapped' ? 1 : undefined
  return {
    x: snapCm(raw.x, grid),
    y: snapCm(raw.y, grid),
    z: snapCm(raw.z, grid),
  }
}

/** 底面の中心が原点の単位の箱（面係数の頂点色つき） */
const createUnitBox = () => applyFaceShade(new BoxGeometry(1, 1, 1))

const ItemBox = ({
  item,
  model,
  geometry,
  sceneTheme,
  emphasized,
  moving,
  onPointerDown,
  onClick,
}: {
  item: ContainerResolvedItem
  model: ContainerModel
  geometry: BoxGeometry
  sceneTheme: SceneTheme
  emphasized: boolean
  moving: boolean
  onPointerDown?: (e: ThreeEvent<PointerEvent>) => void
  onClick: (e: ThreeEvent<MouseEvent>) => void
}) => {
  const box = toWorldBox(item, model.bay)
  const color = containerItemColor(item.status, sceneTheme)
  // 輪郭は面の色に対して濃い方を選ぶ。主色が暗い製品（sky-kaze の紺など）で
  // 墨の輪郭が面に溶け、荷物の境目が見えなくなっていた（実機で確認）
  const edgeColor =
    contrastRatio(sceneTheme.label.color, color) >=
    contrastRatio(sceneTheme.label.halo, color)
      ? sceneTheme.label.color
      : sceneTheme.label.halo
  // 動かしている間は少し薄め、奥の荷物との重なりを見せる
  const material = useDataMaterial(color, {
    vertexColors: true,
    opacity: moving ? 0.75 : 1,
  })
  // 強調するときだけ輪郭の線を作る（24 点なので毎回作ってよい）
  const outline = emphasized ? boxEdgeSegments(box.center, box.size) : null
  return (
    <>
      <mesh
        geometry={geometry}
        material={material}
        position={[box.center[0], box.center[1], box.center[2]]}
        scale={[box.size[0], box.size[1], box.size[2]]}
        renderOrder={spatialDepth.layer.column}
        userData={{ containerItemId: item.id, status: item.status }}
        onPointerDown={onPointerDown}
        onClick={onClick}>
        {/* 輪郭（全部の荷物）。既定は墨、暗い面では紙の色 */}
        <Edges color={edgeColor} lineWidth={1} toneMapped={false} />
      </mesh>
      {outline && (
        <Line
          points={outline}
          segments
          color={sceneTheme.data.outline}
          lineWidth={sceneTheme.data.outlineWidth.selected}
          dashed={moving}
          dashSize={0.08}
          gapSize={0.05}
          toneMapped={false}
          renderOrder={spatialDepth.layer.overlay}
        />
      )}
    </>
  )
}

/** 荷台（霞の床と枠、1m の線） */
const Bay = ({
  model,
  sceneTheme,
}: {
  model: ContainerModel
  sceneTheme: SceneTheme
}) => {
  const width = model.bay.width / CM_PER_UNIT
  const depth = model.bay.depth / CM_PER_UNIT
  const height = model.bay.height / CM_PER_UNIT
  const floor = useMemo(() => new PlaneGeometry(width, depth), [width, depth])
  useEffect(() => () => floor.dispose(), [floor])
  const material = useDataMaterial(sceneTheme.grid, {
    opacity: spatialMaterial.kasumi.opacity.max,
  })
  const frame = useMemo(
    () => boxEdgeSegments([0, height / 2, 0], [width, height, depth]),
    [width, height, depth]
  )
  const grid = useMemo(() => floorGridSegments(width, depth), [width, depth])
  return (
    <group userData={{ containerBay: true }}>
      <mesh
        geometry={floor}
        material={material}
        rotation={[-Math.PI / 2, 0, 0]}
        renderOrder={spatialDepth.layer.ground}
      />
      {grid.length > 0 && (
        <Line
          points={grid}
          segments
          color={sceneTheme.grid}
          lineWidth={1}
          toneMapped={false}
        />
      )}
      <Line
        points={frame}
        segments
        color={sceneTheme.label.muted}
        lineWidth={1.5}
        toneMapped={false}
      />
    </group>
  )
}

/** 動かしている荷物の床の影と垂線 */
const DropGuide = ({
  item,
  model,
  sceneTheme,
}: {
  item: ContainerResolvedItem
  model: ContainerModel
  sceneTheme: SceneTheme
}) => {
  const box = toWorldBox(item, model.bay)
  const [footWidth, , footDepth] = box.size
  const shadow = useMemo(
    () => new PlaneGeometry(footWidth, footDepth),
    [footWidth, footDepth]
  )
  useEffect(() => () => shadow.dispose(), [shadow])
  const material = useDataMaterial(sceneTheme.label.muted, { opacity: 0.35 })
  const bottom = box.center[1] - box.size[1] / 2
  return (
    <group userData={{ containerDropGuide: item.id }}>
      <mesh
        geometry={shadow}
        material={material}
        position={[box.center[0], 0.002, box.center[2]]}
        rotation={[-Math.PI / 2, 0, 0]}
        renderOrder={spatialDepth.layer.ground}
      />
      {bottom > 0.001 && (
        <Line
          points={[
            [box.center[0], 0, box.center[2]],
            [box.center[0], bottom, box.center[2]],
          ]}
          color={sceneTheme.label.color}
          lineWidth={1.5}
          dashed
          dashSize={0.05}
          gapSize={0.04}
          toneMapped={false}
        />
      )}
    </group>
  )
}

export interface ContainerSceneContentProps {
  model: ContainerModel
  sceneTheme: SceneTheme
  selectedId: string | null
  /** 動かしている荷物（MoveMode・ドラッグ） */
  movingId?: string | null
  editable?: boolean
  /** 状態の名札の文言（重なり・はみ出し） */
  statusLabels?: Partial<Record<ContainerItemStatus, string>>
  /** 名札を描くか（テストでは DOM を持たないので切る） */
  labels?: boolean
  /** 視点の操作（CameraRig）を置くか */
  camera?: boolean
  embedded?: boolean
  reducedMotion?: boolean
  onPick?: (id: string | null) => void
  onDragStart?: (id: string) => void
  onDragPreview?: (id: string, position: ContainerPosition) => void
  onDragCommit?: (id: string, position: ContainerPosition) => void
  onDragCancel?: (id: string) => void
  onApi?: (api: SpatialViewApi | null) => void
}

/** ドラッグを受ける（useThree を使うので Canvas の中に置く） */
const useContainerDrag = ({
  model,
  editable,
  api,
  onDragStart,
  onDragPreview,
  onDragCommit,
  onDragCancel,
}: {
  model: ContainerModel
  editable: boolean
  api: SpatialViewApi | null
  onDragStart?: (id: string) => void
  onDragPreview?: (id: string, position: ContainerPosition) => void
  onDragCommit?: (id: string, position: ContainerPosition) => void
  onDragCancel?: (id: string) => void
}) => {
  const modelRef = useRef(model)
  modelRef.current = model
  return useGroundDrag({
    enabled: editable,
    // 吸着は cm の格子で行う（荷台の中心が原点なので、ワールドの格子とはずれる）
    grid: 0,
    api,
    getStart: (id) => {
      const item = modelRef.current.items.find((i) => i.id === id)
      return item ? toWorldCorner(item.position, modelRef.current.bay) : null
    },
    onStart: onDragStart,
    onPreview: (id, point, mode) =>
      onDragPreview?.(id, dragPointToCm(point, mode, modelRef.current)),
    onCommit: (id, point, mode) =>
      onDragCommit?.(id, dragPointToCm(point, mode, modelRef.current)),
    onCancel: (id) => onDragCancel?.(id),
  })
}

/**
 * Canvas の中身（テストでは test-renderer に直接渡す）。
 * SceneCanvas の外枠は ContainerScene が付ける。
 */
export const ContainerSceneContent = ({
  model,
  sceneTheme,
  selectedId,
  movingId = null,
  editable = false,
  statusLabels,
  labels = true,
  camera = true,
  embedded = true,
  reducedMotion = false,
  onPick,
  onDragStart,
  onDragPreview,
  onDragCommit,
  onDragCancel,
  onApi,
}: ContainerSceneContentProps) => {
  const [api, setApi] = useState<SpatialViewApi | null>(null)
  const [hoverId, setHoverId] = useState<string | null>(null)
  const geometry = useMemo(createUnitBox, [])
  useEffect(() => () => geometry.dispose(), [geometry])
  const drag = useContainerDrag({
    model,
    editable,
    api,
    onDragStart,
    onDragPreview,
    onDragCommit,
    onDragCancel,
  })

  const pick = (id: string | null) => {
    // ドラッグの終わりのクリックで選び直さない
    if (drag.consumeDragged()) return
    onPick?.(id)
  }
  const handlePick = (result: HitResolution) => {
    if (result.kind === 'single') pick(result.id)
    // 近くに複数あるときは、DOM の一覧で選び直してもらう（一覧が等価物）
    if (result.kind === 'ambiguous') pick(result.ids[0] ?? null)
  }

  const moving = movingId
    ? (model.items.find((item) => item.id === movingId) ?? null)
    : null

  return (
    <>
      {camera && (
        <CameraRig
          encoding='shape'
          sceneRadius={model.sceneRadius}
          home={CONTAINER_HOME}
          embedded={embedded}
          reducedMotion={reducedMotion}
          targetY={model.bay.height / CM_PER_UNIT / 2}
          resolveBounds={(ids) => containerBounds(model, ids)}
          onApi={(next) => {
            setApi(next)
            onApi?.(next)
          }}
        />
      )}
      <Bay model={model} sceneTheme={sceneTheme} />
      {model.items.map((item) => {
        const box = toWorldBox(item, model.bay)
        return (
          <group key={item.id}>
            <ItemBox
              item={item}
              model={model}
              geometry={geometry}
              sceneTheme={sceneTheme}
              emphasized={
                item.id === selectedId ||
                item.id === movingId ||
                item.id === hoverId
              }
              moving={item.id === movingId}
              onPointerDown={
                editable ? (e) => drag.onPointerDown(item.id, e) : undefined
              }
              onClick={(e) => {
                e.stopPropagation()
                pick(item.id)
              }}
            />
            <HitProxy
              id={item.id}
              position={[
                box.center[0],
                box.center[1] + box.size[1] / 2,
                box.center[2],
              ]}
              radius={Math.min(box.size[0], box.size[2]) / 2}
              onPick={handlePick}
              onHoverChange={setHoverId}
            />
            {labels && item.status !== 'ok' && statusLabels?.[item.status] && (
              <Html
                position={[
                  box.center[0],
                  box.center[1] + box.size[1] / 2,
                  box.center[2],
                ]}
                center
                zIndexRange={LABEL_Z_RANGE}
                pointerEvents='none'>
                <span
                  aria-hidden='true'
                  style={labelTextStyle('name', sceneTheme.label)}>
                  {`${item.label}・${statusLabels[item.status]}`}
                </span>
              </Html>
            )}
          </group>
        )
      })}
      {moving && (
        <DropGuide item={moving} model={model} sceneTheme={sceneTheme} />
      )}
    </>
  )
}

export interface ContainerSceneProps extends Omit<
  ContainerSceneContentProps,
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

/** 積み付け（等角の正射影の WebGL）。殻の renderSpatial から lazy で読む */
export const ContainerScene = ({
  canvasId,
  tier,
  active,
  onReady,
  onLost,
  onDeclined,
  ...content
}: ContainerSceneProps) => (
  <SceneCanvas
    id={canvasId}
    intent='data'
    tier={tier}
    orthographic
    active={active}
    onReady={onReady}
    onLost={onLost}
    onDeclined={onDeclined}>
    <ContainerSceneContent {...content} />
  </SceneCanvas>
)
