/**
 * 意匠（decor）の構図データ — three を import しない
 *
 * CSS 3D の DepthStack と WebGL の WindScene が、同じ構図を描く。
 * どちらも「和紙の層・浅葱の風・製品の基本立体・墨の稜線」の 4 つの素材だけで組む。
 *
 * - 座標は viewBox（400 × 300）。x は右、y は下
 * - depth は層の奥行き。0 が手前（Z=0。文字と同じ面）で、数が大きいほど奥。
 *   DepthStack は translateZ を 0 以下にだけ使う（層は奥へ退くだけで、
 *   文字より手前には出ない）。WindScene は depth を高さに読み替える
 *   （真上に近い hero の視点では、高いほど手前）
 * - 色は役割（paper / wind / solid / ridge）で持ち、palette とトークンから解決する。
 *   状態色と紅（spatialDecor.forbiddenColors）は使わない
 * - 風は spatialDecor.behindTextMaxOpacity（0.24）以下の不透明度で敷く
 *   （浅葱の風の上限 0.3 より厳しい方に揃える）
 */

import { kazeTokens } from '@/themes/kazeTokens'
import {
  spatialDecor,
  spatialDepth,
  spatialShade,
  spatialWorld,
} from '@/themes/spatialTokens'
import type { DecorSceneId } from '@/types/spatial'

import { mixColor, opaqueOn, shadeColor } from '../core/sceneTheme'

/** 構図の座標系 */
export const DECOR_VIEWBOX = { width: 400, height: 300 } as const

/** 風の不透明度の上限（浅葱の風）。文字の背後に来うるので 0.24 に揃える */
export const DECOR_WIND_MAX_OPACITY = Math.min(
  0.3,
  spatialDecor.behindTextMaxOpacity
)

/** 製品の基本立体（spatialWorld の値） */
export type DecorSolidShape = (typeof spatialWorld)[keyof typeof spatialWorld]

/** 構図の名前。単一ソースは src/types/spatial.ts（ルートの入口と同じ型） */
export type { DecorSceneId }

/** 寸法の段 */
export type DecorSize = 'hero' | 'band' | 'page' | 'card'

/** 色の役割。状態色・紅に当たる役割は持たない */
export type DecorColorRole = 'paper' | 'wind' | 'solid' | 'ridge'

export const DECOR_COLOR_ROLES: readonly DecorColorRole[] = [
  'paper',
  'wind',
  'solid',
  'ridge',
]

/** 和紙の層（角の丸い紙） */
export interface DecorPaperLayer {
  kind: 'paper'
  depth: number
  x: number
  y: number
  width: number
  height: number
  radius: number
  /** 紙の置きの傾き（度）。画面の中での回転で、奥行きの傾きではない */
  rotate: number
}

/** 浅葱の風（なめらかな帯） */
export interface DecorWindLayer {
  kind: 'wind'
  depth: number
  /** 帯の芯の点。なめらかな曲線でつなぐ */
  points: readonly (readonly [number, number])[]
  /** 帯の太さ（viewBox 単位） */
  width: number
  opacity: number
}

/** 製品の基本立体 */
export interface DecorSolidLayer {
  kind: 'solid'
  depth: number
  shape: DecorSolidShape
  /** 接地点の中心 */
  x: number
  y: number
  /** 外接の大きさ（viewBox 単位） */
  size: number
  /** 傾き（度）。404 では倒れかけた立体にする */
  tilt: number
}

/** 墨の稜線（細い線） */
export interface DecorRidgeLayer {
  kind: 'ridge'
  depth: number
  /** 線の点。途切れさせたいときは複数の線に分ける */
  lines: readonly (readonly (readonly [number, number])[])[]
  dashed: boolean
}

export type DecorLayer =
  DecorPaperLayer | DecorWindLayer | DecorSolidLayer | DecorRidgeLayer

export interface DecorScene {
  id: DecorSceneId
  /** 主役の基本立体（無い構図は null） */
  solid: DecorSolidShape | null
  /** 奥から手前の順 */
  layers: readonly DecorLayer[]
}

/** 製品の世界観の構図（紙 3 枚・稜線・風 2 本・基本立体） */
const landscape = (id: DecorSceneId, shape: DecorSolidShape): DecorScene => ({
  id,
  solid: shape,
  layers: [
    {
      kind: 'paper',
      depth: 4,
      x: 36,
      y: 34,
      width: 328,
      height: 228,
      radius: 18,
      rotate: -3,
    },
    {
      kind: 'paper',
      depth: 3,
      x: 64,
      y: 58,
      width: 276,
      height: 192,
      radius: 14,
      rotate: 2,
    },
    {
      kind: 'ridge',
      depth: 3,
      lines: [
        [
          [84, 206],
          [138, 156],
          [176, 180],
          [236, 122],
          [318, 196],
        ],
      ],
      dashed: false,
    },
    {
      kind: 'wind',
      depth: 2,
      points: [
        [24, 112],
        [118, 88],
        [220, 122],
        [376, 92],
      ],
      width: 12,
      opacity: 0.22,
    },
    {
      kind: 'paper',
      depth: 1,
      x: 150,
      y: 148,
      width: 160,
      height: 104,
      radius: 10,
      rotate: -1,
    },
    {
      kind: 'solid',
      depth: 0,
      shape,
      x: 230,
      y: 196,
      size: 66,
      tilt: 0,
    },
    {
      kind: 'wind',
      depth: 0,
      points: [
        [52, 244],
        [150, 226],
        [262, 250],
        [384, 222],
      ],
      width: 7,
      opacity: 0.16,
    },
  ],
})

/** 404: 紙が散り、稜線は途切れ、立体は紙の外で倒れかけている */
const lostScene: DecorScene = {
  id: 'lost',
  solid: spatialWorld.kaze,
  layers: [
    {
      kind: 'paper',
      depth: 4,
      x: 40,
      y: 40,
      width: 300,
      height: 210,
      radius: 18,
      rotate: -8,
    },
    {
      kind: 'paper',
      depth: 3,
      x: 96,
      y: 70,
      width: 230,
      height: 170,
      radius: 14,
      rotate: 7,
    },
    {
      kind: 'ridge',
      depth: 3,
      lines: [
        [
          [70, 210],
          [124, 168],
          [168, 186],
        ],
        [
          [214, 150],
          [262, 124],
          [300, 160],
        ],
      ],
      dashed: true,
    },
    {
      kind: 'wind',
      depth: 2,
      points: [
        [18, 96],
        [120, 120],
        [210, 84],
        [300, 132],
      ],
      width: 10,
      opacity: 0.2,
    },
    {
      kind: 'solid',
      depth: 0,
      shape: spatialWorld.kaze,
      x: 318,
      y: 230,
      size: 50,
      tilt: 18,
    },
    {
      kind: 'wind',
      depth: 0,
      points: [
        [40, 262],
        [140, 236],
        [232, 262],
        [300, 246],
      ],
      width: 6,
      opacity: 0.14,
    },
  ],
}

/** 空の状態: 紙の盆と、まだ何も置かれていない枠 */
const emptyScene: DecorScene = {
  id: 'empty',
  solid: null,
  layers: [
    {
      kind: 'paper',
      depth: 3,
      x: 60,
      y: 44,
      width: 280,
      height: 212,
      radius: 18,
      rotate: -2,
    },
    {
      kind: 'wind',
      depth: 2,
      points: [
        [28, 120],
        [130, 100],
        [236, 132],
        [372, 104],
      ],
      width: 10,
      opacity: 0.18,
    },
    {
      kind: 'paper',
      depth: 1,
      x: 120,
      y: 96,
      width: 160,
      height: 116,
      radius: 12,
      rotate: 1,
    },
    {
      kind: 'ridge',
      depth: 0,
      lines: [
        [
          [156, 128],
          [244, 128],
          [244, 184],
          [156, 184],
          [156, 128],
        ],
      ],
      dashed: true,
    },
  ],
}

export const DECOR_SCENES: Record<DecorSceneId, DecorScene> = {
  kaze: landscape('kaze', spatialWorld.kaze),
  eats: landscape('eats', spatialWorld.eats),
  logistics: landscape('logistics', spatialWorld.logistics),
  neutral: landscape('neutral', spatialWorld.neutral),
  lost: lostScene,
  empty: emptyScene,
}

export const DECOR_SCENE_IDS = Object.keys(DECOR_SCENES) as DecorSceneId[]

/** 構図の最も奥の層 */
export const maxDepthOf = (scene: DecorScene): number =>
  scene.layers.reduce((max, layer) => Math.max(max, layer.depth), 0)

/** 寸法の段ごとの外形。aspectRatio で寸法を予約し、レイアウトを揺らさない */
export interface DecorSizeSpec {
  width: number | string
  maxWidth: number | string
  aspectRatio: string
  /** 層の間隔（--kaze-3d-layer-gap）に掛ける比。小さな絵では奥行きを浅くする */
  depthScale: number
  /** viewBox の収め方。構図（4:3）を切らずに収める */
  fit: 'meet' | 'slice'
}

export const DECOR_SIZES: Record<DecorSize, DecorSizeSpec> = {
  hero: {
    width: '100%',
    maxWidth: 560,
    aspectRatio: '4 / 3',
    depthScale: 1,
    fit: 'meet',
  },
  band: {
    width: '100%',
    maxWidth: '100%',
    aspectRatio: '16 / 5',
    depthScale: 0.6,
    // 構図は 4:3 で作ってある。slice で横長に切ると基本立体が画面いっぱいに
    // 拡大されて下が切れる（実機で確認）ので、帯の高さに丸ごと収めて中央に置く
    fit: 'meet',
  },
  page: {
    width: 240,
    maxWidth: '100%',
    aspectRatio: '4 / 3',
    depthScale: 0.5,
    fit: 'meet',
  },
  card: {
    width: 96,
    maxWidth: '100%',
    aspectRatio: '4 / 3',
    depthScale: 0.25,
    fit: 'meet',
  },
}

// ---------------------------------------------------------------------------
// 色
// ---------------------------------------------------------------------------

/** 色の解決に使う palette の最小限（MUI の palette と ThemeColors の両方が満たす） */
export interface DecorPaletteInput {
  mode: 'light' | 'dark'
  primary: { main: string }
  background: { default: string; paper: string }
  divider: string
}

/** 解決した意匠の色。すべて不透明の #rrggbb */
export interface DecorPalette {
  /** 背景（霧が溶けていく先） */
  background: string
  /** 和紙の層（手前） */
  paper: string
  /** 浅葱の風（不透明度は層ごとに DECOR_WIND_MAX_OPACITY 以下で掛ける） */
  wind: string
  /** 基本立体の上面・光の側・影の側（spatialShade の面係数） */
  solid: { top: string; lit: string; shade: string }
  /** 墨の稜線 */
  ridge: string
}

/**
 * palette とトークンから意匠の色を作る。
 * - 和紙: ライトは washi、ダークは紙面に washi をわずかに混ぜる（暗い面で浮かない程度）
 * - 風: asagi（kazeTokens の浅葱）
 * - 基本立体: ブランド色に面係数を掛ける（data と同じ 1 つの物理の陰影）
 * - 稜線: ライトは ink.hair、ダークは divider（墨の 12% は暗い面で見えない）
 */
export const resolveDecorPalette = (input: DecorPaletteInput): DecorPalette => {
  const background = opaqueOn(input.background.default, input.background.paper)
  const paper =
    input.mode === 'light'
      ? opaqueOn(kazeTokens.color.washi, background)
      : mixColor(
          opaqueOn(input.background.paper, background),
          kazeTokens.color.washi,
          0.06
        )
  const solid = opaqueOn(input.primary.main, paper)
  const ridge =
    input.mode === 'light'
      ? opaqueOn(kazeTokens.ink.hair, paper)
      : opaqueOn(input.divider, paper)
  return {
    background,
    paper,
    wind: opaqueOn(kazeTokens.color.asagi, paper),
    solid: {
      top: shadeColor(solid, spatialShade.top),
      lit: shadeColor(solid, spatialShade.sideLit),
      shade: shadeColor(solid, spatialShade.sideShade),
    },
    ridge,
  }
}

/**
 * 奥の紙ほど背景へ溶かす（大気遠近。decor だけが霧を持つ）。
 * 最奥でも spatialDepth.fog.maxOpacity（0.4）までしか溶かさない。
 */
export const paperColorAt = (
  palette: DecorPalette,
  depth: number,
  maxDepth: number
): string => {
  const t =
    maxDepth > 0
      ? (Math.max(0, depth) / maxDepth) * spatialDepth.fog.maxOpacity
      : 0
  return mixColor(palette.paper, palette.background, t)
}

/** 意匠の色をすべて並べる（禁止色の検査用） */
export const decorPaletteColors = (palette: DecorPalette): string[] => [
  palette.background,
  palette.paper,
  palette.wind,
  palette.solid.top,
  palette.solid.lit,
  palette.solid.shade,
  palette.ridge,
]

// ---------------------------------------------------------------------------
// 線
// ---------------------------------------------------------------------------

const fmt = (n: number) => Number(n.toFixed(2))

/** 点の列を Catmull-Rom のなめらかな曲線（SVG の path）にする */
export const smoothPath = (
  points: readonly (readonly [number, number])[]
): string => {
  if (points.length === 0) return ''
  const [first, ...rest] = points
  if (rest.length === 0) return `M${fmt(first[0])} ${fmt(first[1])}`
  let d = `M${fmt(first[0])} ${fmt(first[1])}`
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[Math.max(0, i - 1)]
    const p1 = points[i]
    const p2 = points[i + 1]
    const p3 = points[Math.min(points.length - 1, i + 2)]
    const c1x = p1[0] + (p2[0] - p0[0]) / 6
    const c1y = p1[1] + (p2[1] - p0[1]) / 6
    const c2x = p2[0] - (p3[0] - p1[0]) / 6
    const c2y = p2[1] - (p3[1] - p1[1]) / 6
    d += ` C${fmt(c1x)} ${fmt(c1y)} ${fmt(c2x)} ${fmt(c2y)} ${fmt(p2[0])} ${fmt(p2[1])}`
  }
  return d
}

/**
 * smoothPath と同じ曲線を、区間ごとに perSpan 個の点で標本にする
 * （WebGL の風の帯を、SVG と同じ形の短い区間に分けるため）
 */
export const sampleSmooth = (
  points: readonly (readonly [number, number])[],
  perSpan = 6
): [number, number][] => {
  if (points.length < 2) return points.map(([x, y]) => [x, y])
  const out: [number, number][] = [[points[0][0], points[0][1]]]
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[Math.max(0, i - 1)]
    const p1 = points[i]
    const p2 = points[i + 1]
    const p3 = points[Math.min(points.length - 1, i + 2)]
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6]
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6]
    for (let k = 1; k <= perSpan; k++) {
      const t = k / perSpan
      const u = 1 - t
      const a = u * u * u
      const b = 3 * u * u * t
      const c = 3 * u * t * t
      const d = t * t * t
      out.push([
        a * p1[0] + b * c1[0] + c * c2[0] + d * p2[0],
        a * p1[1] + b * c1[1] + c * c2[1] + d * p2[1],
      ])
    }
  }
  return out
}

/** 折れ線（稜線）を SVG の path にする */
export const polylinePath = (
  points: readonly (readonly [number, number])[]
): string =>
  points
    .map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${fmt(x)} ${fmt(y)}`)
    .join(' ')
