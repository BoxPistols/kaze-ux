import { Box, useTheme, type SxProps, type Theme } from '@mui/material'
import { lazy, useMemo, type ReactNode } from 'react'

import { elevation } from '@/themes/elevation'
import type { SpatialItem } from '@/types/spatial'

import { JourneyFigure } from './JourneyFigure'
import { journeyIcons } from './journeyIcons'
import { useJourneyMessages } from './journeyMessages'
import {
  isJourneyMuted,
  type JourneyCarrier,
  type JourneySize,
  type JourneyStage,
} from './journeyTypes'
import { useJourneyTravel } from './useJourneyTravel'
import { useSpatialReducedMotion } from '../core/hooks/useSpatialReducedMotion'
import { SceneFrame, type SceneRenderContext } from '../core/SceneFrame'
import { opaqueOn } from '../core/sceneTheme'

import type { JourneySceneColors } from '../three/scenes/JourneyScene3D'

/** runtime（three）を読む。allowWebGL があり、条件がそろったときだけ */
const loadJourneyScene3D = () => import('../three/scenes/JourneyScene3D')

const JourneyScene3D = /* @__PURE__ */ lazy(() =>
  loadJourneyScene3D().then((m) => ({ default: m.JourneyScene3D }))
)

export interface JourneySceneProps {
  /** 発地を 0、届け先を 1 とした位置 */
  progress: number
  stage: JourneyStage
  originLabel: string
  destinationLabel: string
  carrier: JourneyCarrier
  size?: JourneySize
  /** 最初に発地から今の位置まで走らせる。既定 true（動きを減らす設定では出さない） */
  intro?: boolean
  /** 位置の更新の間隔（ms）。この間を 400ms 以内の補間でつなぐ */
  stepMs?: number
  /**
   * 条件がそろえば WebGL で描く。既定 false（SVG と CSS の遠近だけ）。
   * true でも tier が medium 以上・画面内・idle のときだけ runtime を読む
   */
  allowWebGL?: boolean
  /** 図の読み上げ。「いまどこか」を 1 文で */
  ariaLabel: string
  /** 発地・届け先の見出し（既定は運ぶものごとの文言） */
  originCaption?: string
  destinationCaption?: string
  /** allowWebGL のときの見出し（既定は「道のり」） */
  title?: string
  /** allowWebGL のときの要約（既定は位置と段階から作る） */
  summary?: ReactNode
  titleComponent?: 'h2' | 'h3' | 'h4'
  /** SceneFrame の保存の id（auto なので表示の切り替えは保存しないが、一意にする） */
  viewId?: string
  sx?: SxProps<Theme>
}

/**
 * 配達の道のり（情報の立体 / progress）。
 *
 * 既定は SVG と CSS の遠近で描く平面の図（JourneyFigure）。allowWebGL のときだけ
 * SceneFrame（activation='auto'）で包み、tier が medium 以上・画面内・idle に
 * なったら three の runtime（JourneyScene3D）を遅延で読む。切り替えは出さず、
 * 視点は固定の斜めで操作を受けない。低性能端末・読み込み前・失敗時は平面のまま。
 * allowWebGL が false なら runtime を読む経路そのものを持たない。
 */
export const JourneyScene = ({
  progress,
  stage,
  originLabel,
  destinationLabel,
  carrier,
  size = 'hero',
  intro = true,
  stepMs,
  allowWebGL = false,
  ariaLabel,
  originCaption,
  destinationCaption,
  title,
  summary,
  titleComponent,
  viewId = 'journey',
  sx,
}: JourneySceneProps) => {
  const theme = useTheme()
  const t = useJourneyMessages()
  const reducedMotion = useSpatialReducedMotion()
  // 平面と立体で同じ位置を描くよう、補間は殻で 1 回だけ行う
  const shown = useJourneyTravel(progress, { intro, stepMs, reducedMotion })
  const muted = isJourneyMuted(stage)
  const percent = Math.round(Math.min(1, Math.max(0, progress)) * 100)
  const originName = originCaption ?? t.originCaption[carrier]
  const destinationName = destinationCaption ?? t.destinationCaption

  const figure = (
    <JourneyFigure
      progress={shown}
      animate={false}
      stage={stage}
      originLabel={originLabel}
      destinationLabel={destinationLabel}
      carrier={carrier}
      size={size}
      ariaLabel={ariaLabel}
      originCaption={originCaption}
      destinationCaption={destinationCaption}
      sx={allowWebGL ? undefined : sx}
    />
  )

  const items = useMemo<SpatialItem[]>(
    () => [
      { id: 'origin', label: originName, description: originLabel },
      {
        id: 'current',
        label: t.current,
        description: t.stage[stage],
        value: percent,
        unit: '%',
      },
      {
        id: 'destination',
        label: destinationName,
        description: destinationLabel,
      },
    ],
    [
      originName,
      originLabel,
      destinationName,
      destinationLabel,
      t,
      stage,
      percent,
    ]
  )

  if (!allowWebGL) return figure

  const MarkerIcon = journeyIcons(carrier, stage).marker
  const palette = theme.palette
  const renderSpatial = (ctx: SceneRenderContext) => {
    const ground = ctx.sceneTheme.ground
    const colors: JourneySceneColors = {
      road: opaqueOn(palette.background.paper, ground),
      traveled: opaqueOn(
        muted ? palette.text.disabled : palette.primary.main,
        ground
      ),
      remaining: opaqueOn(palette.text.secondary, ground),
      landmark: ctx.sceneTheme.data.base,
      reached: ctx.sceneTheme.data.status.success,
      marker: muted ? palette.background.paper : palette.primary.main,
      markerText: muted ? palette.text.secondary : palette.primary.contrastText,
      markerBorder: palette.divider,
      markerShadow: theme.shadows[elevation.floating],
    }
    return (
      <Box
        role='img'
        aria-label={ariaLabel}
        sx={{
          position: 'relative',
          height: '100%',
          borderRadius: size === 'compact' ? 2 : 3,
          overflow: 'hidden',
          bgcolor: 'action.hover',
        }}>
        <JourneyScene3D
          canvasId={ctx.budgetId}
          tier={ctx.tier}
          active={ctx.active}
          sceneTheme={ctx.sceneTheme}
          progress={shown}
          stage={stage}
          carrier={carrier}
          originLabel={originLabel}
          destinationLabel={destinationLabel}
          colors={colors}
          markerIcon={<MarkerIcon style={{ width: '60%', height: '60%' }} />}
          onReady={ctx.onReady}
          onLost={ctx.onLost}
          onDeclined={ctx.onDeclined}
        />
      </Box>
    )
  }

  return (
    <SceneFrame
      intent='data'
      encoding='progress'
      activation='auto'
      title={title ?? t.title}
      summary={
        summary ??
        t.summary({
          origin: originLabel,
          destination: destinationLabel,
          percent,
          stage,
        })
      }
      items={items}
      viewId={viewId}
      flat={figure}
      listMaxHeight={size === 'compact' ? 160 : 240}
      titleComponent={titleComponent}
      sx={sx}
      renderSpatial={renderSpatial}
    />
  )
}
