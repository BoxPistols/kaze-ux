import ArrowBackIcon from '@mui/icons-material/ArrowBack'
import { Box, Typography } from '@mui/material'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'

import { CustomSelect } from '@/components/Form/CustomSelect'
import { CustomTextField } from '@/components/Form/CustomTextField'
import { DepthStack } from '@/components/spatial/decor/DepthStack'
import { Button } from '@/components/ui/Button'
import { LoadingButton } from '@/components/ui/button/loadingButton'
import { EmptyState } from '@/components/ui/feedback'
import { toast } from '@/components/ui/toast'
import { ToggleButtonGroup } from '@/components/ui/toggle-button'

import { PriceBreakdown } from '~/components/PriceBreakdown'
import { QuantityStepper } from '~/components/QuantityStepper'
import { Section, TEXT_LINK_SX } from '~/components/Section'
import { paymentMethods, savedAddresses } from '~/data/account'
import { selectSubtotal, useCartStore } from '~/data/cart'
import { useOrderStore, type DropOff } from '~/data/orders'
import { formatDeliveryTime, formatPrice } from '~/utils/format'
import { TIP_OPTIONS, calcTotals } from '~/utils/pricing'
import { maxDeliveryMinutes } from '~/utils/restaurantFilters'

const DROP_OFF_OPTIONS: { value: DropOff; label: string }[] = [
  { value: 'door', label: 'Leave at door' },
  { value: 'meet', label: 'Meet at door' },
]

const TIP_TOGGLE_OPTIONS = TIP_OPTIONS.map((amount) => ({
  value: String(amount),
  label: amount === 0 ? 'No tip' : formatPrice(amount),
}))

const ADDRESS_OPTIONS = savedAddresses.map((a) => ({
  value: a.id,
  label: `${a.label} — ${a.line}`,
}))

const PAYMENT_OPTIONS = paymentMethods.map((p) => ({
  value: p.id,
  label: p.label,
}))

/** 注文確定の見せかけの通信時間 */
const SUBMIT_DELAY_MS = 900

// DS の既定は左右 4px で、文字のボタンには狭い。押しやすい幅に広げる
const TOGGLE_SX = {
  flexWrap: 'wrap',
  '& .MuiToggleButton-root': { px: 4, minHeight: 40 },
} as const

export const CartPage = () => {
  const navigate = useNavigate()
  const items = useCartStore((s) => s.items)
  const restaurant = useCartStore((s) => s.restaurant)
  const updateQuantity = useCartStore((s) => s.updateQuantity)
  const clearCart = useCartStore((s) => s.clearCart)
  const subtotal = useCartStore(selectSubtotal)
  const placeOrder = useOrderStore((s) => s.placeOrder)

  const [addressId, setAddressId] = useState(savedAddresses[0].id)
  const [dropOff, setDropOff] = useState<DropOff>('door')
  const [paymentId, setPaymentId] = useState(paymentMethods[0].id)
  const [tip, setTip] = useState(0)
  const [note, setNote] = useState('')
  const [isOrdering, setIsOrdering] = useState(false)

  if (items.length === 0 || !restaurant) {
    return (
      <Box sx={{ maxWidth: 800, mx: 'auto', px: 4, pt: 6 }}>
        <EmptyState
          // 空の状態は和紙の層の絵で示す（意匠。読み上げない）
          art={<DepthStack scene='empty' size='page' />}
          title='Your cart is empty'
          titleComponent='h1'
          description='Add items from a restaurant to get started.'
          action={
            <Button variant='default' onClick={() => navigate('/')}>
              Browse restaurants
            </Button>
          }
        />
      </Box>
    )
  }

  const totals = calcTotals({
    subtotal,
    baseDeliveryFee: restaurant.deliveryFee,
    minOrder: restaurant.minOrder,
    tip,
  })
  const belowMinimum = totals.minOrderShortfall > 0
  const address = savedAddresses.find((a) => a.id === addressId)
  const payment = paymentMethods.find((p) => p.id === paymentId)

  const handleOrder = () => {
    if (belowMinimum || !address || !payment) return
    setIsOrdering(true)
    setTimeout(() => {
      const order = placeOrder({
        restaurantId: restaurant.id,
        restaurantName: restaurant.name,
        items: items.map(({ id, name, quantity, price }) => ({
          id,
          name,
          quantity,
          price,
        })),
        subtotal: totals.subtotal,
        deliveryFee: totals.deliveryFee,
        serviceFee: totals.serviceFee,
        tip: totals.tip,
        total: totals.total,
        deliveryAddress: address.line,
        dropOff,
        paymentLabel: payment.label,
        note: note.trim() || undefined,
        etaMinutes: maxDeliveryMinutes(restaurant.deliveryTime),
      })
      clearCart()
      toast.success('Order placed')
      navigate(`/orders/${order.id}`, { replace: true })
    }, SUBMIT_DELAY_MS)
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
        to={`/restaurant/${restaurant.id}`}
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
        Back to {restaurant.name}
      </Box>

      <Typography
        component='h1'
        sx={{
          fontSize: { xs: 26, md: 32 },
          fontWeight: 700,
          letterSpacing: '-0.02em',
          lineHeight: 1.2,
        }}>
        Checkout
      </Typography>
      <Typography color='text.secondary' sx={{ mb: 6 }}>
        {restaurant.name} · Arrives in{' '}
        {formatDeliveryTime(restaurant.deliveryTime)}
      </Typography>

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
          <Section title='Delivery'>
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <CustomSelect
                clearable={false}
                label='Deliver to'
                value={addressId}
                onChange={(e) => setAddressId(e.target.value as string)}
                options={ADDRESS_OPTIONS}
                fullWidth
              />
              <Box>
                <Typography
                  id='drop-off-label'
                  variant='body2'
                  sx={{ fontWeight: 700, mb: 2 }}>
                  Drop-off
                </Typography>
                <ToggleButtonGroup
                  aria-labelledby='drop-off-label'
                  options={DROP_OFF_OPTIONS}
                  value={dropOff}
                  exclusive
                  sx={TOGGLE_SX}
                  // 選択中をもう一度押しても未選択にしない
                  onChange={(v) => {
                    if (v === 'door' || v === 'meet') setDropOff(v)
                  }}
                />
              </Box>
              <CustomTextField
                label='Note for the courier'
                value={note}
                onChange={(e) => setNote(e.target.value)}
                fullWidth
                multiline
                minRows={2}
                placeholder='Gate code, landmark, allergies…'
              />
            </Box>
          </Section>

          <Section
            title='Your items'
            action={
              <Box
                component={Link}
                to={`/restaurant/${restaurant.id}`}
                sx={TEXT_LINK_SX}>
                Add more
              </Box>
            }>
            <Box
              component='ul'
              sx={{
                listStyle: 'none',
                p: 0,
                m: 0,
                '& > li + li': {
                  borderTop: '1px solid',
                  borderColor: 'divider',
                },
              }}>
              {items.map((item) => (
                <Box
                  component='li'
                  key={item.id}
                  sx={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 3,
                    py: 3,
                  }}>
                  <Box sx={{ flex: 1, minWidth: 0 }}>
                    <Typography sx={{ fontSize: 15, fontWeight: 700 }}>
                      {item.name}
                    </Typography>
                    <Typography variant='body2' color='text.secondary'>
                      {formatPrice(item.price)} each
                    </Typography>
                  </Box>
                  <QuantityStepper
                    name={item.name}
                    quantity={item.quantity}
                    onChange={(q) => updateQuantity(item.id, q)}
                  />
                  <Typography
                    sx={{
                      minWidth: 72,
                      textAlign: 'right',
                      fontSize: 15,
                      fontWeight: 700,
                      fontVariantNumeric: 'tabular-nums',
                    }}>
                    {formatPrice(item.price * item.quantity)}
                  </Typography>
                </Box>
              ))}
            </Box>
          </Section>

          <Section title='Courier tip'>
            <Typography
              id='tip-label'
              variant='body2'
              color='text.secondary'
              sx={{ mb: 3 }}>
              100% of the tip goes to your courier.
            </Typography>
            <ToggleButtonGroup
              aria-labelledby='tip-label'
              options={TIP_TOGGLE_OPTIONS}
              value={String(tip)}
              exclusive
              sx={TOGGLE_SX}
              onChange={(v) => {
                if (typeof v === 'string') setTip(Number(v))
              }}
            />
          </Section>

          <Section title='Payment'>
            <CustomSelect
              clearable={false}
              label='Pay with'
              value={paymentId}
              onChange={(e) => setPaymentId(e.target.value as string)}
              options={PAYMENT_OPTIONS}
              fullWidth
            />
          </Section>
        </Box>

        <Box sx={{ position: { md: 'sticky' }, top: { md: 88 } }}>
          <Section title='Order summary'>
            <PriceBreakdown {...totals} />
            {/* 注文できない理由と、得になる条件はボタンの直前で伝える */}
            <Typography
              variant='body2'
              role={belowMinimum ? 'alert' : undefined}
              sx={{
                mt: 4,
                mb: 3,
                color: belowMinimum ? 'error.textContrast' : 'text.secondary',
              }}>
              {belowMinimum
                ? `Add ${formatPrice(totals.minOrderShortfall)} more to reach the ${formatPrice(restaurant.minOrder)} minimum order.`
                : totals.freeDelivery
                  ? 'Free delivery applied to this order.'
                  : `Add ${formatPrice(totals.freeDeliveryShortfall)} more for free delivery.`}
            </Typography>
            <LoadingButton
              onClick={handleOrder}
              loading={isOrdering}
              loadingText='Placing order…'
              disabled={belowMinimum}
              fullWidth
              variant='contained'
              size='large'
              sx={{ py: 3, fontWeight: 700 }}>
              Place order · {formatPrice(totals.total)}
            </LoadingButton>
          </Section>
        </Box>
      </Box>
    </Box>
  )
}
