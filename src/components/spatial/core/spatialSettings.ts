/**
 * 空間表示の設定（動き・品質）と canvas の枠を持つ store
 *
 * Provider が無くても動くよう、既定の store をモジュールに 1 つ持つ。
 * Provider を置くと、その下だけ別の store（別の canvas の枠）になる。
 * 設定は localStorage の 'kaze:spatial-settings' に保存する。
 */

import { createContext, useContext, useSyncExternalStore } from 'react'

import type { RenderTier } from '@/types/spatial'

import { createCanvasBudget, type CanvasBudget } from './canvasBudget'
import { isRenderTier, type SpatialQuality } from './renderTier'

/** 動きの設定。system は OS に従う、reduce は常に減らす */
export type SpatialMotionSetting = 'system' | 'reduce'

export interface SpatialSettings {
  motion: SpatialMotionSetting
  quality: SpatialQuality
}

export const SPATIAL_SETTINGS_KEY = 'kaze:spatial-settings'

export const DEFAULT_SPATIAL_SETTINGS: SpatialSettings = {
  motion: 'system',
  quality: 'auto',
}

const isMotion = (v: unknown): v is SpatialMotionSetting =>
  v === 'system' || v === 'reduce'
const isQuality = (v: unknown): v is SpatialQuality =>
  v === 'auto' || v === 'saver' || v === 'off'

/** 保存された設定を読む。壊れた値は既定に戻す */
export const readSpatialSettings = (
  storage: Pick<Storage, 'getItem'> | null = safeStorage()
): SpatialSettings => {
  try {
    const raw = storage?.getItem(SPATIAL_SETTINGS_KEY)
    if (!raw) return DEFAULT_SPATIAL_SETTINGS
    const parsed: unknown = JSON.parse(raw)
    if (typeof parsed !== 'object' || parsed === null) {
      return DEFAULT_SPATIAL_SETTINGS
    }
    const record = parsed as Record<string, unknown>
    return {
      motion: isMotion(record.motion)
        ? record.motion
        : DEFAULT_SPATIAL_SETTINGS.motion,
      quality: isQuality(record.quality)
        ? record.quality
        : DEFAULT_SPATIAL_SETTINGS.quality,
    }
  } catch {
    return DEFAULT_SPATIAL_SETTINGS
  }
}

const safeStorage = (): Storage | null => {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null
  } catch {
    return null
  }
}

export interface SpatialSettingsStore {
  getSettings: () => SpatialSettings
  setSettings: (patch: Partial<SpatialSettings>) => void
  subscribe: (listener: () => void) => () => void
  budget: CanvasBudget
}

export interface SpatialSettingsStoreOptions {
  /** 初期値。保存値より優先しない（保存値が無いときだけ使う） */
  initial?: Partial<SpatialSettings>
  /** 保存しない（Storybook のツールバーで固定するときなど） */
  persist?: boolean
  budget?: CanvasBudget
}

export const createSpatialSettingsStore = (
  options: SpatialSettingsStoreOptions = {}
): SpatialSettingsStore => {
  const persist = options.persist ?? true
  const stored = persist ? readStoredOrNull() : null
  let settings: SpatialSettings = stored ?? {
    ...DEFAULT_SPATIAL_SETTINGS,
    ...options.initial,
  }
  const listeners = new Set<() => void>()
  return {
    getSettings: () => settings,
    setSettings: (patch) => {
      const next = { ...settings, ...patch }
      if (next.motion === settings.motion && next.quality === settings.quality)
        return
      settings = next
      if (persist) {
        try {
          safeStorage()?.setItem(SPATIAL_SETTINGS_KEY, JSON.stringify(next))
        } catch {
          // 保存できなくても、この画面の中では効かせる
        }
      }
      for (const listener of [...listeners]) listener()
    },
    subscribe: (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    budget: options.budget ?? createCanvasBudget(),
  }
}

const readStoredOrNull = (): SpatialSettings | null => {
  try {
    return safeStorage()?.getItem(SPATIAL_SETTINGS_KEY)
      ? readSpatialSettings()
      : null
  } catch {
    return null
  }
}

/** Provider が渡す値 */
export interface SpatialSettingsContextValue {
  store: SpatialSettingsStore
  /** Storybook の docs ページなどで、押すまで立体を起動しない */
  docsClickToStart: boolean
  /** 描画の段を固定する（Storybook のツールバー・検査用） */
  tierOverride: RenderTier | null
  /** 設定より優先する動きの指定（Storybook のツールバー用） */
  motionOverride: SpatialMotionSetting | null
}

let defaultStore: SpatialSettingsStore | null = null

/** Provider が無いときの store（画面全体で 1 つ） */
export const getDefaultSpatialSettingsStore = (): SpatialSettingsStore => {
  defaultStore ??= createSpatialSettingsStore()
  return defaultStore
}

/** テスト用: 既定の store を作り直す */
export const resetDefaultSpatialSettingsStore = () => {
  defaultStore = null
}

export const SpatialSettingsContext =
  createContext<SpatialSettingsContextValue | null>(null)

export interface UseSpatialSettingsResult extends SpatialSettings {
  setMotion: (motion: SpatialMotionSetting) => void
  setQuality: (quality: SpatialQuality) => void
  budget: CanvasBudget
  docsClickToStart: boolean
  tierOverride: RenderTier | null
  /** アプリ内で「動きを減らす」になっているか（OS の設定は含まない） */
  motionReduced: boolean
}

/** 空間表示の設定を読む。Provider が無くても既定の store で動く */
export const useSpatialSettings = (): UseSpatialSettingsResult => {
  const ctx = useContext(SpatialSettingsContext)
  const store = ctx?.store ?? getDefaultSpatialSettingsStore()
  const settings = useSyncExternalStore(
    store.subscribe,
    store.getSettings,
    store.getSettings
  )
  const motion = ctx?.motionOverride ?? settings.motion
  const tierOverride =
    ctx?.tierOverride && isRenderTier(ctx.tierOverride)
      ? ctx.tierOverride
      : null
  return {
    motion,
    quality: settings.quality,
    setMotion: (m) => store.setSettings({ motion: m }),
    setQuality: (q) => store.setSettings({ quality: q }),
    budget: store.budget,
    docsClickToStart: ctx?.docsClickToStart ?? false,
    tierOverride,
    motionReduced: motion === 'reduce',
  }
}
