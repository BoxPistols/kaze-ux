import { useMemo, useState, useSyncExternalStore, type ReactNode } from 'react'

import { ReducedMotionPreferenceContext } from '@/hooks/useReducedMotion'
import type { RenderTier } from '@/types/spatial'

import {
  createSpatialSettingsStore,
  SpatialSettingsContext,
  type SpatialMotionSetting,
  type SpatialSettings,
  type SpatialSettingsContextValue,
} from './spatialSettings'

export interface SpatialSettingsProviderProps {
  children: ReactNode
  /** 保存値が無いときの初期値 */
  defaultSettings?: Partial<SpatialSettings>
  /**
   * 押すまで立体を起動しない。Storybook の docs ページのように
   * 1 画面に立体が並ぶ場所で、canvas を一度に作らせないために使う
   */
  docsClickToStart?: boolean
  /** 描画の段を固定する（Storybook のツールバー・検査用）。null で自動 */
  tierOverride?: RenderTier | null
  /** 動きの設定を固定する（Storybook のツールバー用）。null で利用者の設定 */
  motionOverride?: SpatialMotionSetting | null
  /** 設定を localStorage に保存するか。既定は true */
  persist?: boolean
}

/**
 * 空間表示の設定（動き・品質）と、同時に生かす canvas の枠を配る。
 *
 * アプリの根元に 1 つ置く。置かなくても部品は既定の設定で動く。
 * motion が reduce のとき、配下の useReducedMotion() も true を返す
 * （AnimatedNumber など 3D 以外の動きもまとめて止まる）。
 */
export const SpatialSettingsProvider = ({
  children,
  defaultSettings,
  docsClickToStart = false,
  tierOverride = null,
  motionOverride = null,
  persist = true,
}: SpatialSettingsProviderProps) => {
  // store は Provider の寿命で 1 つ（再描画で作り直さない）
  const [store] = useState(() =>
    createSpatialSettingsStore({ initial: defaultSettings, persist })
  )
  const settings = useSyncExternalStore(
    store.subscribe,
    store.getSettings,
    store.getSettings
  )
  const value = useMemo<SpatialSettingsContextValue>(
    () => ({ store, docsClickToStart, tierOverride, motionOverride }),
    [store, docsClickToStart, tierOverride, motionOverride]
  )
  const reduce = (motionOverride ?? settings.motion) === 'reduce'
  return (
    <SpatialSettingsContext.Provider value={value}>
      <ReducedMotionPreferenceContext.Provider value={reduce}>
        {children}
      </ReducedMotionPreferenceContext.Provider>
    </SpatialSettingsContext.Provider>
  )
}
