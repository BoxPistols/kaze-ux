/**
 * 車両の絵。バンとトラックを形で見分けられるよう、名前の先頭に置く
 */
import { Box } from '@mui/material'

import { ICON_SIZE } from '@/components/ui/icon'

import { vehicleIcon } from '~/utils/iconMeta'

export const VehicleTile = ({ vehicle }: { vehicle: string }) => {
  const Icon = vehicleIcon(vehicle)
  return (
    <Box
      component='span'
      aria-hidden='true'
      sx={{
        width: 36,
        height: 36,
        borderRadius: 2,
        flexShrink: 0,
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        bgcolor: 'action.hover',
        color: 'text.secondary',
      }}>
      <Icon sx={{ fontSize: ICON_SIZE.control }} />
    </Box>
  )
}
