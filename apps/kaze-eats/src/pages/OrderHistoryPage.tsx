import { Box, Typography } from '@mui/material'
import { Link, useNavigate } from 'react-router-dom'

import { DepthStack } from '@/components/spatial/decor/DepthStack'
import { Button } from '@/components/ui/Button'
import { EmptyState } from '@/components/ui/feedback'
import { toast } from '@/components/ui/toast'

import { ActiveOrderCard } from '~/components/ActiveOrderCard'
import { TEXT_LINK_SX } from '~/components/Section'
import { StatusBadge } from '~/components/StatusBadge'
import { useCartStore } from '~/data/cart'
import { formatOrderNumber, useOrders, type Order } from '~/data/orders'
import { restaurants } from '~/data/restaurants'
import { formatOrderDateTime, formatPrice, pluralize } from '~/utils/format'
import {
  ORDER_STATUS_META,
  getOrderStatus,
  isActiveStatus,
  type OrderStatus,
} from '~/utils/orderStatus'
import { buildReorder } from '~/utils/reorder'
import { useNow } from '~/utils/useNow'

const itemCount = (order: Order) =>
  order.items.reduce((sum, item) => sum + item.quantity, 0)

const PastOrderRow = ({
  order,
  status,
  now,
  onReorder,
}: {
  order: Order
  status: OrderStatus
  now: Date
  onReorder: (order: Order) => void
}) => (
  <Box
    component='li'
    sx={{
      display: 'flex',
      flexDirection: { xs: 'column', sm: 'row' },
      alignItems: { sm: 'center' },
      gap: { xs: 3, sm: 4 },
      py: 4,
    }}>
    <Box sx={{ flex: 1, minWidth: 0 }}>
      <Box
        sx={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          columnGap: 2,
          rowGap: 1,
        }}>
        <Typography component='h3' sx={{ fontSize: 16, fontWeight: 700 }}>
          {order.restaurantName}
        </Typography>
        {status === 'cancelled' && (
          <StatusBadge {...ORDER_STATUS_META[status]} />
        )}
      </Box>
      <Typography variant='body2' color='text.secondary'>
        {formatOrderDateTime(new Date(order.placedAt), now)} ·{' '}
        {pluralize(itemCount(order), 'item')} · {formatPrice(order.total)}
      </Typography>
      <Typography
        variant='body2'
        color='text.secondary'
        sx={{
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          whiteSpace: { sm: 'nowrap' },
        }}>
        {order.items.map((i) => `${i.quantity} × ${i.name}`).join(', ')}
      </Typography>
    </Box>
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 4, flexShrink: 0 }}>
      <Box
        component={Link}
        to={`/orders/${order.id}`}
        aria-label={`View receipt for order ${formatOrderNumber(order.id)} from ${order.restaurantName}`}
        sx={TEXT_LINK_SX}>
        View receipt
      </Box>
      <Button
        variant='outline'
        size='sm'
        onClick={() => onReorder(order)}
        aria-label={`Reorder from ${order.restaurantName}`}>
        Reorder
      </Button>
    </Box>
  </Box>
)

export const OrderHistoryPage = () => {
  const navigate = useNavigate()
  const now = useNow()
  const orders = useOrders()
  const setCartItems = useCartStore((s) => s.setItems)

  const withStatus = orders.map((order) => ({
    order,
    status: getOrderStatus(order, now),
  }))
  const active = withStatus.filter(({ status }) => isActiveStatus(status))
  const past = withStatus.filter(({ status }) => !isActiveStatus(status))

  const handleReorder = (order: Order) => {
    const reorder = buildReorder(order, restaurants)
    if (!reorder || reorder.items.length === 0) {
      toast.error('These items are no longer available')
      return
    }
    setCartItems(reorder.items, reorder.restaurant)
    if (reorder.missing.length > 0) {
      toast.warning(`No longer available: ${reorder.missing.join(', ')}`)
    }
    navigate('/cart')
  }

  return (
    <Box
      sx={{
        maxWidth: 880,
        mx: 'auto',
        px: { xs: 4, md: 6 },
        pt: { xs: 4, md: 6 },
        pb: 10,
      }}>
      <Typography
        component='h1'
        sx={{
          fontSize: { xs: 26, md: 32 },
          fontWeight: 700,
          letterSpacing: '-0.02em',
          mb: 6,
        }}>
        Orders
      </Typography>

      {orders.length === 0 && (
        <EmptyState
          // 空の状態は和紙の層の絵で示す（意匠。読み上げない）
          art={<DepthStack scene='empty' size='page' />}
          title='No orders yet'
          description='When you place an order, it will show up here.'
          action={
            <Button onClick={() => navigate('/')}>Browse restaurants</Button>
          }
        />
      )}

      {active.length > 0 && (
        <Box component='section' sx={{ mb: 8 }}>
          <Typography
            component='h2'
            sx={{ fontSize: 18, fontWeight: 700, mb: 3 }}>
            In progress
          </Typography>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            {active.map(({ order, status }) => (
              <ActiveOrderCard
                key={order.id}
                order={order}
                status={status}
                now={now}
              />
            ))}
          </Box>
        </Box>
      )}

      {past.length > 0 && (
        <Box component='section'>
          <Typography
            component='h2'
            sx={{ fontSize: 18, fontWeight: 700, mb: 1 }}>
            Past orders
          </Typography>
          <Box
            component='ul'
            sx={{
              listStyle: 'none',
              p: 0,
              m: 0,
              '& > li + li': { borderTop: '1px solid', borderColor: 'divider' },
            }}>
            {past.map(({ order, status }) => (
              <PastOrderRow
                key={order.id}
                order={order}
                status={status}
                now={now}
                onReorder={handleReorder}
              />
            ))}
          </Box>
        </Box>
      )}
    </Box>
  )
}
