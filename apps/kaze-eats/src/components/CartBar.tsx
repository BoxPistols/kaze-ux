import { Box } from '@mui/material'
import { Link } from 'react-router-dom'

import { selectItemCount, selectSubtotal, useCartStore } from '~/data/cart'
import { BOTTOM_NAV_HEIGHT } from '~/theme/layout'
import { formatPrice, pluralize } from '~/utils/format'

/**
 * カートに品があるあいだ、画面下に出し続けるバー（モバイルのみ）。
 *
 * 品を足すたびにカート画面へ移らずに選び続けられ、いつでも
 * 点数と小計が見える。デスクトップはヘッダーのカートボタンが同じ役を担う
 */
export const CartBar = () => {
  const count = useCartStore(selectItemCount)
  const subtotal = useCartStore(selectSubtotal)
  const restaurantName = useCartStore((s) => s.restaurant?.name)

  if (count === 0) return null

  return (
    <Box
      sx={{
        display: { xs: 'block', md: 'none' },
        position: 'fixed',
        left: 0,
        right: 0,
        bottom: `calc(${BOTTOM_NAV_HEIGHT}px + env(safe-area-inset-bottom))`,
        zIndex: 1100,
        px: 3,
        pb: 3,
        // バーの外側は下の内容を触れるようにする
        pointerEvents: 'none',
      }}>
      <Box
        component={Link}
        to='/cart'
        aria-label={`View cart, ${pluralize(count, 'item')}, ${formatPrice(subtotal)}`}
        sx={{
          pointerEvents: 'auto',
          display: 'flex',
          alignItems: 'center',
          gap: 3,
          minHeight: 52,
          px: 4,
          borderRadius: 2,
          bgcolor: 'primary.main',
          color: 'primary.contrastText',
          textDecoration: 'none',
          boxShadow: 4,
          '&:focus-visible': {
            outline: '2px solid',
            outlineColor: 'text.primary',
            outlineOffset: 2,
          },
        }}>
        <Box
          component='span'
          sx={{
            minWidth: 24,
            height: 24,
            px: 1.5,
            borderRadius: 999,
            bgcolor: 'primary.contrastText',
            color: 'primary.main',
            fontSize: 13,
            fontWeight: 700,
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontVariantNumeric: 'tabular-nums',
          }}>
          {count}
        </Box>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Box sx={{ fontSize: 15, fontWeight: 700, lineHeight: 1.3 }}>
            View cart
          </Box>
          {restaurantName && (
            <Box
              sx={{
                fontSize: 12,
                lineHeight: 1.3,
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}>
              {restaurantName}
            </Box>
          )}
        </Box>
        <Box
          component='span'
          sx={{
            fontSize: 15,
            fontWeight: 700,
            fontVariantNumeric: 'tabular-nums',
          }}>
          {formatPrice(subtotal)}
        </Box>
      </Box>
    </Box>
  )
}
