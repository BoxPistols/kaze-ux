/**
 * 経路の図。発地と着地を線でつなぎ、荷物がいまどこにあるかを位置で示す。
 *
 * 「東京 → 大阪」と状態の文字を読み合わせなくても、箱が発地にあるか、
 * 車が途中にいるか、着地に届いたかで見分けられる
 */
import BlockIcon from '@mui/icons-material/Block'
import CheckCircleIcon from '@mui/icons-material/CheckCircle'
import Inventory2Icon from '@mui/icons-material/Inventory2'
import LocalShippingIcon from '@mui/icons-material/LocalShipping'
import UndoIcon from '@mui/icons-material/Undo'
import { Box } from '@mui/material'

import { ICON_SIZE } from '@/components/ui/icon'

import type { RouteStage } from '~/utils/shipment'

const STAGE = {
  pending: { at: 0, Icon: Inventory2Icon, label: '出荷待ち' },
  moving: { at: 50, Icon: LocalShippingIcon, label: '輸送中' },
  closed: { at: 100, Icon: CheckCircleIcon, label: '配達完了' },
  // 届かずに終わった荷物は発地側に置く。着地にチェックを出すと届いたように見える
  returned: { at: 0, Icon: UndoIcon, label: '返送' },
  cancelled: { at: 0, Icon: BlockIcon, label: '取消' },
} as const satisfies Record<
  RouteStage,
  { at: number; Icon: typeof CheckCircleIcon; label: string }
>

export interface RouteLineProps {
  origin: string
  destination: string
  stage: RouteStage
  /** 線の長さ（px）。表のセルでは短く、詳細では長く取る */
  trackWidth?: number
}

export const RouteLine = ({
  origin,
  destination,
  stage,
  trackWidth = 56,
}: RouteLineProps) => {
  const { at, Icon, label } = STAGE[stage]
  return (
    <Box
      component='span'
      role='img'
      aria-label={`${origin}から${destination}（${label}）`}
      sx={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 2,
        whiteSpace: 'nowrap',
      }}>
      {/* 読み上げは上の 1 文にまとめ、中身は重ねて読ませない */}
      <span aria-hidden='true'>{origin}</span>
      <Box
        component='span'
        aria-hidden='true'
        sx={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 0.5,
          width: trackWidth,
          flexShrink: 0,
        }}>
        {/* 線を絵の前後に分けて置く。進んだ側だけ濃くする */}
        <Box
          component='span'
          sx={{
            flexGrow: at,
            flexBasis: 0,
            height: 2,
            borderRadius: 1,
            bgcolor: 'text.secondary',
          }}
        />
        <Icon
          sx={{
            fontSize: ICON_SIZE.inline,
            flexShrink: 0,
            color:
              stage === 'closed'
                ? 'success.textContrast'
                : at === 0 && stage !== 'pending'
                  ? 'text.secondary'
                  : 'text.primary',
          }}
        />
        <Box
          component='span'
          sx={{
            flexGrow: 100 - at,
            flexBasis: 0,
            height: 2,
            borderRadius: 1,
            bgcolor: 'divider',
          }}
        />
      </Box>
      <span aria-hidden='true'>{destination}</span>
    </Box>
  )
}
