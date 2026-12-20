/**
 * ヘッダーナビゲーション — タブ切替 + 表示設定 + テーマ
 */
import DarkModeIcon from '@mui/icons-material/DarkMode'
import LightModeIcon from '@mui/icons-material/LightMode'
import LocalShippingIcon from '@mui/icons-material/LocalShipping'
import TuneIcon from '@mui/icons-material/Tune'
import { Box, Popover, Typography, useMediaQuery } from '@mui/material'
import { useId, useState } from 'react'

import { SpatialPreferences } from '@/components/spatial/core/SpatialPreferences'
import { AppSwitcher } from '@/components/ui/AppSwitcher'
import { IconButton } from '@/components/ui/icon-button'
import { hookUseTheme } from '@/hooks/useTheme'
import { useDsMessages } from '@/locale/DsLocaleProvider'
import { ensureContrast } from '@/themes/contrast'
import { motionOf } from '@/themes/motion'

import { useSimulation } from '~/data/simulation'
import { LOGI_ORANGE } from '~/theme/colors'

type ViewMode = 'prepare' | 'monitor' | 'complete'
/** ヘッダーの高さ。トーストの位置など、ヘッダーを避ける側もこれを見る */
export const HEADER_HEIGHT = 56

const TABS: { mode: ViewMode; label: string; desc: string }[] = [
  { mode: 'prepare', label: '出荷準備', desc: '荷物・伝票・車両' },
  { mode: 'monitor', label: 'ライブ監視', desc: 'マップ・追跡' },
  { mode: 'complete', label: '配送結果', desc: 'サマリー・履歴' },
]

export const HeaderBar = () => {
  const { mode: themeMode, setMode } = hookUseTheme()
  const isDark = themeMode === 'dark'
  const toggleMode = () => setMode(isDark ? 'light' : 'dark')
  const isMobile = useMediaQuery('(max-width:768px)')

  const viewMode = useSimulation((s) => s.viewMode)
  const setViewMode = useSimulation((s) => s.setViewMode)

  // 表示設定（動き・立体表示の品質）。地図の立体と意匠の両方に効く
  const preferencesLabel = useDsMessages().spatial.preferences.title
  const [preferencesAnchor, setPreferencesAnchor] =
    useState<HTMLElement | null>(null)
  const preferencesId = useId()
  const preferencesOpen = preferencesAnchor !== null

  return (
    <Box
      sx={{
        height: HEADER_HEIGHT,
        display: 'flex',
        alignItems: 'center',
        px: 2,
        borderBottom: '1px solid',
        borderColor: 'divider',
        bgcolor: 'background.paper',
        flexShrink: 0,
      }}>
      {/* ブランド */}
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          gap: 1,
          mr: { xs: 1, md: 3 },
          flexShrink: 0,
        }}>
        <Box
          sx={{
            width: 34,
            height: 34,
            borderRadius: 2,
            bgcolor: LOGI_ORANGE,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}>
          <LocalShippingIcon
            sx={{ color: '#fff', fontSize: 20 }}
            aria-hidden='true'
          />
        </Box>
        {!isMobile && (
          <Typography
            sx={{
              fontWeight: 700,
              fontSize: '16px',
              letterSpacing: '-0.02em',
              color: 'text.primary',
            }}>
            Kaze
            <Box
              component='span'
              sx={{
                // ロゴ文字はヘッダー面 (background.paper) に置かれる前景。
                // ブランドオレンジのままだと暗い面で 4.21:1 と AA を割るため、
                // 実際の面の色を渡して明度だけ補正する
                color: (theme) =>
                  ensureContrast(LOGI_ORANGE, theme.palette.background.paper),
              }}>
              Logistics
            </Box>
          </Typography>
        )}
      </Box>

      {/* タブ */}
      <Box
        component='nav'
        aria-label='メインナビゲーション'
        sx={{
          display: 'flex',
          gap: 0.5,
          flex: 1,
          minWidth: 0,
          alignSelf: 'stretch',
          // 幅が足りないときは折り返さず横に送る（ラベルが 2 行に割れるのを防ぐ）
          overflowX: 'auto',
        }}>
        {TABS.map((tab) => {
          const active = viewMode === tab.mode
          return (
            <Box
              key={tab.mode}
              // 本物の button にする。div + role では Space でページが
              // スクロールし、フォーカスリングも自前で持つ必要がある
              component='button'
              type='button'
              onClick={() => setViewMode(tab.mode)}
              aria-current={active ? 'page' : undefined}
              sx={{
                px: { xs: 1.25, md: 2 },
                py: 0.75,
                border: 0,
                bgcolor: 'transparent',
                font: 'inherit',
                textAlign: 'left',
                whiteSpace: 'nowrap',
                flexShrink: 0,
                cursor: 'pointer',
                color: active ? 'text.primary' : 'text.secondary',
                position: 'relative',
                transition: motionOf(['color'], 'micro'),
                '&:hover': {
                  color: 'text.primary',
                },
                // 下部インジケーター（角丸なしの独立要素）
                '&::after': {
                  content: '""',
                  position: 'absolute',
                  bottom: 0,
                  left: 8,
                  right: 8,
                  height: 2,
                  bgcolor: active ? LOGI_ORANGE : 'transparent',
                  transition: motionOf(['background-color'], 'micro'),
                },
              }}>
              <Typography
                sx={{
                  fontSize: '15px',
                  fontWeight: active ? 700 : 400,
                  lineHeight: 1.3,
                }}>
                {tab.label}
              </Typography>
              {!isMobile && (
                <Typography
                  sx={{
                    fontSize: '13px',
                    // 不透明度で薄めない。text.secondary に重ねて薄めると
                    // 面に対して 4.5:1 を割る
                    color: 'text.secondary',
                    lineHeight: 1.2,
                  }}>
                  {tab.desc}
                </Typography>
              )}
            </Box>
          )
        })}
      </Box>

      {/* 表示設定 */}
      <IconButton
        onClick={(e) => setPreferencesAnchor(e.currentTarget)}
        tooltip={preferencesLabel}
        aria-label={preferencesLabel}
        aria-haspopup='dialog'
        aria-expanded={preferencesOpen}
        aria-controls={preferencesOpen ? preferencesId : undefined}
        size='small'>
        <TuneIcon sx={{ fontSize: 20 }} />
      </IconButton>
      <Popover
        id={preferencesId}
        open={preferencesOpen}
        anchorEl={preferencesAnchor}
        onClose={() => setPreferencesAnchor(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        transformOrigin={{ vertical: 'top', horizontal: 'right' }}
        slotProps={{
          paper: {
            role: 'dialog',
            'aria-label': preferencesLabel,
            sx: { p: 2, mt: 1 },
          },
        }}>
        <SpatialPreferences />
      </Popover>

      {/* テーマ */}
      <IconButton
        onClick={toggleMode}
        tooltip={isDark ? 'ライトモード' : 'ダークモード'}
        size='small'>
        {isDark ? (
          <LightModeIcon sx={{ fontSize: 20 }} />
        ) : (
          <DarkModeIcon sx={{ fontSize: 20 }} />
        )}
      </IconButton>

      {/* アプリ切替 */}
      <AppSwitcher currentApp='logistics' />
    </Box>
  )
}
