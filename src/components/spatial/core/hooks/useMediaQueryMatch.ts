import { useCallback, useSyncExternalStore } from 'react'

const mediaQueryList = (query: string): MediaQueryList | null => {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function')
    return null
  return window.matchMedia(query) ?? null
}

/** メディアクエリが当たっているかを一度だけ読む（hooks の外用） */
export const matchesMedia = (query: string): boolean =>
  mediaQueryList(query)?.matches === true

/**
 * メディアクエリの一致を購読する。matchMedia が無い環境（jsdom など）では
 * serverDefault を返す。
 */
export const useMediaQueryMatch = (
  query: string,
  serverDefault = false
): boolean => {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const mql = mediaQueryList(query)
      if (!mql) return () => {}
      if (typeof mql.addEventListener === 'function') {
        mql.addEventListener('change', onChange)
        return () => mql.removeEventListener('change', onChange)
      }
      if (typeof mql.addListener === 'function') {
        mql.addListener(onChange)
        return () => mql.removeListener(onChange)
      }
      return () => {}
    },
    [query]
  )
  const getSnapshot = useCallback(() => {
    const mql = mediaQueryList(query)
    return mql ? mql.matches === true : serverDefault
  }, [query, serverDefault])
  return useSyncExternalStore(subscribe, getSnapshot, () => serverDefault)
}

/** 細かく狙える入力（マウス・ペン）か */
export const FINE_POINTER_QUERY = '(pointer: fine)'
/** 指で操作する入力か */
export const COARSE_POINTER_MEDIA = '(pointer: coarse)'
/** 強制カラー（Windows のハイコントラストなど） */
export const FORCED_COLORS_QUERY = '(forced-colors: active)'
