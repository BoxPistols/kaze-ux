import { describe, expect, it } from 'vitest'

import {
  COLOR_SCHEMES,
  createDarkThemeColors,
  createLightThemeColors,
} from '@/themes/colorToken'
import { kazeTokens } from '@/themes/kazeTokens'
import { spatialDecor, spatialDepth } from '@/themes/spatialTokens'

import {
  DECOR_COLOR_ROLES,
  DECOR_SCENE_IDS,
  DECOR_SCENES,
  DECOR_WIND_MAX_OPACITY,
  decorPaletteColors,
  maxDepthOf,
  paperColorAt,
  polylinePath,
  resolveDecorPalette,
  smoothPath,
} from '../decorScenes'

const THEMES = COLOR_SCHEMES.flatMap((scheme) => [
  {
    name: `${scheme}-light`,
    palette: { ...createLightThemeColors(scheme), mode: 'light' as const },
  },
  {
    name: `${scheme}-dark`,
    palette: { ...createDarkThemeColors(scheme), mode: 'dark' as const },
  },
])

const hex = (c: string) => c.trim().toLowerCase()

describe('decorScenes', () => {
  it('製品の世界観 4 つと 404・空の状態の構図を持つ', () => {
    expect(DECOR_SCENE_IDS.sort()).toEqual(
      ['empty', 'eats', 'kaze', 'logistics', 'lost', 'neutral'].sort()
    )
    expect(DECOR_SCENES.kaze.solid).toBe('sphere')
    expect(DECOR_SCENES.eats.solid).toBe('cube')
    expect(DECOR_SCENES.logistics.solid).toBe('tetrahedron')
    expect(DECOR_SCENES.neutral.solid).toBe('cylinder')
  })

  it.each(DECOR_SCENE_IDS)(
    '%s: 風は 0.3 以下（文字の背後の上限 0.24 以下）で、手前の層は Z=0',
    (id) => {
      const scene = DECOR_SCENES[id]
      const depths = scene.layers.map((l) => l.depth)
      expect(Math.min(...depths)).toBe(0)
      expect(depths.every((d) => d >= 0)).toBe(true)
      for (const layer of scene.layers) {
        if (layer.kind !== 'wind') continue
        expect(layer.opacity).toBeLessThanOrEqual(0.3)
        expect(layer.opacity).toBeLessThanOrEqual(
          spatialDecor.behindTextMaxOpacity
        )
        expect(layer.opacity).toBeLessThanOrEqual(DECOR_WIND_MAX_OPACITY)
      }
      // 4 つの素材だけで組む
      expect(new Set(scene.layers.map((l) => l.kind)).size).toBeLessThanOrEqual(
        4
      )
    }
  )

  it('色の役割に状態色・紅は無い', () => {
    for (const forbidden of spatialDecor.forbiddenColors) {
      expect(DECOR_COLOR_ROLES as readonly string[]).not.toContain(forbidden)
    }
  })

  it.each(THEMES)(
    '$name: 解決した色に禁止色（状態色・紅）が無い',
    ({ palette }) => {
      const resolved = resolveDecorPalette(palette)
      const forbidden = [
        kazeTokens.color.beni,
        palette.error.main,
        palette.warning.main,
        palette.success.main,
        palette.info.main,
      ].map(hex)
      for (const color of decorPaletteColors(resolved)) {
        expect(color).toMatch(/^#[0-9a-f]{6}$/i)
        expect(forbidden).not.toContain(hex(color))
      }
      // 風は浅葱、ライトの紙は和紙
      expect(hex(resolved.wind)).toBe(hex(kazeTokens.color.asagi))
      if (palette.mode === 'light')
        expect(hex(resolved.paper)).toBe(hex(kazeTokens.color.washi))
    }
  )

  it('奥の紙ほど背景へ溶けるが、霧の上限（0.4）を超えない', () => {
    const resolved = resolveDecorPalette({
      ...createLightThemeColors('kaze'),
      mode: 'light',
    })
    const max = maxDepthOf(DECOR_SCENES.kaze)
    expect(paperColorAt(resolved, 0, max)).toBe(resolved.paper)
    expect(paperColorAt(resolved, max, max)).not.toBe(resolved.paper)
    expect(spatialDepth.fog.maxOpacity).toBeLessThanOrEqual(0.4)
  })

  it('線の path を作る', () => {
    expect(
      polylinePath([
        [0, 0],
        [10, 5],
      ])
    ).toBe('M0 0 L10 5')
    expect(
      smoothPath([
        [0, 0],
        [10, 0],
        [20, 0],
      ])
    ).toMatch(/^M0 0 C/)
    expect(smoothPath([])).toBe('')
  })
})
