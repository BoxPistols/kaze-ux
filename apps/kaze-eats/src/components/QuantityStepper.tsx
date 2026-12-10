import AddIcon from '@mui/icons-material/Add'
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline'
import RemoveIcon from '@mui/icons-material/Remove'
import { Box, Typography } from '@mui/material'

import { IconButton } from '@/components/ui/icon-button'

export interface QuantityStepperProps {
  /** 読み上げに使う品名 */
  name: string
  quantity: number
  onChange: (quantity: number) => void
}

/**
 * 数量の増減。
 *
 * 1 のときの「減らす」は削除になるので、アイコンをごみ箱に替えて
 * 押す前に結果が分かるようにする
 */
export const QuantityStepper = ({
  name,
  quantity,
  onChange,
}: QuantityStepperProps) => {
  const removes = quantity <= 1
  return (
    <Box
      role='group'
      aria-label={`${name} quantity`}
      sx={{
        display: 'inline-flex',
        alignItems: 'center',
        border: '1px solid',
        borderColor: 'divider',
        borderRadius: 999,
        flexShrink: 0,
      }}>
      <IconButton
        size='small'
        onClick={() => onChange(quantity - 1)}
        aria-label={removes ? `Remove ${name}` : `Decrease ${name}`}>
        {removes ? (
          <DeleteOutlineIcon fontSize='small' />
        ) : (
          <RemoveIcon fontSize='small' />
        )}
      </IconButton>
      <Typography
        component='span'
        aria-live='polite'
        sx={{
          minWidth: 24,
          textAlign: 'center',
          fontSize: 14,
          fontWeight: 700,
          fontVariantNumeric: 'tabular-nums',
        }}>
        {quantity}
      </Typography>
      <IconButton
        size='small'
        onClick={() => onChange(quantity + 1)}
        aria-label={`Increase ${name}`}>
        <AddIcon fontSize='small' />
      </IconButton>
    </Box>
  )
}
