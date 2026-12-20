/**
 * 地図の上で量を高さで示す柱の形（純関数）。
 *
 * 柱の足元は円に近い多角形、高さは「台座 + 量 × 1 件あたりの高さ」。
 * 高さは必ず量に比例させ（台座は 0 件でも位置が分かるための一定の厚み）、
 * 数値は名札と表（SceneObjectList）で必ず添える。
 * 寸法の単一ソースは mapTokens の mapColumn.footprint。
 */
import { mapColumn } from '@/themes/mapTokens'
import type { SpatialItem } from '@/types/spatial'

/** 地球の半径（km）。足元の円を経緯度へ直すときに使う */
const EARTH_RADIUS_KM = 6371
/** 足元の円を何角形で近似するか */
const DEFAULT_SIDES = 24

export type LngLat = readonly [number, number]

/** 柱の寸法。省略した値は mapColumn.footprint */
export interface ColumnFootprint {
  radiusKm: number
  baseM: number
  stepM: number
}

/**
 * 足元の輪（閉じた多角形）。経度は緯度に応じて縮むので cos(緯度) で割り戻し、
 * 地図の上で円に見えるようにする。最初と最後の点は同じ（GeoJSON の決まり）
 */
export const columnRing = (
  center: LngLat,
  radiusKm: number = mapColumn.footprint.radiusKm,
  sides: number = DEFAULT_SIDES
): [number, number][] => {
  const [lng, lat] = center
  const n = Math.max(3, Math.round(sides))
  const dLat = (radiusKm / EARTH_RADIUS_KM) * (180 / Math.PI)
  // 極の近くで 0 割りにならないよう、cos の下限を置く
  const dLng = dLat / Math.max(Math.cos((lat * Math.PI) / 180), 1e-6)
  const ring: [number, number][] = []
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2
    ring.push([lng + dLng * Math.sin(a), lat + dLat * Math.cos(a)])
  }
  ring.push([ring[0][0], ring[0][1]])
  return ring
}

/**
 * 量から柱の高さ（m）を出す。負の量は 0 とみなし、台座だけを残す。
 * 量が無い（欠損）ときは null（柱を立てない。名札と表で「—」を出す）
 */
export const columnHeight = (
  value: number | undefined | null,
  footprint: Pick<ColumnFootprint, 'baseM' | 'stepM'> = mapColumn.footprint
): number | null => {
  if (value === undefined || value === null || !Number.isFinite(value)) {
    return null
  }
  return footprint.baseM + Math.max(0, value) * footprint.stepM
}

/**
 * 量の大きさに合わせた 1 件あたりの高さ（m）。
 * 既定の stepM は件数（1〜十数件）を想定しているので、量が大きいときは
 * いちばん高い柱が「既定の stepM × maxSteps」に収まるよう縮める。
 * 比例は保つ（すべての柱に同じ係数をかける）
 */
export const columnStep = (
  items: readonly Pick<SpatialItem, 'value'>[],
  maxSteps = 12,
  stepM: number = mapColumn.footprint.stepM
): number => {
  const max = items.reduce(
    (m, item) =>
      item.value !== undefined && Number.isFinite(item.value)
        ? Math.max(m, item.value)
        : m,
    0
  )
  return max > maxSteps ? (stepM * maxSteps) / max : stepM
}

/** 柱として描く対象。色は状態・系列の色をパレットから渡す */
export interface MapColumnItem extends SpatialItem {
  position: LngLat
  color?: string
}

export interface ColumnFeatureOptions {
  /** 立ち上がりの進み（0〜1）。高さにかける */
  progress?: number
  /** 色の既定（item.color が無いとき） */
  color: string
  footprint?: ColumnFootprint
  sides?: number
}

export interface ColumnFeatureProperties {
  id: string
  color: string
  height: number
}

/** 柱 1 本の地物（GeoJSON の Polygon） */
export interface ColumnFeature {
  type: 'Feature'
  id: string
  properties: ColumnFeatureProperties
  geometry: { type: 'Polygon'; coordinates: [number, number][][] }
}

export interface ColumnFeatureCollection {
  type: 'FeatureCollection'
  features: ColumnFeature[]
}

/** addColumnLayer の source に渡す GeoJSON */
export const columnFeatures = (
  items: readonly MapColumnItem[],
  {
    progress = 1,
    color,
    footprint = mapColumn.footprint,
    sides,
  }: ColumnFeatureOptions
): ColumnFeatureCollection => {
  const t = Math.min(1, Math.max(0, progress))
  return {
    type: 'FeatureCollection',
    features: items.flatMap((item): ColumnFeature[] => {
      const height = columnHeight(item.value, footprint)
      if (height === null) return []
      return [
        {
          type: 'Feature',
          id: item.id,
          properties: {
            id: item.id,
            color: item.color ?? color,
            height: height * t,
          },
          geometry: {
            type: 'Polygon',
            coordinates: [columnRing(item.position, footprint.radiusKm, sides)],
          },
        },
      ]
    }),
  }
}

/** 対象がすべて入る範囲 [[西, 南], [東, 北]]。位置が無ければ null */
export const columnBounds = (
  items: readonly Pick<SpatialItem, 'id' | 'position'>[],
  ids?: readonly string[]
): [[number, number], [number, number]] | null => {
  const picked = ids ? items.filter((item) => ids.includes(item.id)) : items
  let west = Infinity
  let south = Infinity
  let east = -Infinity
  let north = -Infinity
  for (const item of picked) {
    if (!item.position) continue
    const [lng, lat] = item.position
    west = Math.min(west, lng)
    east = Math.max(east, lng)
    south = Math.min(south, lat)
    north = Math.max(north, lat)
  }
  if (!Number.isFinite(west)) return null
  return [
    [west, south],
    [east, north],
  ]
}

/** 名札と表に出す数値（欠損は「—」） */
export const formatColumnValue = (item: Pick<SpatialItem, 'value' | 'unit'>) =>
  item.value === undefined || !Number.isFinite(item.value)
    ? '—'
    : `${item.value.toLocaleString()}${item.unit ?? ''}`
