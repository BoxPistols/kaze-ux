/**
 * JourneyFigure — 道のりの平面の図（SVG と CSS の遠近）
 *
 * 奥の発地から手前の届け先へ、荷物がどこまで来たかを見せる。
 * - 奥行き: 画面の下ほど手前。乗り物も目印も手前ほど大きい
 * - 経路: 進んだ区間は太い実線、残りは細い破線（mapRoute のトークン）
 * - 入り: 発地から今の位置まで走る（1200ms 以内）。動きを減らす設定では出さない
 * - 更新: stepMs の間を 400ms 以内で補間する
 * - 走っている合図（輪の広がり）は位置が更新されたときに 2 回だけ。
 *   ずっと繰り返さない（意匠の動きは 5 秒で止める）
 */
import { Box, type SxProps, type Theme } from '@mui/material'
import { useState, type ReactNode } from 'react'

import { elevation } from '@/themes/elevation'
import { mapRoute, mapRouteDashFrames } from '@/themes/mapTokens'

import { journeyIcons } from './journeyIcons'
import { useJourneyMessages } from './journeyMessages'
import {
  JOURNEY_VIEW,
  ROAD_OUTLINE,
  depthScale,
  journeyPoint,
  remainingPath,
  traveledPath,
  type Point,
} from './journeyPath'
import {
  isJourneyMuted,
  type JourneyCarrier,
  type JourneySize,
  type JourneyStage,
} from './journeyTypes'
import { useJourneyTravel } from './useJourneyTravel'
import { useSpatialReducedMotion } from '../core/hooks/useSpatialReducedMotion'

/** 残りの破線（線幅に対する比）。mapRouteDashFrames の最初のコマと同じ並び */
const REMAINING_DASH = (() => {
  const [, gap, dash] = mapRouteDashFrames[0]
  const w = mapRoute.remaining.width
  return `${(dash * w).toFixed(1)} ${(gap * w).toFixed(1)}`
})()

/**
 * 図の中の大きさ（図の座標での px）を、枠の幅に合わせて伸び縮みさせる。
 * 固定の px だと、幅の狭い画面で乗り物と目印が重なる
 */
const sceneSize = (px: number): string =>
  `clamp(${(px * 0.7).toFixed(1)}px, ${((px / JOURNEY_VIEW.width) * 100).toFixed(2)}cqw, ${px.toFixed(1)}px)`

/** 図の座標を、枠に対する % の位置にする */
const place = (p: Point) => ({
  left: `${(p.x / JOURNEY_VIEW.width) * 100}%`,
  top: `${(p.y / JOURNEY_VIEW.height) * 100}%`,
})

export interface JourneyFigureProps {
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
  /** 図の読み上げ。「いまどこか」を 1 文で */
  ariaLabel: string
  /** 発地の見出し（既定は運ぶものごとの文言） */
  originCaption?: string
  destinationCaption?: string
  /**
   * false なら補間せず progress をそのまま描く。
   * 呼ぶ側（JourneyScene）が補間した値を渡すときに使う
   */
  animate?: boolean
  sx?: SxProps<Theme>
}

export const JourneyFigure = ({
  progress,
  stage,
  originLabel,
  destinationLabel,
  carrier,
  size = 'hero',
  intro = true,
  stepMs,
  ariaLabel,
  originCaption,
  destinationCaption,
  animate = true,
  sx,
}: JourneyFigureProps) => {
  const t = useJourneyMessages()
  const reducedMotion = useSpatialReducedMotion()
  const travelled = useJourneyTravel(progress, {
    intro: animate && intro,
    stepMs: animate ? stepMs : 0,
    reducedMotion: reducedMotion || !animate,
  })
  const shown = animate ? travelled : progress
  const here = journeyPoint(shown)
  const icons = journeyIcons(carrier, stage)
  const MarkerIcon = icons.marker
  const OriginIcon = icons.origin
  const DestinationIcon = icons.destination
  const moving = stage === 'moving'
  // 位置が更新されるたびに輪を 2 回だけ広げ直す。keyframes の名前を交互に
  // 替えると、同じ要素のままアニメーションを最初から再生できる
  const [pulse, setPulse] = useState({ progress, count: 0 })
  if (pulse.progress !== progress)
    setPulse({ progress, count: pulse.count + 1 })
  const pulseName = `journey-pulse-${pulse.count % 2}`
  // 届かずに終わった荷物は、色を抜いて示す
  const muted = isJourneyMuted(stage)
  const compact = size === 'compact'
  const markerSize = sceneSize((compact ? 32 : 40) * depthScale(here))
  const remaining = remainingPath(shown)
  const traveled = traveledPath(shown)

  return (
    <Box
      role='img'
      aria-label={ariaLabel}
      data-journey-size={size}
      sx={[
        {
          position: 'relative',
          containerType: 'inline-size',
          width: '100%',
          aspectRatio: `${JOURNEY_VIEW.width} / ${JOURNEY_VIEW.height}`,
          borderRadius: compact ? 2 : 3,
          overflow: 'hidden',
          bgcolor: 'action.hover',
        },
        ...(Array.isArray(sx) ? sx : sx ? [sx] : []),
      ]}>
      <Box
        component='svg'
        viewBox={`0 0 ${JOURNEY_VIEW.width} ${JOURNEY_VIEW.height}`}
        aria-hidden='true'
        sx={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}>
        {/* 地面。奥は薄く細く、手前は濃く広い帯で遠近を付ける */}
        <Box
          component='ellipse'
          cx={200}
          cy={96}
          rx={300}
          ry={34}
          sx={{ fill: (th) => th.palette.divider, opacity: 0.35 }}
        />
        <Box
          component='ellipse'
          cx={420}
          cy={236}
          rx={420}
          ry={70}
          sx={{ fill: (th) => th.palette.divider, opacity: 0.7 }}
        />
        {/* 道の面。奥で細く、手前で太い */}
        <Box
          component='path'
          d={ROAD_OUTLINE}
          sx={{ fill: (th) => th.palette.background.paper }}
        />
        {/* 残りの道: 細く淡い破線 */}
        {remaining && (
          <Box
            component='path'
            data-journey-route='remaining'
            d={remaining}
            sx={{
              fill: 'none',
              stroke: (th) => th.palette.text.secondary,
              strokeOpacity: mapRoute.remaining.opacity,
              strokeWidth: mapRoute.remaining.width,
              strokeLinecap: 'round',
              strokeDasharray: REMAINING_DASH,
            }}
          />
        )}
        {/* 進んだ道: 太く濃い実線 */}
        {traveled && (
          <Box
            component='path'
            data-journey-route='traveled'
            d={traveled}
            sx={{
              fill: 'none',
              stroke: (th) =>
                muted ? th.palette.text.disabled : th.palette.primary.main,
              strokeOpacity: mapRoute.traveled.opacity,
              strokeWidth: mapRoute.traveled.width,
              strokeLinecap: 'round',
              strokeLinejoin: 'round',
            }}
          />
        )}
      </Box>

      {/* 発地と届け先の目印。奥は小さく、手前は大きい */}
      <Landmark
        at={journeyPoint(0)}
        name={originLabel}
        caption={compact ? null : (originCaption ?? t.originCaption[carrier])}
        compact={compact}
        icon={<OriginIcon sx={{ width: '60%', height: '60%' }} />}
      />
      <Landmark
        at={journeyPoint(1)}
        name={destinationLabel}
        caption={compact ? null : (destinationCaption ?? t.destinationCaption)}
        compact={compact}
        icon={<DestinationIcon sx={{ width: '60%', height: '60%' }} />}
        reached={stage === 'arrived'}
      />

      {/* いまの位置 */}
      <Box
        aria-hidden='true'
        data-journey-marker={stage}
        data-journey-progress={shown.toFixed(4)}
        sx={{
          position: 'absolute',
          ...place(here),
          width: markerSize,
          height: markerSize,
          transform: 'translate(-50%, -50%)',
          display: 'grid',
          placeItems: 'center',
          borderRadius: '50%',
          bgcolor: muted ? 'background.paper' : 'primary.main',
          color: muted ? 'text.secondary' : 'primary.contrastText',
          border: muted ? 1 : 0,
          borderColor: 'divider',
          boxShadow: (th) => th.shadows[elevation.floating],
          // 走っている間だけ、輪を広げて「動いている」と伝える（動きを減らす設定では出さない）
          '&::after':
            moving && !reducedMotion
              ? {
                  content: '""',
                  position: 'absolute',
                  inset: 0,
                  borderRadius: '50%',
                  border: 2,
                  borderColor: 'primary.main',
                  // 2s × 2 回 = 4 秒で止まる（5 秒の上限の内）
                  animation: `${pulseName} 2s ease-out 2 both`,
                }
              : undefined,
          '@keyframes journey-pulse-0': PULSE_KEYFRAMES,
          '@keyframes journey-pulse-1': PULSE_KEYFRAMES,
        }}>
        <MarkerIcon sx={{ width: '52%', height: '52%' }} />
      </Box>
    </Box>
  )
}

const PULSE_KEYFRAMES = {
  from: { transform: 'scale(1)', opacity: 0.6 },
  to: { transform: 'scale(1.9)', opacity: 0 },
}

interface LandmarkProps {
  at: Point
  name: string
  /** 名前の上の見出し。null なら出さない（compact） */
  caption: string | null
  icon: ReactNode
  compact: boolean
  /** 届け終えた。目印を塗って「着いた」と示す */
  reached?: boolean
}

const Landmark = ({
  at,
  name,
  caption,
  icon,
  compact,
  reached = false,
}: LandmarkProps) => {
  const scale = depthScale(at)
  const size = sceneSize((compact ? 24 : 28) * scale)
  return (
    <Box
      aria-hidden='true'
      sx={{
        position: 'absolute',
        ...place(at),
        width: size,
        height: size,
        transform: 'translate(-50%, -50%)',
        display: 'grid',
        placeItems: 'center',
        borderRadius: '50%',
        bgcolor: reached ? 'success.lighter' : 'background.paper',
        color: reached ? 'success.textContrast' : 'text.secondary',
        border: 1,
        borderColor: 'divider',
      }}>
      {icon}
      {/* 名前は道と重ならない上側へ出す。手前の目印ほど字も大きい */}
      <Box
        sx={{
          position: 'absolute',
          bottom: '100%',
          mb: compact ? 0.5 : 1,
          textAlign: 'center',
          whiteSpace: 'nowrap',
          lineHeight: 1.3,
          color: 'text.primary',
        }}>
        {caption && (
          <Box sx={{ fontSize: 12, color: 'text.secondary' }}>{caption}</Box>
        )}
        <Box
          sx={{
            fontSize: compact ? 12 : scale > 1 ? 15 : 13,
            fontWeight: 700,
          }}>
          {name}
        </Box>
      </Box>
    </Box>
  )
}
