/**
 * 積み付けの計算（three を import しない純関数）
 *
 * - 10cm の格子へ吸着する（snapCm / snapPosition）
 * - 重なりとはみ出しを判定する（boxesOverlap / isOutsideBay）
 * - 積載率（容積）を出す
 * - 一覧・読み上げ用の SpatialItem と要約文を作る
 *
 * 立体（ContainerScene）と平面（ContainerPlan2D）はどちらもこの結果だけを描く。
 */

import type { SpatialItem } from '@/types/spatial'

import type { ContainerMessages } from './containerMessages'
import type {
  ContainerBay,
  ContainerItem,
  ContainerItemStatus,
  ContainerMoveResult,
  ContainerPosition,
  ContainerResolvedItem,
  ContainerSize,
} from './containerTypes'

/** 吸着の格子（cm）。キー操作の 1 目もこの値 */
export const CONTAINER_GRID_CM = 10

/** Shift を押したときの目数 */
export const CONTAINER_BIG_STEP = 10

/** 立体の 1 単位あたりの cm（1 単位 = 1m） */
export const CM_PER_UNIT = 100

/** 面が接しているだけのものを重なりと数えないための許容（cm） */
const EPSILON = 1e-6

/** 格子へ吸着する。-0 は 0 にそろえる */
export const snapCm = (value: number, grid: number = CONTAINER_GRID_CM) => {
  if (grid <= 0) return Math.round(value)
  const snapped = Math.round(value / grid) * grid
  return snapped === 0 ? 0 : snapped
}

export const snapPosition = (
  position: ContainerPosition,
  grid: number = CONTAINER_GRID_CM
): ContainerPosition => ({
  x: snapCm(position.x, grid),
  y: snapCm(position.y, grid),
  z: snapCm(position.z, grid),
})

interface BoxLike {
  size: ContainerSize
  position: ContainerPosition
}

/** 2 つの箱が重なるか（面で接するだけなら重ならない） */
export const boxesOverlap = (a: BoxLike, b: BoxLike): boolean =>
  a.position.x < b.position.x + b.size.width - EPSILON &&
  b.position.x < a.position.x + a.size.width - EPSILON &&
  a.position.y < b.position.y + b.size.height - EPSILON &&
  b.position.y < a.position.y + a.size.height - EPSILON &&
  a.position.z < b.position.z + b.size.depth - EPSILON &&
  b.position.z < a.position.z + a.size.depth - EPSILON

/** 荷台の外へ出ているか */
export const isOutsideBay = (box: BoxLike, bay: ContainerBay): boolean =>
  box.position.x < -EPSILON ||
  box.position.y < -EPSILON ||
  box.position.z < -EPSILON ||
  box.position.x + box.size.width > bay.width + EPSILON ||
  box.position.y + box.size.height > bay.height + EPSILON ||
  box.position.z + box.size.depth > bay.depth + EPSILON

const clamp = (value: number, min: number, max: number) =>
  Math.min(Math.max(value, min), Math.max(min, max))

/** 荷台の中へ収める（荷台より大きい荷物は奥・左・床に寄せる） */
export const clampToBay = (
  position: ContainerPosition,
  size: ContainerSize,
  bay: ContainerBay
): ContainerPosition => ({
  x: clamp(position.x, 0, bay.width - size.width),
  y: clamp(position.y, 0, bay.height - size.height),
  z: clamp(position.z, 0, bay.depth - size.depth),
})

/** 他の荷物と重ならないか（自分は除く） */
export const overlapsOthers = (
  id: string,
  box: BoxLike,
  items: readonly ContainerItem[]
): string[] =>
  items
    .filter((other) => other.id !== id && boxesOverlap(box, other))
    .map((other) => other.id)

/** 重なり・はみ出しを判定する */
export const resolveContainerItems = (
  items: readonly ContainerItem[],
  bay: ContainerBay
): ContainerResolvedItem[] =>
  items.map((item) => {
    const overlapsWith = overlapsOthers(item.id, item, items)
    const outside = Boolean(item.overflow) || isOutsideBay(item, bay)
    const status: ContainerItemStatus = outside
      ? 'overflow'
      : overlapsWith.length > 0
        ? 'overlap'
        : 'ok'
    return { ...item, overlapsWith, outside, status }
  })

const volumeOf = (size: ContainerSize) => size.width * size.depth * size.height

/**
 * 積載率（容積、0〜1）。荷台の中にある荷物だけを数える。
 * 重なっている部分は二重に数えないよう、重なりのある荷物同士は
 * 交わりの体積を引く（3 つ以上が同じ場所で重なる稀な場合は近似）。
 */
export const loadRateOf = (
  items: readonly ContainerResolvedItem[],
  bay: ContainerBay
): number => {
  const bayVolume = volumeOf(bay)
  if (bayVolume <= 0) return 0
  const inside = items.filter((item) => !item.outside)
  let used = inside.reduce((sum, item) => sum + volumeOf(item.size), 0)
  for (let i = 0; i < inside.length; i++) {
    for (let j = i + 1; j < inside.length; j++) {
      used -= intersectionVolume(inside[i], inside[j])
    }
  }
  return Math.min(1, Math.max(0, used / bayVolume))
}

const overlap1d = (a0: number, a1: number, b0: number, b1: number) =>
  Math.max(0, Math.min(a1, b1) - Math.max(a0, b0))

const intersectionVolume = (a: BoxLike, b: BoxLike) =>
  overlap1d(
    a.position.x,
    a.position.x + a.size.width,
    b.position.x,
    b.position.x + b.size.width
  ) *
  overlap1d(
    a.position.y,
    a.position.y + a.size.height,
    b.position.y,
    b.position.y + b.size.height
  ) *
  overlap1d(
    a.position.z,
    a.position.z + a.size.depth,
    b.position.z,
    b.position.z + b.size.depth
  )

/** 立体（1 単位 = 1m、荷台の中心が原点）での箱の中心と寸法 */
export interface ContainerWorldBox {
  center: readonly [number, number, number]
  size: readonly [number, number, number]
}

export const toWorldBox = (
  box: BoxLike,
  bay: ContainerBay
): ContainerWorldBox => ({
  center: [
    (box.position.x + box.size.width / 2 - bay.width / 2) / CM_PER_UNIT,
    (box.position.y + box.size.height / 2) / CM_PER_UNIT,
    (box.position.z + box.size.depth / 2 - bay.depth / 2) / CM_PER_UNIT,
  ],
  size: [
    box.size.width / CM_PER_UNIT,
    box.size.height / CM_PER_UNIT,
    box.size.depth / CM_PER_UNIT,
  ],
})

/** 立体の角（奥・左・下）の座標から cm の位置へ戻す */
export const fromWorldCorner = (
  corner: { x: number; y: number; z: number },
  bay: ContainerBay
): ContainerPosition => ({
  x: corner.x * CM_PER_UNIT + bay.width / 2,
  y: corner.y * CM_PER_UNIT,
  z: corner.z * CM_PER_UNIT + bay.depth / 2,
})

/** cm の位置から立体の角（奥・左・下）の座標へ */
export const toWorldCorner = (
  position: ContainerPosition,
  bay: ContainerBay
): { x: number; y: number; z: number } => ({
  x: (position.x - bay.width / 2) / CM_PER_UNIT,
  y: position.y / CM_PER_UNIT,
  z: (position.z - bay.depth / 2) / CM_PER_UNIT,
})

export interface ContainerModel {
  bay: ContainerBay
  items: readonly ContainerResolvedItem[]
  /** 積載率（0〜1） */
  loadRate: number
  overlapCount: number
  overflowCount: number
  totalWeightKg: number | null
  summary: string
  /** 一覧・読み上げ・選択の巡回に使う */
  spatialItems: readonly SpatialItem[]
  /** 立体の外接半径（荷台とはみ出した荷物を含む） */
  sceneRadius: number
}

export interface ContainerModelInput {
  bay: ContainerBay
  items: readonly ContainerItem[]
  messages: ContainerMessages
}

/** 状態の文（重なりの相手の名前を含む） */
export const statusTextOf = (
  item: ContainerResolvedItem,
  items: readonly ContainerResolvedItem[],
  messages: ContainerMessages
): string => {
  if (item.status === 'overlap') {
    const others = item.overlapsWith
      .map((id) => items.find((other) => other.id === id)?.label ?? id)
      .join('・')
    return `${messages.status.overlap}（${messages.overlapWith(others)}）`
  }
  return messages.status[item.status]
}

export const containerModel = ({
  bay,
  items,
  messages,
}: ContainerModelInput): ContainerModel => {
  const resolved = resolveContainerItems(items, bay)
  const loadRate = loadRateOf(resolved, bay)
  const overlapCount = resolved.filter((i) => i.status === 'overlap').length
  const overflowCount = resolved.filter((i) => i.status === 'overflow').length
  const weights = resolved
    .map((item) => item.weightKg)
    .filter((kg): kg is number => kg !== undefined)
  const totalWeightKg =
    weights.length > 0 ? weights.reduce((sum, kg) => sum + kg, 0) : null

  const spatialItems: SpatialItem[] = resolved.map((item) => {
    const world = toWorldBox(item, bay)
    return {
      id: item.id,
      label: item.label,
      description: messages.detail({
        size: messages.size(item.size.width, item.size.depth, item.size.height),
        position: messages.position(
          item.position.x,
          item.position.y,
          item.position.z
        ),
        status: statusTextOf(item, resolved, messages),
      }),
      value: item.weightKg,
      unit: item.weightKg !== undefined ? 'kg' : undefined,
      position: [world.center[0], world.center[2]],
      elevation: item.position.y / CM_PER_UNIT,
      group: item.status,
    }
  })

  // 荷台とはみ出した荷物の両方が入る外接球
  const halfX =
    Math.max(
      bay.width / 2,
      ...resolved.map(
        (i) =>
          Math.abs(i.position.x + i.size.width / 2 - bay.width / 2) +
          i.size.width / 2
      )
    ) / CM_PER_UNIT
  const halfZ =
    Math.max(
      bay.depth / 2,
      ...resolved.map(
        (i) =>
          Math.abs(i.position.z + i.size.depth / 2 - bay.depth / 2) +
          i.size.depth / 2
      )
    ) / CM_PER_UNIT
  const top =
    Math.max(bay.height, ...resolved.map((i) => i.position.y + i.size.height)) /
    CM_PER_UNIT

  return {
    bay,
    items: resolved,
    loadRate,
    overlapCount,
    overflowCount,
    totalWeightKg,
    summary: messages.summary({
      ratePercent: Math.round(loadRate * 100),
      count: resolved.length,
      overlap: overlapCount,
      overflow: overflowCount,
      totalWeightKg,
    }),
    spatialItems,
    sceneRadius: Math.max(0.5, Math.hypot(halfX, halfZ, top / 2)),
  }
}

/**
 * 移動を確定してよいか。格子へ吸着し、荷台の中へ収め、
 * 他の荷物と重なるなら確定させない。
 */
export const resolveContainerMove = (
  item: ContainerItem,
  position: ContainerPosition,
  items: readonly ContainerItem[],
  bay: ContainerBay,
  grid: number = CONTAINER_GRID_CM
): ContainerMoveResult => {
  const next = clampToBay(snapPosition(position, grid), item.size, bay)
  const hits = overlapsOthers(
    item.id,
    { size: item.size, position: next },
    items
  )
  return hits.length > 0
    ? { ok: false, reason: 'overlap', position: next }
    : { ok: true, position: next }
}
