import ChevronRightIcon from '@mui/icons-material/ChevronRight'
import { Box, Typography } from '@mui/material'
import { Link } from 'react-router-dom'

import { JourneyScene } from '@/components/spatial/journey/JourneyScene'

import type { Order } from '~/data/orders'

import { formatTime } from '~/utils/format'
import {
  JOURNEY_STAGE,
  ORDER_STATUS_META,
  deliveryProgress,
  minutesUntil,
  type OrderStatus,
} from '~/utils/orderStatus'

export interface ActiveOrderCardProps {
  order: Order
  status: OrderStatus
  now: Date
}

/**
 * 進行中の注文への入口。
 *
 * 利用者がいちばん知りたいのは「あと何分か」なので、それを見出しにする。
 * 店名と状態は補足として添える。
 *
 * 下に道のりの図（compact）を添える。図の内容は見出しと補足の文と同じなので、
 * リンクの名前が長くならないよう読み上げからは外す（aria-hidden）。
 * 一覧の中なので WebGL は使わない（allowWebGL を付けず、SVG と CSS の遠近で描く）
 */
export const ActiveOrderCard = ({
  order,
  status,
  now,
}: ActiveOrderCardProps) => (
  <Box
    component={Link}
    to={`/orders/${order.id}`}
    sx={{
      display: 'flex',
      flexDirection: 'column',
      gap: 3,
      p: 4,
      borderRadius: 2,
      bgcolor: 'primary.lighter',
      color: 'text.primary',
      textDecoration: 'none',
      '&:focus-visible': {
        outline: '2px solid',
        outlineColor: 'primary.main',
        outlineOffset: 2,
      },
    }}>
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 3 }}>
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography sx={{ fontSize: 16, fontWeight: 700, lineHeight: 1.4 }}>
          Arriving in {minutesUntil(order.estimatedDelivery, now)} min
        </Typography>
        <Typography variant='body2' color='text.secondary' noWrap>
          {order.restaurantName} · {ORDER_STATUS_META[status].label} · ETA{' '}
          {formatTime(new Date(order.estimatedDelivery))}
        </Typography>
      </Box>
      <Box
        component='span'
        sx={{
          display: 'inline-flex',
          alignItems: 'center',
          fontSize: 14,
          fontWeight: 700,
          flexShrink: 0,
        }}>
        Track
        <ChevronRightIcon aria-hidden='true' fontSize='small' />
      </Box>
    </Box>
    <Box aria-hidden='true'>
      <JourneyScene
        carrier='scooter'
        size='compact'
        intro={false}
        progress={deliveryProgress(order, now)}
        stage={JOURNEY_STAGE[status]}
        originLabel={order.restaurantName}
        destinationLabel='You'
        ariaLabel={`${order.restaurantName}: ${ORDER_STATUS_META[status].label}`}
      />
    </Box>
  </Box>
)
