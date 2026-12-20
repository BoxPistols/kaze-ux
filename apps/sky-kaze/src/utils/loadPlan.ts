/**
 * 積み付け計画（見積もり）
 *
 * 伝票の寸法と車格から、荷物を荷台へどう積むかを推定する。
 * 実際の積み付けを決めるものではなく、出発前に「載るか・どこが詰まるか」を
 * 見通すための下書き。同じ入力からは毎回同じ配置を返す（純関数）。
 *
 * 座標は DS の積み付け（ContainerView3D）と同じ。単位は cm で、
 * 荷台の奥・左・床の角が原点。x は横、z は手前が正、y は高さ。
 */
import type {
  ContainerBay,
  ContainerItem,
  ContainerSize,
} from '@/components/spatial/container'

import { loadRate } from './dispatch'

// ── 寸法 ──────────────────────────────────────────

/**
 * 伝票の寸法（LxWxH cm）を読む。
 * L は荷台の奥行き、W は横、H は高さに当てる。読めないときは null
 */
export const parseDimensions = (text: string): ContainerSize | null => {
  const parts = text
    .trim()
    .split(/\s*[xX×*]\s*/)
    .map((p) => Number(p))
  if (parts.length !== 3) return null
  if (parts.some((n) => !Number.isFinite(n) || n <= 0)) return null
  const [length, width, height] = parts
  return { width, depth: length, height }
}

// ── 荷台 ──────────────────────────────────────────

export type VehicleClass = '2t' | '4t' | '10t'

/**
 * 車格ごとの荷台の内寸（cm）。一般的な箱車の推定値で、車両ごとの実測ではない
 */
export const VEHICLE_BAY: Record<VehicleClass, ContainerBay> = {
  '2t': { width: 160, depth: 310, height: 170 },
  '4t': { width: 210, depth: 620, height: 220 },
  '10t': { width: 235, depth: 960, height: 240 },
}

/** 車両名（「4tトラック」「2tバン」）から車格を読む。分からなければ null */
export const vehicleClassOf = (vehicle: string): VehicleClass | null => {
  const match = /(\d+)\s*t/i.exec(vehicle)
  if (!match) return null
  const key = `${Number(match[1])}t`
  return key in VEHICLE_BAY ? (key as VehicleClass) : null
}

/** 車両名から荷台の内寸（推定）を引く */
export const vehicleBayOf = (vehicle: string): ContainerBay | null => {
  const cls = vehicleClassOf(vehicle)
  return cls ? VEHICLE_BAY[cls] : null
}

// ── 計画 ──────────────────────────────────────────

/** 積む荷物 1 件分の入力 */
export interface LoadPlanInput {
  id: string
  /** 一覧・読み上げに使う名前 */
  label: string
  /** 伝票の寸法（LxWxH cm） */
  dimensions: string
  /** kg */
  weight: number
}

/** 載せられなかった理由 */
export type UnplacedReason = 'size-unknown' | 'too-large' | 'weight' | 'space'

export const UNPLACED_REASON_LABELS: Record<UnplacedReason, string> = {
  'size-unknown': '寸法が未記入',
  'too-large': '荷台に入らない大きさ',
  weight: '最大積載量を超える',
  space: '荷台の空きが足りない',
}

export interface UnplacedItem {
  id: string
  label: string
  weight: number
  reason: UnplacedReason
}

export interface LoadPlan {
  bay: ContainerBay
  /** 荷台に置けた荷物（DS の ContainerItem 形式） */
  placed: ContainerItem[]
  /** 載せられなかった荷物。重い順 */
  unplaced: UnplacedItem[]
  /** 置けた荷物の重さの合計（kg） */
  placedWeight: number
  /** 重さの積載率（%）。dispatch の loadRate と同じ式・同じ丸め */
  weightRate: number
  /** 容積の積載率（%）。置けた荷物の体積 ÷ 荷台の容積 */
  volumeRate: number
}

export interface LoadPlanOptions {
  bay: ContainerBay
  /** 最大積載量（kg） */
  maxLoadWeight: number
  /**
   * 積載率に使う現在の積載量（kg）。配車表と同じ値（driverLoad）を渡すと、
   * 表と計画で積載率が一致する。省略時は置けた荷物の重さの合計
   */
  loadWeight?: number
}

const volumeOf = (s: ContainerSize) => s.width * s.depth * s.height

/** 重い順。同じ重さは id 順にして、毎回同じ並びにする */
const byWeightDesc = (a: LoadPlanInput, b: LoadPlanInput) =>
  b.weight - a.weight || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)

/** 棚詰めのカーソル。行（横の並び）→ 段（床から上へ）の順に進む */
interface Cursor {
  /** 行の中で次に置く横位置 */
  x: number
  /** いまの行の奥端 */
  z: number
  /** いまの段の床の高さ */
  y: number
  /** いまの行の奥行き（行の中で最も深い荷物） */
  rowDepth: number
  /** いまの段の高さ（段の中で最も高い荷物） */
  layerHeight: number
}

const START: Cursor = { x: 0, z: 0, y: 0, rowDepth: 0, layerHeight: 0 }

/** 置ける向き。伝票どおりと、床の上で 90° 回したもの */
const orientationsOf = (size: ContainerSize, bay: ContainerBay) => {
  const list: ContainerSize[] = [size]
  if (size.width !== size.depth) {
    list.push({ width: size.depth, depth: size.width, height: size.height })
  }
  return list.filter(
    (o) =>
      o.width <= bay.width && o.depth <= bay.depth && o.height <= bay.height
  )
}

/**
 * カーソルの位置から置く場所を探す。行が埋まれば次の行、床が埋まれば次の段へ。
 * 置けたら新しいカーソルと位置を返す（元のカーソルは変えない）
 */
const tryPlace = (
  start: Cursor,
  orientations: readonly ContainerSize[],
  bay: ContainerBay
): { cursor: Cursor; size: ContainerSize } | null => {
  let c = start
  // 行送り・段送りは有限回で尽きるが、念のため上限を置く
  for (let guard = 0; guard < 1000; guard++) {
    for (const o of orientations) {
      if (
        c.x + o.width <= bay.width &&
        c.z + o.depth <= bay.depth &&
        c.y + o.height <= bay.height
      ) {
        return { cursor: c, size: o }
      }
    }
    if (c.x > 0) {
      // 次の行へ
      c = { ...c, x: 0, z: c.z + c.rowDepth, rowDepth: 0 }
    } else if (c.z > 0) {
      // 次の段へ
      c = {
        x: 0,
        z: 0,
        y: c.y + c.layerHeight,
        rowDepth: 0,
        layerHeight: 0,
      }
    } else {
      return null
    }
  }
  return null
}

/**
 * 重い順に棚へ詰める。
 *
 * 奥（z=0）の左から横へ並べ、横が埋まれば手前の行へ、床が埋まればその段の
 * いちばん高い荷物の上に次の段を作る。重いものほど下・奥に入る。
 * 一度進んだカーソルは戻らないので、空きの再利用はしない（見積もりとして十分で、
 * 結果が入力の順だけで決まる）
 */
export const planLoad = (
  inputs: readonly LoadPlanInput[],
  { bay, maxLoadWeight, loadWeight }: LoadPlanOptions
): LoadPlan => {
  const placed: ContainerItem[] = []
  const unplaced: UnplacedItem[] = []
  let cursor = START
  let placedWeight = 0
  let placedVolume = 0

  for (const input of [...inputs].sort(byWeightDesc)) {
    const miss = (reason: UnplacedReason) =>
      unplaced.push({
        id: input.id,
        label: input.label,
        weight: input.weight,
        reason,
      })

    const size = parseDimensions(input.dimensions)
    if (!size) {
      miss('size-unknown')
      continue
    }
    const orientations = orientationsOf(size, bay)
    if (orientations.length === 0) {
      miss('too-large')
      continue
    }
    if (placedWeight + input.weight > maxLoadWeight) {
      miss('weight')
      continue
    }
    const hit = tryPlace(cursor, orientations, bay)
    if (!hit) {
      miss('space')
      continue
    }
    const at = hit.cursor
    placed.push({
      id: input.id,
      label: input.label,
      size: hit.size,
      position: { x: at.x, y: at.y, z: at.z },
      weightKg: input.weight,
    })
    cursor = {
      x: at.x + hit.size.width,
      z: at.z,
      y: at.y,
      rowDepth: Math.max(at.rowDepth, hit.size.depth),
      layerHeight: Math.max(at.layerHeight, hit.size.height),
    }
    placedWeight += input.weight
    placedVolume += volumeOf(hit.size)
  }

  const bayVolume = volumeOf(bay)
  return {
    bay,
    placed,
    unplaced,
    placedWeight,
    weightRate: loadRate({
      currentLoadWeight: loadWeight ?? placedWeight,
      maxLoadWeight,
    }),
    volumeRate:
      bayVolume > 0 ? Math.round((placedVolume / bayVolume) * 100) : 0,
  }
}
