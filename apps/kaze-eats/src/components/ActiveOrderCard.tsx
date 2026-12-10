import ChevronRightIcon from '@mui/icons-material/ChevronRight'
import { Box, Typography } from '@mui/material'
import { Link } from 'react-router-dom'

import type { Order } from '~/data/orders'

import { formatTime } from '~/utils/format'
import {
  ORDER_STATUS_META,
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
 * 店名と状態は補足として添える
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
      alignItems: 'center',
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
)
