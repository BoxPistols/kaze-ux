import MuiTooltip, { type TooltipProps } from '@mui/material/Tooltip'
import { mergeSlotProps } from '@mui/material/utils'

import type { Theme } from '@mui/material/styles'

/**
 * 短い補足を出すツールチップ。矢印は既定で付ける。
 *
 * className と sx は、MUI のままだと children 側に渡る。
 * この部品では吹き出し側の見た目を変える口として扱う
 */
export const CustomTooltip = ({
  arrow = true,
  className,
  sx,
  slotProps,
  componentsProps,
  ...props
}: TooltipProps) => {
  // slotProps を渡すと MUI は componentsProps を見なくなるので、ここで引き継ぐ
  const slots = { ...componentsProps, ...slotProps }

  return (
    <MuiTooltip
      {...props}
      arrow={arrow}
      slotProps={{
        ...slots,
        popper: mergeSlotProps(slots.popper, {
          className,
          // 値の無い sx を渡すと、PopperProps の sx が消える
          ...(sx && { sx }),
        }),
        tooltip: mergeSlotProps(slots.tooltip, {
          sx: {
            bgcolor: 'grey.700',
            color: ({ palette }: Theme) =>
              palette.getContrastText(palette.grey[700]),
            p: '8px',
          },
        }),
        arrow: mergeSlotProps(slots.arrow, { sx: { color: 'grey.700' } }),
      }}
    />
  )
}
