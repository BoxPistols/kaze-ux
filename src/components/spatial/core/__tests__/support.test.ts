import { afterEach, describe, expect, it, vi } from 'vitest'

import { detectWebGLSupport, resetWebGLSupportCache } from '../support'

describe('detectWebGLSupport', () => {
  afterEach(() => {
    resetWebGLSupportCache()
    vi.restoreAllMocks()
  })

  it('jsdom（WebGL2 のコンストラクタが無い）では getContext を 1 回も呼ばずに使えないとする', () => {
    const spy = vi.spyOn(HTMLCanvasElement.prototype, 'getContext')
    expect(typeof window.WebGL2RenderingContext).not.toBe('function')
    expect(detectWebGLSupport()).toEqual({ available: false, reason: 'no-api' })
    expect(spy).toHaveBeenCalledTimes(0)
  })

  it('コンストラクタがあれば failIfMajorPerformanceCaveat を付けて 1 回だけ試す', () => {
    const getContext = vi.fn(() => null)
    const env = {
      hasWebGL2: true,
      createCanvas: () => ({ getContext }) as unknown as HTMLCanvasElement,
    }
    expect(detectWebGLSupport({}, env)).toEqual({
      available: false,
      reason: 'blocked',
    })
    // 結果は覚えておき、2 回目は試さない
    detectWebGLSupport({}, env)
    expect(getContext).toHaveBeenCalledTimes(1)
    expect(getContext).toHaveBeenCalledWith(
      'webgl2',
      expect.objectContaining({ failIfMajorPerformanceCaveat: true })
    )
  })

  it('ソフトウェア描画を見分け、判定用の context はすぐ手放す', () => {
    const loseContext = vi.fn()
    const gl = {
      getExtension: (name: string) =>
        name === 'WEBGL_debug_renderer_info'
          ? { UNMASKED_RENDERER_WEBGL: 1 }
          : { loseContext },
      getParameter: () => 'ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device))',
    }
    const env = {
      hasWebGL2: true,
      createCanvas: () =>
        ({ getContext: () => gl }) as unknown as HTMLCanvasElement,
    }
    const result = detectWebGLSupport({}, env)
    expect(result).toMatchObject({ available: true, software: true })
    expect(loseContext).toHaveBeenCalledTimes(1)
  })
})
