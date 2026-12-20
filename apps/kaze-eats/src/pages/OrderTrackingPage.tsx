import ArrowBackIcon from '@mui/icons-material/ArrowBack'
import CheckIcon from '@mui/icons-material/Check'
import { Box, Typography } from '@mui/material'
import { Link, useNavigate, useParams } from 'react-router-dom'

import { JourneyScene } from '@/components/spatial/journey'
import { UserAvatar } from '@/components/ui/avatar'
import { Button } from '@/components/ui/Button'
import { NotFoundView } from '@/components/ui/feedback'
import { toast } from '@/components/ui/toast'

import { PriceBreakdown } from '~/components/PriceBreakdown'
import { Section } from '~/components/Section'
import { StatusBadge } from '~/components/StatusBadge'
import { useCartStore } from '~/data/cart'
import { formatOrderNumber, useOrders, type Order } from '~/data/orders'
import { restaurants } from '~/data/restaurants'
import { formatOrderDateTime, formatPrice, formatTime } from '~/utils/format'
import {
  JOURNEY_STAGE,
  ORDER_STATUS_META,
  deliveryProgress,
  getOrderStatus,
  getTrackingSteps,
  isActiveStatus,
  minutesUntil,
  type OrderStatus,
  type TrackingStep,
} from '~/utils/orderStatus'
import { buildReorder } from '~/utils/reorder'
import { useNow } from '~/utils/useNow'
import { VISUALLY_HIDDEN_SX } from '~/utils/visuallyHidden'

const DROP_OFF_LABEL: Record<Order['dropOff'], string> = {
  door: 'Leave at door',
  meet: 'Meet at door',
}

const headlineFor = (order: Order, status: OrderStatus, now: Date) => {
  const eta = new Date(order.estimatedDelivery)
  if (status === 'cancelled') return 'Order cancelled'
  if (status === 'delivered') return `Delivered at ${formatTime(eta)}`
  return `Arriving in ${minutesUntil(order.estimatedDelivery, now)} min`
}

const sublineFor = (order: Order, status: OrderStatus) => {
  if (status === 'cancelled') {
    return 'You were not charged for this order.'
  }
  if (status === 'delivered') return 'Enjoy your meal.'
  const eta = formatTime(new Date(order.estimatedDelivery))
  return status === 'preparing'
    ? `${order.restaurantName} is preparing your order. Estimated arrival ${eta}.`
    : `Your courier is on the way. Estimated arrival ${eta}.`
}

/** 位置の更新の間隔。useNow（30 秒おき）に合わせ、その間を補間でつなぐ */
const JOURNEY_STEP_MS = 30_000

/** 図に出す届け先の名前。住所の先頭（番地と町名）だけにして、図の中で折り返さない */
const shortAddress = (address: string) => address.split(',')[0].trim()

/** 道のりの図の読み上げ。「いまどこか」を 1 文で言う */
const journeyLabelFor = (
  order: Order,
  status: OrderStatus,
  progress: number
) => {
  const from = order.restaurantName
  if (status === 'cancelled') return `Delivery from ${from} was cancelled.`
  if (status === 'delivered') return `Delivered from ${from} to your address.`
  if (status === 'preparing')
    return `${from} is preparing your order. The courier has not left yet.`
  return `Your courier is ${Math.round(progress * 100)}% of the way from ${from} to your address.`
}

const StepMarker = ({ state }: { state: TrackingStep['state'] }) => (
  <Box
    aria-hidden='true'
    sx={{
      width: 24,
      height: 24,
      borderRadius: '50%',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      flexShrink: 0,
      border: '2px solid',
      borderColor: state === 'upcoming' ? 'divider' : 'primary.main',
      bgcolor: state === 'done' ? 'primary.main' : 'background.default',
      color: 'primary.contrastText',
    }}>
    {state === 'done' && <CheckIcon sx={{ fontSize: 16 }} />}
    {state === 'current' && (
      <Box
        sx={{
          width: 10,
          height: 10,
          borderRadius: '50%',
          bgcolor: 'primary.main',
        }}
      />
    )}
  </Box>
)

/**
 * 進み具合。縦に並べ、いまの工程だけ太字にする。
 * 済み・進行中・これからは印の形でも区別する（色だけに頼らない）
 */
const TrackingSteps = ({ steps }: { steps: TrackingStep[] }) => (
  <Box component='ol' sx={{ listStyle: 'none', p: 0, m: 0 }}>
    {steps.map((step, index) => (
      <Box
        component='li'
        key={step.id}
        aria-current={step.state === 'current' ? 'step' : undefined}
        sx={{ display: 'flex', gap: 3 }}>
        <Box
          sx={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
          }}>
          <StepMarker state={step.state} />
          {index < steps.length - 1 && (
            <Box
              aria-hidden='true'
              sx={{
                width: 2,
                flex: 1,
                minHeight: 20,
                bgcolor: step.state === 'done' ? 'primary.main' : 'divider',
              }}
            />
          )}
        </Box>
        <Typography
          sx={{
            pb: index < steps.length - 1 ? 4 : 0,
            fontSize: 15,
            lineHeight: '24px',
            fontWeight: step.state === 'current' ? 700 : 400,
            color:
              step.state === 'upcoming' ? 'text.secondary' : 'text.primary',
          }}>
          {step.label}
          <Box component='span' sx={VISUALLY_HIDDEN_SX}>
            {step.state === 'done'
              ? ' (completed)'
              : step.state === 'current'
                ? ' (in progress)'
                : ' (upcoming)'}
          </Box>
        </Typography>
      </Box>
    ))}
  </Box>
)

const DetailRow = ({ label, value }: { label: string; value: string }) => (
  <Box sx={{ display: 'flex', gap: 4, justifyContent: 'space-between' }}>
    <Typography component='dt' variant='body2' color='text.secondary'>
      {label}
    </Typography>
    <Typography
      component='dd'
      variant='body2'
      sx={{ m: 0, textAlign: 'right', overflowWrap: 'anywhere' }}>
      {value}
    </Typography>
  </Box>
)

export const OrderTrackingPage = () => {
  const { id } = useParams()
  const navigate = useNavigate()
  const now = useNow()
  const orders = useOrders()
  const setCartItems = useCartStore((s) => s.setItems)
  const order = orders.find((o) => o.id === id)

  if (!order) return <NotFoundView homePath='/' />

  const status = getOrderStatus(order, now)
  const isActive = isActiveStatus(status)
  const steps = getTrackingSteps(status)
  const hasCourier = Boolean(order.courierName) && status !== 'preparing'
  const progress = deliveryProgress(order, now)

  const handleReorder = () => {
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
        maxWidth: 1040,
        mx: 'auto',
        px: { xs: 4, md: 6 },
        pt: { xs: 3, md: 5 },
        pb: 10,
      }}>
      <Box
        component={Link}
        to='/orders'
        sx={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 1,
          mb: 3,
          color: 'text.secondary',
          fontSize: 14,
          textDecoration: 'none',
          '&:hover': { color: 'text.primary' },
        }}>
        <ArrowBackIcon aria-hidden='true' sx={{ fontSize: 18 }} />
        All orders
      </Box>

      <Box
        sx={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          gap: 2,
          mb: 1,
        }}>
        <Typography variant='body2' color='text.secondary'>
          Order {formatOrderNumber(order.id)} · {order.restaurantName}
        </Typography>
        <StatusBadge {...ORDER_STATUS_META[status]} />
      </Box>
      {/* 残り時間が変わったら読み上げる。分単位でしか変わらないので煩くならない */}
      <Typography
        component='h1'
        aria-live='polite'
        sx={{
          fontSize: { xs: 28, md: 36 },
          fontWeight: 700,
          letterSpacing: '-0.02em',
          lineHeight: 1.2,
        }}>
        {headlineFor(order, status, now)}
      </Typography>
      <Typography color='text.secondary' sx={{ mt: 1, mb: 4 }}>
        {sublineFor(order, status)}
      </Typography>

      {/* 届くまでの道のり。情報の正本は h1 と Progress の工程で、図はその補い。
          WebGL は tier が medium 以上・画面内・idle のときだけ DS が遅延で読み、
          それ以外（低性能端末・読み込み前・失敗）は SVG と CSS の遠近で描く */}
      <JourneyScene
        carrier='scooter'
        size='hero'
        intro
        stepMs={JOURNEY_STEP_MS}
        allowWebGL
        viewId={`kaze-eats-journey-${order.id}`}
        progress={progress}
        stage={JOURNEY_STAGE[status]}
        originLabel={order.restaurantName}
        destinationLabel={shortAddress(order.deliveryAddress)}
        originCaption='Restaurant'
        destinationCaption='Deliver to'
        title='Delivery route'
        titleComponent='h2'
        ariaLabel={journeyLabelFor(order, status, progress)}
        sx={{ mb: 6 }}
      />

      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: {
            xs: 'minmax(0, 1fr)',
            md: 'minmax(0, 1fr) 360px',
          },
          gap: { xs: 4, md: 8 },
          alignItems: 'start',
        }}>
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          {steps.length > 0 && (
            <Section title={isActive ? 'Progress' : 'Timeline'}>
              <TrackingSteps steps={steps} />
            </Section>
          )}

          {hasCourier && order.courierName && (
            <Section title='Your courier'>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 3 }}>
                <UserAvatar name={order.courierName} size='medium' />
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Typography sx={{ fontSize: 15, fontWeight: 700 }}>
                    {order.courierName}
                  </Typography>
                  <Typography variant='body2' color='text.secondary'>
                    {isActive
                      ? 'Delivering by scooter'
                      : 'Delivered your order'}
                  </Typography>
                </Box>
                {isActive && (
                  <Button
                    variant='outline'
                    size='sm'
                    onClick={() =>
                      toast.info('Calling is not available in this demo')
                    }>
                    Call
                  </Button>
                )}
              </Box>
            </Section>
          )}

          <Section title='Delivery details'>
            <Box
              component='dl'
              sx={{ m: 0, display: 'flex', flexDirection: 'column', gap: 2 }}>
              <DetailRow label='Address' value={order.deliveryAddress} />
              <DetailRow
                label='Drop-off'
                value={DROP_OFF_LABEL[order.dropOff]}
              />
              {order.note && <DetailRow label='Note' value={order.note} />}
              <DetailRow
                label='Ordered'
                value={formatOrderDateTime(new Date(order.placedAt), now)}
              />
              <DetailRow label='Payment' value={order.paymentLabel} />
            </Box>
          </Section>
        </Box>

        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <Section title='Receipt'>
            <Box
              component='ul'
              sx={{
                listStyle: 'none',
                p: 0,
                m: 0,
                mb: 4,
                display: 'flex',
                flexDirection: 'column',
                gap: 2,
              }}>
              {order.items.map((item) => (
                <Box
                  component='li'
                  key={item.id}
                  sx={{ display: 'flex', gap: 3, fontSize: 14 }}>
                  <Box
                    component='span'
                    sx={{
                      color: 'text.secondary',
                      minWidth: 24,
                      fontVariantNumeric: 'tabular-nums',
                    }}>
                    {item.quantity} ×
                  </Box>
                  <Box component='span' sx={{ flex: 1 }}>
                    {item.name}
                  </Box>
                  <Box
                    component='span'
                    sx={{ fontVariantNumeric: 'tabular-nums' }}>
                    {formatPrice(item.price * item.quantity)}
                  </Box>
                </Box>
              ))}
            </Box>
            <PriceBreakdown
              subtotal={order.subtotal}
              deliveryFee={order.deliveryFee}
              serviceFee={order.serviceFee}
              tip={order.tip}
              total={status === 'cancelled' ? 0 : order.total}
              totalLabel={status === 'cancelled' ? 'Charged' : 'Total'}
            />
          </Section>

          {!isActive && (
            <Button className='w-full' size='lg' onClick={handleReorder}>
              Reorder
            </Button>
          )}
          <Button
            className='w-full'
            variant='outline'
            onClick={() =>
              toast.info('Support chat is not available in this demo')
            }>
            Get help with this order
          </Button>
        </Box>
      </Box>
    </Box>
  )
}
