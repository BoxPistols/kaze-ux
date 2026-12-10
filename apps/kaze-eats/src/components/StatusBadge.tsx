import { Box } from '@mui/material'

import type { StatusMeta, Tone } from '~/utils/orderStatus'

// 面と文字は対で決める。lighter は淡い面、textContrast はその面の上で
// 4.5:1 を満たすようテーマ側で補正済みの前景色
const TONE_SX: Record<Tone, { bgcolor: string; color: string }> = {
  success: { bgcolor: 'success.lighter', color: 'success.textContrast' },
  warning: { bgcolor: 'warning.lighter', color: 'warning.textContrast' },
  error: { bgcolor: 'error.lighter', color: 'error.textContrast' },
  info: { bgcolor: 'info.lighter', color: 'info.textContrast' },
  neutral: { bgcolor: 'action.hover', color: 'text.secondary' },
}

/**
 * 注文の状態を示す小片。色だけに頼らず、必ず表示名を添える
 */
export const StatusBadge = ({ label, tone }: StatusMeta) => (
  <Box
    component='span'
    sx={{
      ...TONE_SX[tone],
      display: 'inline-flex',
      alignItems: 'center',
      gap: 1.5,
      px: 2,
      py: 0.5,
      borderRadius: 1,
      fontSize: 12,
      fontWeight: 700,
      lineHeight: 1.5,
      whiteSpace: 'nowrap',
    }}>
    <Box
      component='span'
      aria-hidden='true'
      sx={{
        width: 6,
        height: 6,
        borderRadius: '50%',
        bgcolor: 'currentColor',
        flexShrink: 0,
      }}
    />
    {label}
  </Box>
)
