import { useCallback, useState } from 'react'

import { spatialBreakpoint } from '@/themes/spatialTokens'
import type { ViewMode } from '@/types/spatial'

import { useMediaQueryMatch } from './useMediaQueryMatch'

/** 表示の切り替えを画面ごとに保存するキー */
export const viewModeStorageKey = (viewId: string) => `kaze:view-mode:${viewId}`

const VIEW_MODES: readonly ViewMode[] = ['flat', 'spatial', 'table']

const isViewMode = (v: unknown): v is ViewMode =>
  typeof v === 'string' && (VIEW_MODES as readonly string[]).includes(v)

const readStored = (viewId: string): ViewMode | null => {
  try {
    const v =
      typeof window !== 'undefined'
        ? window.localStorage.getItem(viewModeStorageKey(viewId))
        : null
    return isViewMode(v) ? v : null
  } catch {
    return null
  }
}

/** 幅が狭い画面（立体を選んでいても平面で描く） */
export const NARROW_VIEWPORT_QUERY = `(max-width: ${spatialBreakpoint.flatBelowPx - 0.02}px)`

export interface ViewModePreference {
  /** 実際に描く表示（狭い画面では spatial を flat に落とす） */
  mode: ViewMode
  /** 利用者が選んだ表示（保存される値） */
  chosen: ViewMode
  setMode: (mode: ViewMode) => void
  /** 幅が足りず、立体を選んでも平面で描いているか */
  narrow: boolean
}

/**
 * 表示の切り替え（平面 / 立体 / 表）を画面ごとに保存する。
 * 既定は平面。幅 480px 未満では、立体を選んでいても平面で描く
 * （選んだ値は保存したまま。幅が戻れば立体に戻る）。
 */
export const useViewModePreference = (
  viewId: string,
  defaultMode: ViewMode = 'flat'
): ViewModePreference => {
  const [chosen, setChosen] = useState<ViewMode>(
    () => readStored(viewId) ?? defaultMode
  )
  const narrow = useMediaQueryMatch(NARROW_VIEWPORT_QUERY)

  const setMode = useCallback(
    (next: ViewMode) => {
      setChosen(next)
      try {
        window.localStorage.setItem(viewModeStorageKey(viewId), next)
      } catch {
        // 保存できなくても、この画面の中では切り替える
      }
    },
    [viewId]
  )

  return {
    mode: narrow && chosen === 'spatial' ? 'flat' : chosen,
    chosen,
    setMode,
    narrow,
  }
}
