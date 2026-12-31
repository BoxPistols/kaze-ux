import { Close } from '@mui/icons-material'
import { Box, IconButton, Typography } from '@mui/material'
import { Link } from 'react-router-dom'

import { KazeLogo } from '@/components/ui/logo'
import { useDsMessages } from '@/locale'
import { motionOf } from '@/themes/motion'

interface SidebarHeaderProps {
  /** 広げているか。畳んでいる間は名前を隠す */
  isOpen: boolean
  /** 名前を押して移動するときに呼ばれる */
  onClose: () => void
  /** 渡すと、畳むボタンを出す */
  onToggle?: () => void
  /** ロゴの横に出す名前 */
  appName: string
  /** 名前を押したときの行き先 */
  defaultUrl: string
  /** 名前の文字色 */
  titleColor?: string
  /** 名前の下地の色 */
  titleBackgroundColor?: string
}

/**
 * 上端に置くロゴ
 *
 * レギュレーションは src/components/ui/logo に集約している。
 * ここは後方互換のための薄いラッパー。
 */
export const Logo = ({ size = 24 }: { size?: number }) => (
  <KazeLogo size={size} title='Kaze' />
)

export const SidebarHeader = ({
  isOpen,
  onClose,
  onToggle,
  appName,
  defaultUrl,
  titleColor,
  titleBackgroundColor,
}: SidebarHeaderProps) => {
  const { layout } = useDsMessages()
  return (
    <Box
      sx={{
        p: isOpen ? 2 : 1,
        pr: isOpen ? 1 : 0,
        borderBottom: 1,
        borderColor: 'divider',
        display: 'flex',
        alignItems: 'center',
        justifyContent: isOpen ? 'space-between' : 'center',
        minHeight: 56,
        position: 'relative',
        backgroundColor: titleBackgroundColor,
      }}>
      {/* 展開時のロゴとタイトル表示 */}
      {isOpen ? (
        <>
          <Link
            to={defaultUrl}
            onClick={onClose}
            style={{
              display: 'flex',
              alignItems: 'center',
              textDecoration: 'none',
              gap: '8px',
              color: 'inherit',
              cursor: 'pointer',
            }}>
            <Logo size={24} />
            <Typography
              variant='body1'
              // h1 は各ページの見出しのもの。ここで h1 にすると 1 ページに 2 つになる
              component='span'
              sx={{
                color: titleColor,
                fontWeight: 'bold',
                fontSize: '12px',
                whiteSpace: 'nowrap',
                '&:hover': {
                  opacity: 0.8,
                },
                transition: motionOf(['opacity'], 'short'),
              }}>
              {appName}
            </Typography>
          </Link>

          {/* 閉じるボタン（展開時のみ表示） */}
          {onToggle && (
            <IconButton
              size='small'
              onClick={onToggle}
              aria-label={layout.closeSidebar}
              sx={{
                color: 'text.secondary',
                '&:hover': {
                  backgroundColor: 'action.hover',
                },
              }}>
              <Close fontSize='small' />
            </IconButton>
          )}
        </>
      ) : (
        /* 折りたたみ時のロゴのみ表示 */
        <Link
          to={defaultUrl}
          onClick={onClose}
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            textDecoration: 'none',
            color: 'inherit',
            cursor: 'pointer',
          }}>
          <Box
            sx={{
              '&:hover': {
                opacity: 0.8,
              },
              transition: motionOf(['opacity'], 'short'),
            }}>
            <Logo size={24} />
          </Box>
        </Link>
      )}
    </Box>
  )
}
