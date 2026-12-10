import { Box, Typography } from '@mui/material'
import type { ReactNode } from 'react'

import type { SxProps, Theme } from '@mui/material/styles'

export interface PageHeaderProps {
  /** ページタイトル */
  title: string
  /** サブタイトル（オプション） */
  subtitle?: string
  /** 追加コンテンツ（フィルタなど）。見出しの下に置く */
  children?: ReactNode
  /**
   * その画面の主操作（「新規作成」など）。見出しと同じ行の右端に置く。
   * 幅が足りなければ見出しの下へ折り返す。
   *
   * children に入れると見出し・説明・ボタンが縦に積まれ、主操作が
   * 説明文の下に埋もれる。操作は actions、絞り込みは children と分ける
   */
  actions?: ReactNode
  /** カスタムスタイル */
  sx?: SxProps<Theme>
}

/**
 * ページヘッダーコンポーネント
 * 見出しとサブタイトルを含む汎用的なページヘッダー
 */
export const PageHeader = ({
  title,
  subtitle,
  children,
  actions,
  sx = {},
}: PageHeaderProps) => {
  const heading = (
    <>
      <Typography
        variant='xxl'
        component='h1'
        sx={{
          fontWeight: 'bold',
          mb: subtitle ? 1 : 0,
        }}>
        {title}
      </Typography>
      {subtitle && (
        <Typography
          variant='body1'
          color='text.secondary'
          sx={{ mb: actions ? 0 : 2 }}>
          {subtitle}
        </Typography>
      )}
    </>
  )

  return (
    <Box sx={{ mb: 6, ...sx }}>
      {actions ? (
        <Box
          sx={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'flex-end',
            justifyContent: 'space-between',
            columnGap: 4,
            rowGap: 3,
            mb: children ? 4 : 0,
          }}>
          <Box sx={{ minWidth: 0 }}>{heading}</Box>
          <Box
            sx={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              gap: 2,
            }}>
            {actions}
          </Box>
        </Box>
      ) : (
        heading
      )}
      {children}
    </Box>
  )
}
