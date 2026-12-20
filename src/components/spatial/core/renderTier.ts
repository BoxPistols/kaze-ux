/**
 * 描画の段（RenderTier）を決める純関数
 *
 * 端末の力・利用者の設定・表示の環境から、立体をどこまで描くかを決める。
 * - off: WebGL が無い、強制カラー、利用者が「使わない」を選んだ
 * - low: ソフトウェア描画、メモリまたはコアが少ない、Save-Data、省電力
 * - medium: 指で操作する端末、または判定できないとき
 * - high: それ以外
 *
 * 検査と不具合の再現のため、URL の ?3d= と localStorage の kaze:3d-tier で
 * 段を固定できる（WebGL が無い環境では固定しても off のまま）。
 */

import type { DsMessages } from '@/locale/messages'
import {
  spatialTier,
  TIER_OVERRIDE_KEY,
  TIER_OVERRIDE_PARAM,
} from '@/themes/spatialTokens'
import type { RenderTier, WebGLSupport } from '@/types/spatial'

/** 立体表示の品質の設定（SpatialPreferences で選ぶ） */
export type SpatialQuality = 'auto' | 'saver' | 'off'

/** 段を決めた理由。平面で描く理由の表示と、検査の手がかりに使う */
export type RenderTierReason =
  | 'override'
  | 'unsupported'
  | 'blocked'
  | 'forced-colors'
  | 'user-off'
  | 'software'
  | 'low-memory'
  | 'low-cores'
  | 'save-data'
  | 'saver'
  | 'low-battery'
  | 'coarse-pointer'
  | 'unknown'
  | 'capable'

export interface RenderTierInput {
  support: WebGLSupport
  /** ?3d= または kaze:3d-tier で固定した段 */
  override?: RenderTier | null
  /** forced-colors: active（Windows のハイコントラストなど） */
  forcedColors?: boolean
  quality?: SpatialQuality
  /** navigator.deviceMemory（GB）。取れなければ undefined */
  deviceMemory?: number
  /** navigator.hardwareConcurrency。取れなければ undefined */
  hardwareConcurrency?: number
  /** navigator.connection.saveData */
  saveData?: boolean
  /** pointer: coarse */
  coarsePointer?: boolean
  /** 電池。取れなければ null */
  battery?: { level: number; charging: boolean } | null
}

export interface RenderTierResult {
  tier: RenderTier
  reason: RenderTierReason
}

const RENDER_TIERS: readonly RenderTier[] = ['off', 'low', 'medium', 'high']

/** 文字列が RenderTier か */
export const isRenderTier = (value: unknown): value is RenderTier =>
  typeof value === 'string' &&
  (RENDER_TIERS as readonly string[]).includes(value)

/** 段を決める（表の上から順に当てはめる） */
export const resolveRenderTier = (input: RenderTierInput): RenderTierResult => {
  const { support, override, quality = 'auto' } = input
  const { downgrade } = spatialTier

  // WebGL が無ければ、上書きしても描けない
  if (!support.available) {
    return {
      tier: 'off',
      reason: support.reason === 'no-api' ? 'unsupported' : 'blocked',
    }
  }
  if (override) return { tier: override, reason: 'override' }
  if (input.forcedColors) return { tier: 'off', reason: 'forced-colors' }
  if (quality === 'off') return { tier: 'off', reason: 'user-off' }

  if (support.software) return { tier: 'low', reason: 'software' }
  if (
    input.deviceMemory !== undefined &&
    input.deviceMemory <= downgrade.maxMemoryGb
  ) {
    return { tier: 'low', reason: 'low-memory' }
  }
  if (
    input.hardwareConcurrency !== undefined &&
    input.hardwareConcurrency <= downgrade.maxCores
  ) {
    return { tier: 'low', reason: 'low-cores' }
  }
  if (downgrade.saveData && input.saveData) {
    return { tier: 'low', reason: 'save-data' }
  }
  if (quality === 'saver') return { tier: 'low', reason: 'saver' }
  if (
    input.battery &&
    !input.battery.charging &&
    input.battery.level < downgrade.minBattery
  ) {
    return { tier: 'low', reason: 'low-battery' }
  }

  if (input.coarsePointer) return { tier: 'medium', reason: 'coarse-pointer' }
  // 描画器も端末の力も分からなければ、控えめな段にする
  if (
    support.renderer === null &&
    input.hardwareConcurrency === undefined &&
    input.deviceMemory === undefined
  ) {
    return { tier: 'medium', reason: 'unknown' }
  }
  return { tier: 'high', reason: 'capable' }
}

/** 段 a が b 以上か */
export const tierAtLeast = (a: RenderTier, b: RenderTier): boolean =>
  RENDER_TIERS.indexOf(a) >= RENDER_TIERS.indexOf(b)

/** 段を 1 つ下げる（PerformanceMonitor で fps が落ち続けたとき） */
export const downgradeTier = (tier: RenderTier): RenderTier =>
  RENDER_TIERS[Math.max(0, RENDER_TIERS.indexOf(tier) - 1)]

/**
 * 上書きを読む。URL の ?3d= が localStorage の kaze:3d-tier より優先。
 * 知らない値は無視する（打ち間違いで立体が消えないように）。
 */
export const readTierOverride = (
  env: {
    search?: string
    storage?: Pick<Storage, 'getItem'> | null
  } = {}
): RenderTier | null => {
  const search =
    env.search ?? (typeof window !== 'undefined' ? window.location.search : '')
  try {
    const fromUrl = new URLSearchParams(search).get(TIER_OVERRIDE_PARAM)
    if (isRenderTier(fromUrl)) return fromUrl
  } catch {
    // URL を読めなくても上書きが無いだけ
  }
  const storage =
    env.storage !== undefined
      ? env.storage
      : typeof window !== 'undefined'
        ? window.localStorage
        : null
  try {
    const fromStorage = storage?.getItem(TIER_OVERRIDE_KEY) ?? null
    if (isRenderTier(fromStorage)) return fromStorage
  } catch {
    // プライベートモードなどで storage が使えない
  }
  return null
}

/** canvas の設定（SceneCanvas に渡す） */
export interface TierCanvasOptions {
  /** [下限, 上限]。上限は tier ごと */
  dpr: [number, number]
  antialias: boolean
  powerPreference: 'high-performance' | 'default' | 'low-power'
}

export const tierCanvasOptions = (tier: RenderTier): TierCanvasOptions => {
  const t = spatialTier.tiers[tier]
  return {
    dpr: [1, t.dprMax],
    antialias: t.antialias,
    powerPreference:
      tier === 'high'
        ? 'high-performance'
        : tier === 'medium'
          ? 'default'
          : 'low-power',
  }
}

type StatusKey = keyof DsMessages['spatial']['status']

/**
 * 平面・静止画で描く理由を、messages.spatial.status のキーへ。
 * 立体を描けるなら null。
 */
export const tierStatusKey = (
  result: RenderTierResult,
  intent: 'data' | 'decor' = 'data'
): StatusKey | null => {
  const mode = spatialTier.tiers[result.tier][intent]
  if (mode === 'webgl') return null
  switch (result.reason) {
    case 'unsupported':
      return 'unsupported'
    case 'blocked':
      return 'blocked'
    case 'forced-colors':
      return 'forcedColors'
    case 'user-off':
    case 'override':
      return 'userOff'
    default:
      return 'lowPower'
  }
}
