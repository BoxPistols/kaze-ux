import { Box, Divider, Typography } from '@mui/material'
import { useNavigate } from 'react-router-dom'

import { Button } from '@/components/ui/Button'

import { QuantityStepper } from './QuantityStepper'

import { selectSubtotal, useCartStore } from '~/data/cart'
import { formatPrice } from '~/utils/format'
import { calcTotals } from '~/utils/pricing'

/**
 * 店舗ページの横に出し続けるカート（デスクトップのみ）。
 *
 * メニューを選びながら中身と小計を確かめられる。モバイルでは幅が
 * 足りないので、同じ役を画面下の CartBar が担う
 */
export const CartPanel = () => {
  const navigate = useNavigate()
  const items = useCartStore((s) => s.items)
  const restaurant = useCartStore((s) => s.restaurant)
  const updateQuantity = useCartStore((s) => s.updateQuantity)
  const subtotal = useCartStore(selectSubtotal)

  const totals = calcTotals({
    subtotal,
    baseDeliveryFee: restaurant?.deliveryFee ?? 0,
    minOrder: restaurant?.minOrder ?? 0,
  })

  return (
    <Box
      component='aside'
      aria-label='Your order'
      sx={{
        border: '1px solid',
        borderColor: 'divider',
        borderRadius: 2,
        p: 5,
      }}>
      <Typography component='h2' sx={{ fontSize: 18, fontWeight: 700 }}>
        Your order
      </Typography>
      {items.length === 0 || !restaurant ? (
        <Typography variant='body2' color='text.secondary' sx={{ mt: 2 }}>
          Your cart is empty. Add items from the menu to start an order.
        </Typography>
      ) : (
        <>
          <Typography variant='body2' color='text.secondary' sx={{ mb: 3 }}>
            {restaurant.name}
          </Typography>
          <Box
            component='ul'
            sx={{
              listStyle: 'none',
              p: 0,
              m: 0,
              display: 'flex',
              flexDirection: 'column',
              gap: 3,
            }}>
            {items.map((item) => (
              <Box
                component='li'
                key={item.id}
                sx={{ display: 'flex', alignItems: 'center', gap: 3 }}>
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Typography variant='body2' sx={{ fontWeight: 700 }}>
                    {item.name}
                  </Typography>
                  <Typography
                    variant='body2'
                    color='text.secondary'
                    sx={{ fontVariantNumeric: 'tabular-nums' }}>
                    {formatPrice(item.price * item.quantity)}
                  </Typography>
                </Box>
                <QuantityStepper
                  name={item.name}
                  quantity={item.quantity}
                  onChange={(q) => updateQuantity(item.id, q)}
                />
              </Box>
            ))}
          </Box>
          <Divider sx={{ my: 4 }} />
          <Box
            sx={{
              display: 'flex',
              justifyContent: 'space-between',
              mb: 1,
            }}>
            <Typography sx={{ fontWeight: 700 }}>Subtotal</Typography>
            <Typography
              sx={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
              {formatPrice(subtotal)}
            </Typography>
          </Box>
          <Typography variant='body2' color='text.secondary' sx={{ mb: 4 }}>
            {totals.minOrderShortfall > 0
              ? `Add ${formatPrice(totals.minOrderShortfall)} more to reach the ${formatPrice(restaurant.minOrder)} minimum.`
              : totals.freeDelivery
                ? 'Free delivery applied.'
                : `Add ${formatPrice(totals.freeDeliveryShortfall)} more for free delivery.`}
          </Typography>
          <Button
            className='w-full'
            size='lg'
            onClick={() => navigate('/cart')}>
            Go to checkout
          </Button>
        </>
      )}
    </Box>
  )
}
