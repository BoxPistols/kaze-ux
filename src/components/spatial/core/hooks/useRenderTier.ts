import { useEffect, useMemo, useState } from 'react'

import {
  readTierOverride,
  resolveRenderTier,
  type RenderTierResult,
} from '../renderTier'
import { useSpatialSettings } from '../spatialSettings'
import { detectWebGLSupport } from '../support'
import {
  COARSE_POINTER_MEDIA,
  FORCED_COLORS_QUERY,
  useMediaQueryMatch,
} from './useMediaQueryMatch'

type NavigatorWithHints = Navigator & {
  deviceMemory?: number
  connection?: { saveData?: boolean }
  getBattery?: () => Promise<{ level: number; charging: boolean }>
}

const readNavigator = () => {
  if (typeof navigator === 'undefined') return {}
  const nav = navigator as NavigatorWithHints
  return {
    deviceMemory:
      typeof nav.deviceMemory === 'number' ? nav.deviceMemory : undefined,
    hardwareConcurrency:
      typeof nav.hardwareConcurrency === 'number' && nav.hardwareConcurrency > 0
        ? nav.hardwareConcurrency
        : undefined,
    saveData: nav.connection?.saveData === true,
  }
}

/**
 * 描画の段（RenderTier）と、その理由。
 *
 * 端末の力・WebGL の可否・強制カラー・指の操作・利用者の品質設定・
 * 上書き（Provider の tierOverride → ?3d= → kaze:3d-tier の順）から決める。
 * 上書きがあるときは、性能の注意（failIfMajorPerformanceCaveat）を外して
 * WebGL を試す（SwiftShader の検査環境でも描けるように）。
 */
export const useRenderTier = (): RenderTierResult => {
  const { quality, tierOverride } = useSpatialSettings()
  const forcedColors = useMediaQueryMatch(FORCED_COLORS_QUERY)
  const coarsePointer = useMediaQueryMatch(COARSE_POINTER_MEDIA)
  const [override] = useState(() => tierOverride ?? readTierOverride())
  const effectiveOverride = tierOverride ?? override
  const support = useMemo(
    () =>
      detectWebGLSupport({
        failIfMajorPerformanceCaveat: effectiveOverride === null,
      }),
    [effectiveOverride]
  )
  const [battery, setBattery] = useState<{
    level: number
    charging: boolean
  } | null>(null)

  useEffect(() => {
    if (typeof navigator === 'undefined') return
    const nav = navigator as NavigatorWithHints
    if (typeof nav.getBattery !== 'function') return
    let alive = true
    nav
      .getBattery()
      .then((b) => {
        if (alive) setBattery({ level: b.level, charging: b.charging })
      })
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [])

  return useMemo(
    () =>
      resolveRenderTier({
        support,
        override: effectiveOverride,
        forcedColors,
        quality,
        coarsePointer,
        battery,
        ...readNavigator(),
      }),
    [support, effectiveOverride, forcedColors, quality, coarsePointer, battery]
  )
}
