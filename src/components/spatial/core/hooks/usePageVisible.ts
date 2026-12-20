import { useSyncExternalStore } from 'react'

const subscribe = (onChange: () => void) => {
  if (typeof document === 'undefined') return () => {}
  document.addEventListener('visibilitychange', onChange)
  return () => document.removeEventListener('visibilitychange', onChange)
}

const getSnapshot = () =>
  typeof document === 'undefined' || document.visibilityState !== 'hidden'

/** タブが見えているか。隠れている間は描画を止める */
export const usePageVisible = (): boolean =>
  useSyncExternalStore(subscribe, getSnapshot, () => true)
