import { useEffect, useState } from 'react'

/** requestIdleCallback が無いときに待つ時間（ms） */
export const IDLE_FALLBACK_MS = 1500

/** 立体の読み込みを待たせる上限（ms）。idle が来なくてもこれで始める */
const IDLE_TIMEOUT_MS = 4000

type IdleWindow = Window & {
  requestIdleCallback?: (
    cb: () => void,
    options?: { timeout: number }
  ) => number
  cancelIdleCallback?: (id: number) => void
}

/**
 * ブラウザの手が空いたら true になる。重い読み込み（three）を
 * 最初の描画と操作の邪魔をしない時点まで遅らせるために使う。
 * requestIdleCallback が無ければ 1500ms 後に true。
 */
export const useIdleReady = (enabled = true): boolean => {
  const [ready, setReady] = useState(false)

  useEffect(() => {
    if (!enabled || ready || typeof window === 'undefined') return
    const w = window as IdleWindow
    if (typeof w.requestIdleCallback === 'function') {
      const id = w.requestIdleCallback(() => setReady(true), {
        timeout: IDLE_TIMEOUT_MS,
      })
      return () => w.cancelIdleCallback?.(id)
    }
    const timer = window.setTimeout(() => setReady(true), IDLE_FALLBACK_MS)
    return () => window.clearTimeout(timer)
  }, [enabled, ready])

  return ready
}
