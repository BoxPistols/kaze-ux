import { Box, Typography } from '@mui/material'
import type { ReactNode } from 'react'

export interface SectionProps {
  title: string
  /** 見出しの右に置く補助操作（リンクなど） */
  action?: ReactNode
  children: ReactNode
}

/**
 * 見出し付きの枠。チェックアウト・追跡・アカウントの区切りに使う
 */
export const Section = ({ title, action, children }: SectionProps) => (
  <Box
    component='section'
    sx={{
      border: '1px solid',
      borderColor: 'divider',
      borderRadius: 2,
      p: { xs: 4, md: 5 },
    }}>
    <Box
      sx={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 2,
        mb: 4,
      }}>
      <Typography component='h2' sx={{ fontSize: 17, fontWeight: 700 }}>
        {title}
      </Typography>
      {action}
    </Box>
    {children}
  </Box>
)

/** 文中に置くテキストリンクの見た目 */
export const TEXT_LINK_SX = {
  // 文字の高さしか押せなかったので、見た目を変えずに押せる高さを確保する
  display: 'inline-block',
  py: '8px',
  my: '-8px',
  color: 'primary.textContrast',
  fontSize: 14,
  fontWeight: 700,
  textDecoration: 'none',
  '&:hover': { textDecoration: 'underline' },
} as const
