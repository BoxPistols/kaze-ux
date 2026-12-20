import { createContext, useContext, useSyncExternalStore } from 'react'

/** OS の「視差効果を減らす」設定を表すメディアクエリ */
export const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)'

/**
 * アプリ内で「動きを減らす」を選んだかどうか。
 *
 * SpatialSettingsProvider（motion: 'reduce'）がここへ値を流す。
 * hooks 層から部品層を import しないよう、Context はこちらに置く。
 * Provider が無いときは false（OS の設定だけで決まる）。
 */
export const ReducedMotionPreferenceContext = createContext<boolean>(false)

const getMediaQueryList = (): MediaQueryList | null => {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function')
    return null
  return window.matchMedia(REDUCED_MOTION_QUERY) ?? null
}

const subscribe = (onChange: () => void) => {
  const mql = getMediaQueryList()
  if (!mql) return () => {}
  // Safari 13 以前は addListener しか持たない
  if (typeof mql.addEventListener === 'function') {
    mql.addEventListener('change', onChange)
    return () => mql.removeEventListener('change', onChange)
  }
  if (typeof mql.addListener === 'function') {
    mql.addListener(onChange)
    return () => mql.removeListener(onChange)
  }
  return () => {}
}

const getSnapshot = () => getMediaQueryList()?.matches === true

// SSR では動きを減らさない側に倒す（hydration 後に実際の値へ合わせる）
const getServerSnapshot = () => false

/** OS の設定だけを読む（Provider を見ない）。hooks の外から使う */
export const prefersReducedMotion = (): boolean => getSnapshot()

/**
 * 動きを減らすべきか。OS の設定とアプリ内の設定（Provider）の OR。
 *
 * どちらか一方でも「減らす」なら true。アプリ内の設定で OS の
 * 「減らす」を打ち消すことはできない（前庭の不調は利用者が選んだ結果）。
 */
export const useReducedMotion = (): boolean => {
  const system = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)
  const preference = useContext(ReducedMotionPreferenceContext)
  return system || preference
}
