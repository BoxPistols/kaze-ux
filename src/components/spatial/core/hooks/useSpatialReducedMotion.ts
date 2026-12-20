import { useReducedMotion } from '@/hooks/useReducedMotion'

import { useSpatialSettings } from '../spatialSettings'

/**
 * 空間表示で動きを減らすか。OS の設定・Provider の設定・
 * Provider が無いときの既定 store の設定のいずれかが「減らす」なら true。
 */
export const useSpatialReducedMotion = (): boolean => {
  const fromHook = useReducedMotion()
  const { motionReduced } = useSpatialSettings()
  return fromHook || motionReduced
}
