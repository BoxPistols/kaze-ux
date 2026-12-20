import { vi } from 'vitest'

import { resetWebGLSupportCache } from '../support'

/** WebGL2 が使える環境に見せかける（jsdom には無い） */
export const stubWebGL = () => {
  vi.stubGlobal('WebGL2RenderingContext', function WebGL2RenderingContext() {})
  const gl = {
    getExtension: (name: string) =>
      name === 'WEBGL_debug_renderer_info'
        ? { UNMASKED_RENDERER_WEBGL: 1 }
        : { loseContext: () => {} },
    getParameter: () => 'ANGLE (Test GPU)',
  }
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
    (() => gl) as unknown as HTMLCanvasElement['getContext']
  )
  resetWebGLSupportCache()
}

export const unstubWebGL = () => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  resetWebGLSupportCache()
}
