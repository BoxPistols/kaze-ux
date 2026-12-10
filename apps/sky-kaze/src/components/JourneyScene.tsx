/**
 * 道のりの図。奥の発地から手前の届け先へ、荷物がどこまで来たかを見せる。
 *
 * - 奥行き: 画面の下ほど手前。車も目印も手前ほど大きい
 * - 動き: 開いたとき、発地から今の位置まで車が走る（来た道をなぞる）。
 *   状態が変われば、いまの位置から次の位置へ進む
 * - 動きを減らす設定では、走らせずに今の位置へ置く
 */
import BlockIcon from '@mui/icons-material/Block'
import CheckCircleIcon from '@mui/icons-material/CheckCircle'
import HomeIcon from '@mui/icons-material/Home'
import Inventory2Icon from '@mui/icons-material/Inventory2'
import LocalShippingIcon from '@mui/icons-material/LocalShipping'
import UndoIcon from '@mui/icons-material/Undo'
import WarehouseIcon from '@mui/icons-material/Warehouse'
import { Box, useMediaQuery } from '@mui/material'
import { useEffect, useRef, useState } from 'react'

import { elevation } from '@/themes/elevation'

import type { RouteStage } from '~/utils/shipment'

import { LIVE_INTERVAL_MS } from '~/data/liveProgress'
import {
  JOURNEY_PATH,
  JOURNEY_VIEW,
  ROAD_OUTLINE,
  depthScale,
  journeyPoint,
  traveledPath,
  type Point,
} from '~/utils/journeyPath'

/** 発地から届け先まで走り切るのにかける時間。途中までなら割合で縮む */
const FULL_RUN_MS = 1600
/** どれだけ短い移動でも、動いたと分かる長さは取る */
const MIN_RUN_MS = 360
/** 走行中の更新とみなす 1 回の動きの上限（道のりの割合） */
const LIVE_STEP_MAX = 0.04
/** 走行中の 1 回の動きにかける時間。更新の間隔より少し長くして、止まる間を作らない */
const LIVE_STEP_MS = LIVE_INTERVAL_MS * 1.2

const STAGE_ICON = {
  pending: Inventory2Icon,
  moving: LocalShippingIcon,
  closed: CheckCircleIcon,
  returned: UndoIcon,
  cancelled: BlockIcon,
} as const satisfies Record<RouteStage, typeof CheckCircleIcon>

const easeOutCubic = (t: number): number => 1 - (1 - t) ** 3

/** 表示中の位置を、目標の位置へ送る */
const useTravel = (target: number, reducedMotion: boolean): number => {
  const [shown, setShown] = useState(reducedMotion ? target : 0)
  const shownRef = useRef(shown)

  useEffect(() => {
    const from = shownRef.current
    if (reducedMotion || from === target) {
      shownRef.current = target
      setShown(target)
      return
    }
    // 走行中の細かい更新は、次の更新が来るまでを一定の速さでつなぐ。
    // 毎回減速させると、進んでは止まる動きになる
    const liveStep = Math.abs(target - from) <= LIVE_STEP_MAX
    const duration = liveStep
      ? LIVE_STEP_MS
      : Math.max(MIN_RUN_MS, Math.abs(target - from) * FULL_RUN_MS)
    const startedAt = performance.now()
    let frame = requestAnimationFrame(function step(now: number) {
      const t = Math.min(1, (now - startedAt) / duration)
      const value = from + (target - from) * (liveStep ? t : easeOutCubic(t))
      shownRef.current = value
      setShown(value)
      if (t < 1) frame = requestAnimationFrame(step)
    })
    return () => cancelAnimationFrame(frame)
  }, [target, reducedMotion])

  return shown
}

/**
 * 図の中の大きさ（図の座標での px）を、枠の幅に合わせて伸び縮みさせる。
 * 固定の px だと、幅の狭い画面で車と目印が重なる
 */
const sceneSize = (px: number): string =>
  `clamp(${(px * 0.7).toFixed(1)}px, ${((px / JOURNEY_VIEW.width) * 100).toFixed(2)}cqw, ${px.toFixed(1)}px)`

/** 図の座標を、枠に対する % の位置にする */
const place = (p: Point) => ({
  left: `${(p.x / JOURNEY_VIEW.width) * 100}%`,
  top: `${(p.y / JOURNEY_VIEW.height) * 100}%`,
})

export interface JourneySceneProps {
  origin: string
  destination: string
  /** 発地を 0、届け先を 1 とした位置 */
  progress: number
  stage: RouteStage
  /** 図の読み上げ。「いまどこか」を 1 文で */
  label: string
}

export const JourneyScene = ({
  origin,
  destination,
  progress,
  stage,
  label,
}: JourneySceneProps) => {
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)')
  const shown = useTravel(progress, reducedMotion)
  const here = journeyPoint(shown)
  const start = journeyPoint(0)
  const goal = journeyPoint(1)
  const Icon = STAGE_ICON[stage]
  const moving = stage === 'moving'
  // 届かずに終わった荷物は、色を抜いて発地に置く
  const muted = stage === 'returned' || stage === 'cancelled'
  const size = sceneSize(40 * depthScale(here))

  return (
    <Box
      role='img'
      aria-label={label}
      sx={{
        position: 'relative',
        containerType: 'inline-size',
        width: '100%',
        aspectRatio: `${JOURNEY_VIEW.width} / ${JOURNEY_VIEW.height}`,
        borderRadius: 3,
        overflow: 'hidden',
        bgcolor: 'action.hover',
      }}>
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
          sx={{ fill: (t) => t.palette.divider, opacity: 0.35 }}
        />
        <Box
          component='ellipse'
          cx={420}
          cy={236}
          rx={420}
          ry={70}
          sx={{ fill: (t) => t.palette.divider, opacity: 0.7 }}
        />
        {/* 道の面。奥で細く、手前で太い */}
        <Box
          component='path'
          d={ROAD_OUTLINE}
          sx={{ fill: (t) => t.palette.background.paper }}
        />
        {/* これから進む道 */}
        <Box
          component='path'
          d={JOURNEY_PATH}
          sx={{
            fill: 'none',
            stroke: (t) => t.palette.text.disabled,
            strokeWidth: 2,
            strokeLinecap: 'round',
            strokeDasharray: '2 8',
          }}
        />
        {/* 進んだ道 */}
        {shown > 0 && (
          <Box
            component='path'
            d={traveledPath(shown)}
            sx={{
              fill: 'none',
              stroke: (t) => t.palette.primary.main,
              strokeWidth: 4,
              strokeLinecap: 'round',
              strokeLinejoin: 'round',
            }}
          />
        )}
      </Box>

      {/* 発地と届け先の目印。奥は小さく、手前は大きい */}
      <Landmark
        at={start}
        name={origin}
        caption='発送元'
        icon={<WarehouseIcon sx={{ width: '60%', height: '60%' }} />}
      />
      <Landmark
        at={goal}
        name={destination}
        caption='お届け先'
        icon={<HomeIcon sx={{ width: '60%', height: '60%' }} />}
        reached={stage === 'closed'}
      />

      {/* いまの位置 */}
      <Box
        aria-hidden='true'
        sx={{
          position: 'absolute',
          ...place(here),
          width: size,
          height: size,
          transform: 'translate(-50%, -50%)',
          display: 'grid',
          placeItems: 'center',
          borderRadius: '50%',
          bgcolor: muted ? 'background.paper' : 'primary.main',
          color: muted ? 'text.secondary' : 'primary.contrastText',
          border: muted ? 1 : 0,
          borderColor: 'divider',
          boxShadow: (t) => t.shadows[elevation.floating],
          // 走っている間だけ、輪を広げて「動いている」と伝える
          '&::after': moving
            ? {
                content: '""',
                position: 'absolute',
                inset: 0,
                borderRadius: '50%',
                border: 2,
                borderColor: 'primary.main',
                animation: 'journey-pulse 2s ease-out infinite',
              }
            : undefined,
          '@keyframes journey-pulse': {
            from: { transform: 'scale(1)', opacity: 0.6 },
            to: { transform: 'scale(1.9)', opacity: 0 },
          },
          '@media (prefers-reduced-motion: reduce)': {
            '&::after': { animation: 'none', opacity: 0 },
          },
        }}>
        <Icon sx={{ width: '52%', height: '52%' }} />
      </Box>
    </Box>
  )
}

interface LandmarkProps {
  at: Point
  name: string
  caption: string
  icon: React.ReactNode
  /** 届け終えた。目印を塗って「着いた」と示す */
  reached?: boolean
}

const Landmark = ({
  at,
  name,
  caption,
  icon,
  reached = false,
}: LandmarkProps) => {
  const scale = depthScale(at)
  const size = sceneSize(28 * scale)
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
          mb: 1,
          textAlign: 'center',
          whiteSpace: 'nowrap',
          lineHeight: 1.3,
          color: 'text.primary',
        }}>
        <Box sx={{ fontSize: 12, color: 'text.secondary' }}>{caption}</Box>
        <Box sx={{ fontSize: scale > 1 ? 15 : 13, fontWeight: 700 }}>
          {name}
        </Box>
      </Box>
    </Box>
  )
}
