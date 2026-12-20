import { describe, expect, it } from 'vitest'

import {
  COLOR_SCHEMES,
  createDarkThemeColors,
  createLightThemeColors,
} from '@/themes/colorToken'
import { contrastRatio } from '@/themes/contrast'
import { mapGroundOf } from '@/themes/mapTokens'
import { spatialShade } from '@/themes/spatialTokens'

import {
  createSceneTheme,
  mixColor,
  rampColor,
  sceneSurfaceContrast,
  shadeColor,
  SCENE_RAMP_STEPS,
} from '../sceneTheme'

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

describe('createSceneTheme', () => {
  it('6 テーマを作る', () => {
    expect(THEMES).toHaveLength(6)
  })

  it.each(THEMES)(
    '$name: 量の段階は地に対して 3:1 以上で、palette と地図の地から作る',
    ({ palette }) => {
      const theme = createSceneTheme(palette)
      expect(theme.data.ramp).toHaveLength(SCENE_RAMP_STEPS)
      expect(sceneSurfaceContrast(theme)).toBeGreaterThanOrEqual(3)
      expect(
        contrastRatio(theme.data.outline, theme.ground)
      ).toBeGreaterThanOrEqual(3)
      expect(theme.ground).toBe(mapGroundOf(palette.mode).ground)
      expect(theme.background).toBe(palette.background.default)
      expect(theme.data.status.error).toBe(palette.error.main)
      expect(theme.data.shade).toBe(spatialShade)
      expect(theme.decor.lighting.rim.color).toBe(palette.primary.light)
    }
  )

  it('段階は少 → 多で地から離れていく', () => {
    for (const { palette } of THEMES) {
      const theme = createSceneTheme(palette)
      const ratios = theme.data.ramp.map((c) => contrastRatio(c, theme.ground))
      expect(ratios[ratios.length - 1]).toBeGreaterThan(ratios[0])
    }
  })
})

describe('色の補助', () => {
  it('混ぜる・面係数・段階の選択', () => {
    expect(mixColor('#000000', '#ffffff', 0.5)).toBe('#808080')
    expect(shadeColor('#ffffff', 0.5)).toBe('#808080')
    const ramp = ['#111111', '#222222', '#333333']
    expect(rampColor(ramp, 0)).toBe('#111111')
    expect(rampColor(ramp, 1)).toBe('#333333')
    expect(rampColor(ramp, Number.NaN)).toBe('#111111')
  })
})
