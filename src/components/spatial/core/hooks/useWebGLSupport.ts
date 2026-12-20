import { useState } from 'react'

import type { WebGLSupport } from '@/types/spatial'

import { detectWebGLSupport, type WebGLSupportOptions } from '../support'

/**
 * WebGL2 が使えるか。判定は最初の描画で 1 回だけ（結果はモジュールで共有）。
 * jsdom では WebGL2 のコンストラクタが無いので getContext を呼ばずに off になる。
 */
export const useWebGLSupport = (
  options: WebGLSupportOptions = {}
): WebGLSupport => {
  const caveat = options.failIfMajorPerformanceCaveat ?? true
  const [support] = useState(() =>
    detectWebGLSupport({ failIfMajorPerformanceCaveat: caveat })
  )
  return support
}
