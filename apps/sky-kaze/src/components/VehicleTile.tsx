/**
 * 車両の絵。バンとトラックを形で見分けられるよう、名前の先頭に置く
 */
import { Box } from '@mui/material'

import { ICON_SIZE } from '@/components/ui/icon'

import { vehicleIcon } from '~/utils/iconMeta'

interface VehicleTileProps {
  vehicle: string
  /** 地図のマーカーと同じ色の縁。一覧の行と地図上の車両を目で結ぶ */
  accent?: string
}

export const VehicleTile = ({ vehicle, accent }: VehicleTileProps) => {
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
        boxShadow: accent ? `inset 0 0 0 2px ${accent}` : undefined,
      }}>
      <Icon sx={{ fontSize: ICON_SIZE.control }} />
    </Box>
  )
}
