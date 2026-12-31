import { useMediaQuery } from '@mui/material'
import { useTheme } from '@mui/material/styles'

import { SIDEBAR_WIDTH } from './constants'

/** 常設のサイドバーの幅（px）。画面の広さと開閉だけで決まる */
export const useSidebarWidth = (isOpen: boolean): number => {
  const theme = useTheme()
  const isDesktop = useMediaQuery(theme.breakpoints.up('xl'), {
    // サーバーでは画面幅が分からないので、広い画面とみなす
    defaultMatches: true,
  })
  const widths = isDesktop ? SIDEBAR_WIDTH.desktop : SIDEBAR_WIDTH.laptop
  return isOpen ? widths.open : widths.closed
}
