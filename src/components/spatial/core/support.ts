/**
 * WebGL が使えるかの判定（three を import しない）
 *
 * - WebGL2 のコンストラクタが無ければ getContext を呼ばずに「使えない」とする。
 *   jsdom・古いブラウザ・WebGL を切った環境がここに当たる（jsdom の getContext は
 *   「未実装」のエラーを出すので、呼ばないこと自体に意味がある）
 * - コンストラクタがあれば failIfMajorPerformanceCaveat を付けて 1 回だけ試す。
 *   作れた context はすぐに手放す（同時に生かせる context の数を食わない）
 *
 * three r163 以降は WebGL2 だけを描くので、WebGL1 は試さない。
 */

import { SOFTWARE_RENDERER_PATTERN } from '@/themes/spatialTokens'
import type { WebGLSupport } from '@/types/spatial'

export interface WebGLSupportOptions {
  /**
   * 性能に大きな注意がある環境（ソフトウェア描画など）では作らせない。
   * 既定は true。tier を上書きしているときだけ false で試す
   */
  failIfMajorPerformanceCaveat?: boolean
}

/** 判定に使う環境（テストで差し替える） */
export interface WebGLSupportEnv {
  /** WebGL2RenderingContext のコンストラクタの有無 */
  hasWebGL2: boolean
  /** canvas を作る。無ければ判定できない */
  createCanvas?: () => HTMLCanvasElement
}

const defaultEnv = (): WebGLSupportEnv => {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return { hasWebGL2: false }
  }
  return {
    hasWebGL2: typeof window.WebGL2RenderingContext === 'function',
    createCanvas: () => document.createElement('canvas'),
  }
}

const cache = new Map<boolean, WebGLSupport>()

/** 判定の結果を忘れる（テスト・設定の切り替え用） */
export const resetWebGLSupportCache = () => cache.clear()

/**
 * WebGL2 が使えるかを調べる。結果は caveat の有無ごとに 1 回だけ取る
 * （判定のたびに context を作ると、それだけで GPU の資源を食う）。
 */
export const detectWebGLSupport = (
  options: WebGLSupportOptions = {},
  env: WebGLSupportEnv = defaultEnv()
): WebGLSupport => {
  const caveat = options.failIfMajorPerformanceCaveat ?? true
  const cached = cache.get(caveat)
  if (cached) return cached

  const result = probe(caveat, env)
  cache.set(caveat, result)
  return result
}

const probe = (caveat: boolean, env: WebGLSupportEnv): WebGLSupport => {
  if (!env.hasWebGL2 || !env.createCanvas) {
    return { available: false, reason: 'no-api' }
  }
  let gl: WebGL2RenderingContext | null = null
  try {
    const canvas = env.createCanvas()
    gl = canvas.getContext('webgl2', {
      failIfMajorPerformanceCaveat: caveat,
      // 判定用なので最小の設定で作る
      antialias: false,
      depth: false,
      stencil: false,
      preserveDrawingBuffer: false,
    }) as WebGL2RenderingContext | null
  } catch {
    gl = null
  }
  if (!gl) return { available: false, reason: 'blocked' }

  let renderer: string | null = null
  try {
    const info = gl.getExtension('WEBGL_debug_renderer_info')
    if (info) {
      const value = gl.getParameter(info.UNMASKED_RENDERER_WEBGL)
      renderer = typeof value === 'string' ? value : null
    }
  } catch {
    renderer = null
  }
  // 判定用の context はすぐ手放す（ブラウザの同時 context 上限を食わない）
  try {
    gl.getExtension('WEBGL_lose_context')?.loseContext()
  } catch {
    // 手放せなくても判定には影響しない
  }
  return {
    available: true,
    webgl2: true,
    renderer,
    software: renderer !== null && SOFTWARE_RENDERER_PATTERN.test(renderer),
  }
}
