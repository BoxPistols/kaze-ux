import { useEffect, useState, useSyncExternalStore } from 'react'

import type { SpatialIntent } from '@/types/spatial'

import { useSpatialSettings } from '../spatialSettings'

export type CanvasSlotState = 'idle' | 'granted' | 'denied'

/**
 * canvas の枠を取る。want が true の間だけ持ち、false になるか外れたら返す。
 * data に譲るために枠を返させられたら denied になる。
 */
export const useCanvasSlot = (
  id: string,
  intent: SpatialIntent,
  want: boolean
): CanvasSlotState => {
  const { budget } = useSpatialSettings()
  const [denied, setDenied] = useState(false)
  const has = useSyncExternalStore(
    budget.subscribe,
    () => budget.has(id),
    () => false
  )

  useEffect(() => {
    if (!want) {
      setDenied(false)
      return
    }
    const ok = budget.acquire(id, intent)
    setDenied(!ok)
    if (!ok) return
    // 情報の立体に枠を譲らされたら、静止画・平面に戻る
    const unsubscribe = budget.subscribe(() => {
      if (!budget.has(id)) setDenied(true)
    })
    return () => {
      unsubscribe()
      budget.release(id)
    }
  }, [budget, id, intent, want])

  if (!want) return 'idle'
  if (denied) return 'denied'
  return has ? 'granted' : 'idle'
}
