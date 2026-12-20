/**
 * 立体の色を palette から作る（three を import しない）
 *
 * 立体の中で色を直書きすると、6 テーマ（kaze / dracula / monotone × light / dark）
 * の切り替えに追従しない。ここでテーマの palette から一度だけ組み立て、
 * runtime（three）と平面表示（FlatColumns など）の両方に同じ値を渡す。
 *
 * - data: 無照明。base 色に spatialShade の面係数を掛けて面を描き分ける
 * - decor: 光を持つ。resolveSpatialLighting に palette の色を渡して組み立てる
 */

import {
  CONTRAST_THRESHOLD,
  composite,
  contrastRatio,
  ensureContrast,
  parseColor,
} from '@/themes/contrast'
import { focusRingColor } from '@/themes/focus'
import { mapGroundOf } from '@/themes/mapTokens'
import {
  resolveSpatialLighting,
  type SpatialLighting,
} from '@/themes/spatialMath'
import {
  spatialDepth,
  spatialEmphasis,
  spatialLabel,
  spatialShade,
} from '@/themes/spatialTokens'

/** sceneTheme が読む palette の最小限（MUI の palette と ThemeColors の両方が満たす） */
export interface SceneThemePalette {
  mode: 'light' | 'dark'
  primary: { main: string; light: string; dark: string }
  background: { default: string; paper: string }
  text: { primary: string; secondary: string }
  divider: string
  error: { main: string }
  warning: { main: string }
  success: { main: string }
  info: { main: string }
}

export interface SceneTheme {
  mode: 'light' | 'dark'
  /** 立体の背景（空） */
  background: string
  /** 地面。地図の地と同じ色 */
  ground: string
  /** 地面の格子・基準線 */
  grid: string
  /** フォーカスリング（DOM の殻と同じ色） */
  focus: string
  label: {
    color: string
    muted: string
    /** 縁取り（背景の上でも読めるように） */
    halo: string
    minFontPx: number
    numberFontPx: number
    haloPx: number
  }
  data: {
    /** 量の色（単系列） */
    base: string
    /** 量の段階（少 → 多）。地に対して 3:1 以上 */
    ramp: readonly string[]
    /** ホバー・選択の輪郭 */
    outline: string
    outlineWidth: { hover: number; selected: number }
    /** 値が無い（null）セルの破線の枠 */
    missing: string
    /** 隠れた部分の輪郭の濃さ */
    occludedOpacity: number
    /** 状態色（異常など）。量の色と混ぜない */
    status: { error: string; warning: string; success: string; info: string }
    /** 面係数（上面・光の側・影の側） */
    shade: typeof spatialShade
  }
  decor: {
    lighting: SpatialLighting
    /** 霧の色（背景と同じ。奥ほど背景へ溶ける） */
    fog: string
    fogMaxOpacity: number
  }
}

const toHex = (n: number) =>
  Math.round(Math.min(255, Math.max(0, n)))
    .toString(16)
    .padStart(2, '0')

/** 半透明の色を下地に合成して不透明の #rrggbb にする */
export const opaqueOn = (color: string, under: string): string => {
  const fg = parseColor(color)
  const c = fg.a < 1 ? composite(fg, parseColor(under)) : fg
  return `#${toHex(c.r)}${toHex(c.g)}${toHex(c.b)}`
}

/** 2 色を t（0〜1）で混ぜる */
export const mixColor = (a: string, b: string, t: number): string => {
  const ca = parseColor(a)
  const cb = parseColor(b)
  const k = Math.min(1, Math.max(0, t))
  return `#${toHex(ca.r + (cb.r - ca.r) * k)}${toHex(ca.g + (cb.g - ca.g) * k)}${toHex(ca.b + (cb.b - ca.b) * k)}`
}

/** 面係数を掛ける（無照明の面の描き分け） */
export const shadeColor = (color: string, factor: number): string => {
  const c = parseColor(color)
  return `#${toHex(c.r * factor)}${toHex(c.g * factor)}${toHex(c.b * factor)}`
}

/** 段階の数。人が見分けられる明度の段は 5〜7 */
export const SCENE_RAMP_STEPS = 5

/**
 * 量の段階（少 → 多）。ブランド色から文字色（墨 / 明）へ寄せる。
 * ライトでは多いほど濃く、ダークでは多いほど明るくなる（どちらも地から離れる）。
 */
const createRamp = (base: string, ink: string, ground: string) => {
  const span = 0.75
  return Array.from({ length: SCENE_RAMP_STEPS }, (_, i) => {
    const t = (i / (SCENE_RAMP_STEPS - 1)) * span
    return ensureContrast(mixColor(base, ink, t), ground, CONTRAST_THRESHOLD.ui)
  })
}

/** 0〜1 の量を段階の色へ */
export const rampColor = (ramp: readonly string[], t: number): string => {
  if (ramp.length === 0) throw new Error('ramp が空です')
  const k = Math.min(1, Math.max(0, Number.isFinite(t) ? t : 0))
  return ramp[Math.min(ramp.length - 1, Math.floor(k * ramp.length))]
}

export const createSceneTheme = (palette: SceneThemePalette): SceneTheme => {
  const { mode } = palette
  const { ground } = mapGroundOf(mode)
  const ink = opaqueOn(palette.text.primary, palette.background.default)
  const muted = opaqueOn(palette.text.secondary, palette.background.default)
  const base = ensureContrast(
    palette.primary.main,
    ground,
    CONTRAST_THRESHOLD.ui
  )
  const outline = ensureContrast(ink, ground, CONTRAST_THRESHOLD.ui)
  return {
    mode,
    background: palette.background.default,
    ground,
    grid: opaqueOn(palette.divider, ground),
    focus: focusRingColor(palette.primary.main, palette.background),
    label: {
      color: ink,
      muted,
      halo: palette.background.paper,
      minFontPx: spatialLabel.minFontPx,
      numberFontPx: spatialLabel.numberFontPx,
      haloPx: spatialLabel.haloPx,
    },
    data: {
      base,
      ramp: createRamp(base, ink, ground),
      outline,
      outlineWidth: {
        hover: spatialEmphasis.hover.outline,
        selected: spatialEmphasis.selected.outline,
      },
      missing: muted,
      occludedOpacity: spatialEmphasis.occluded.opacity,
      status: {
        error: palette.error.main,
        warning: palette.warning.main,
        success: palette.success.main,
        info: palette.info.main,
      },
      shade: spatialShade,
    },
    decor: {
      lighting: resolveSpatialLighting({
        mode,
        rimColor: palette.primary.light,
        skyColor: palette.background.default,
        groundColor: ground,
      }),
      fog: palette.background.default,
      fogMaxOpacity: spatialDepth.fog.maxOpacity,
    },
  }
}

/** 面と地のコントラスト（検査用） */
export const sceneSurfaceContrast = (theme: SceneTheme): number =>
  Math.min(...theme.data.ramp.map((c) => contrastRatio(c, theme.ground)))
