/**
 * 意匠（decor）の立体 — three を import しない
 *
 * - DepthStack: CSS 3D の層の絵（404・空の状態・カードの添え絵・帯）
 * - DecorStage: WebGL の意匠の器（LP のヒーローだけ）。条件がそろったときだけ
 *   three の WindScene を lazy で読み、それ以外は DepthStack の静止画
 * - DepthCard: 浅く浮く・傾くカードの包み（CVA: flat / lift / tilt）
 *
 * どれも情報を持たない（aria-hidden か、中身の意味を変えない包み）。
 */

export { DepthStack, depthStackIntroMs } from './DepthStack'
export type { DepthStackProps } from './DepthStack'
export { DecorStage } from './DecorStage'
export type { DecorStageProps } from './DecorStage'
export { DepthCard, depthCardVariants } from './DepthCard'
export type { DepthCardProps, DepthCardVariant } from './DepthCard'
export {
  DECOR_SCENES,
  DECOR_SCENE_IDS,
  DECOR_SIZES,
  DECOR_VIEWBOX,
  DECOR_WIND_MAX_OPACITY,
  DECOR_COLOR_ROLES,
  resolveDecorPalette,
  paperColorAt,
  decorPaletteColors,
  maxDepthOf,
} from './decorScenes'
export type {
  DecorScene,
  DecorSceneId,
  DecorSize,
  DecorSizeSpec,
  DecorLayer,
  DecorPalette,
  DecorPaletteInput,
  DecorColorRole,
  DecorSolidShape,
} from './decorScenes'
