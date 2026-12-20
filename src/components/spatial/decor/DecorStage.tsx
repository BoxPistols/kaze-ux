import { Box, useTheme, type SxProps, type Theme } from '@mui/material'
import { lazy, useMemo } from 'react'

import {
  DECOR_SCENES,
  DECOR_SIZES,
  resolveDecorPalette,
  type DecorSceneId,
  type DecorSize,
} from './decorScenes'
import { DepthStack } from './DepthStack'
import { SceneFrame, type SceneRenderContext } from '../core/SceneFrame'

/** runtime（three）を読む。条件がそろったときだけ（殻からは lazy でだけ繋ぐ） */
const WindScene = /* @__PURE__ */ lazy(() =>
  import('../three/scenes/WindScene').then((m) => ({ default: m.WindScene }))
)

export interface DecorStageProps {
  /** 構図（DepthStack と同じ。LP のヒーローは 'kaze'） */
  scene: DecorSceneId
  /** 寸法の段。静止画（DepthStack）で寸法を予約する */
  size?: DecorSize
  /** 置き場所の調整だけ（色・中身は変えられない） */
  sx?: SxProps<Theme>
}

/**
 * DecorStage — WebGL の意匠（decor）の器。LP のヒーローのような
 * 「取り除いても情報が減らない指定の場所」に 1 画面 1 つだけ置く。
 *
 * - 色・イベント・children・ラベルの prop を持たない（意匠は情報を持たない）
 * - SceneFrame（decor）で包む。aria-hidden・role=presentation・pointer-events: none
 * - 静止画は DepthStack（CSS 3D）。寸法を予約し、WebGL を使えないときはこれだけを出す
 * - tier が medium 以上・画面内・idle・動きを減らさない（Save-Data と強制カラーは
 *   tier が low / off に落とす）ときだけ、three の WindScene を lazy で読む
 * - canvas の枠は canvasBudget で decor 1 つまで。data が来たら譲って静止画へ戻る
 */
export const DecorStage = ({ scene, size = 'hero', sx }: DecorStageProps) => {
  const theme = useTheme()
  const spec = DECOR_SIZES[size]
  const composition = DECOR_SCENES[scene]
  const palette = useMemo(
    () => resolveDecorPalette(theme.palette),
    [theme.palette]
  )
  const poster = <DepthStack scene={scene} size={size} />

  const renderSpatial = (ctx: SceneRenderContext) => (
    <Box sx={{ position: 'relative', width: '100%', height: '100%' }}>
      <WindScene
        canvasId={ctx.budgetId}
        tier={ctx.tier}
        active={ctx.active}
        reducedMotion={ctx.reducedMotion}
        sceneTheme={ctx.sceneTheme}
        scene={composition}
        palette={palette}
        onReady={ctx.onReady}
        onLost={ctx.onLost}
        onDeclined={ctx.onDeclined}
      />
    </Box>
  )

  return (
    <SceneFrame
      intent='decor'
      poster={poster}
      renderSpatial={renderSpatial}
      sx={[
        {
          width: spec.width,
          maxWidth: spec.maxWidth,
          '& [data-scene-intent="decor"]': { aspectRatio: spec.aspectRatio },
        },
        ...(Array.isArray(sx) ? sx : sx ? [sx] : []),
      ]}
    />
  )
}
