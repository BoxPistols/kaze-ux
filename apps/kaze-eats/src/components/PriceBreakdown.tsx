import { Box, Divider, Typography } from '@mui/material'

import { formatPrice } from '~/utils/format'

export interface PriceBreakdownProps {
  subtotal: number
  deliveryFee: number
  serviceFee: number
  tip: number
  total: number
  /** 合計行の見出し。支払い前は Total、支払い後は Paid など */
  totalLabel?: string
}

const Row = ({ label, value }: { label: string; value: string }) => (
  <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 4 }}>
    <Typography variant='body2' color='text.secondary'>
      {label}
    </Typography>
    <Typography variant='body2' sx={{ fontVariantNumeric: 'tabular-nums' }}>
      {value}
    </Typography>
  </Box>
)

/**
 * 金額の内訳。カート・チェックアウト・レシートで同じ並びにする
 */
export const PriceBreakdown = ({
  subtotal,
  deliveryFee,
  serviceFee,
  tip,
  total,
  totalLabel = 'Total',
}: PriceBreakdownProps) => (
  <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
    <Row label='Subtotal' value={formatPrice(subtotal)} />
    <Row
      label='Delivery fee'
      value={deliveryFee === 0 ? 'Free' : formatPrice(deliveryFee)}
    />
    <Row label='Service fee' value={formatPrice(serviceFee)} />
    {tip > 0 && <Row label='Courier tip' value={formatPrice(tip)} />}
    <Divider sx={{ my: 1 }} />
    <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 4 }}>
      <Typography sx={{ fontWeight: 700 }}>{totalLabel}</Typography>
      <Typography sx={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
        {formatPrice(total)}
      </Typography>
    </Box>
  </Box>
)
