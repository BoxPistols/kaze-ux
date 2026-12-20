/**
 * 初回ロード時のガイダンスオーバーレイ
 * 一度でも再生したら永久に非表示（一時停止で再表示しない）
 *
 * 案内の上に物流の世界観の意匠（DepthStack 'logistics'）を 1 つだけ置く。
 * 意匠は情報を持たない（取り除いても案内の文は変わらない）
 */
import PlayArrowIcon from '@mui/icons-material/PlayArrow'
import { Box, Typography } from '@mui/material'
import { useEffect, useRef } from 'react'

import { DepthStack } from '@/components/spatial/decor/DepthStack'
import { useReducedMotion } from '@/hooks/useReducedMotion'
import { elevation } from '@/themes/elevation'
import { kazeDuration, kazeEasing } from '@/themes/motion'

import { useSimulation } from '~/data/simulation'
import { MONITOR_LAYER, SHORT_LANDSCAPE_QUERY } from '~/utils/panelStyles'

export const WelcomeOverlay = () => {
  const isPlaying = useSimulation((s) => s.isPlaying)
  const hasPlayedRef = useRef(false)
  const reducedMotion = useReducedMotion()

  useEffect(() => {
    if (isPlaying) hasPlayedRef.current = true
  }, [isPlaying])

  // 一度でも再生したら二度と表示しない
  if (hasPlayedRef.current || isPlaying) return null

  return (
    <Box
      sx={{
        position: 'absolute',
        inset: 0,
        zIndex: MONITOR_LAYER.welcome,
        display: 'flex',
        // 画面の中央ではなく、再生バーのすぐ上に置く。中央に置くと、
        // 選んだ車両（地図の中央に来る）を案内が覆ってしまう
        alignItems: 'flex-end',
        justifyContent: 'center',
        pb: { xs: '188px', md: '100px' },
        // 横向きのスマホでは操作バーが 1 段なので、PC と同じ高さでよい
        [`@media ${SHORT_LANDSCAPE_QUERY}`]: { pb: '100px' },
        pointerEvents: 'none',
      }}>
      <Box
        sx={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 1,
          px: 5,
          pt: 2,
          pb: 3,
          mx: 3,
          borderRadius: 3,
          bgcolor: 'background.paper',
          border: 1,
          borderColor: 'divider',
          boxShadow: (theme) => theme.shadows[elevation.overlay],
          // 動きを減らす設定（OS とアプリ内の表示設定）では現れる動きを省く
          animation: reducedMotion
            ? 'none'
            : `fadeIn ${kazeDuration.scene}ms ${kazeEasing.enter}`,
          '@keyframes fadeIn': {
            from: { opacity: 0, transform: 'translateY(8px)' },
            to: { opacity: 1, transform: 'translateY(0)' },
          },
        }}>
        {/* 高さの無い横向きの画面では、地図を残すために意匠を外す */}
        <DepthStack
          scene='logistics'
          size='page'
          sx={{ [`@media ${SHORT_LANDSCAPE_QUERY}`]: { display: 'none' } }}
        />
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
          <PlayArrowIcon
            sx={{ color: 'text.secondary', fontSize: 22 }}
            aria-hidden='true'
          />
          <Typography sx={{ fontSize: 14, fontWeight: 700 }}>
            下の再生ボタンで配送を開始します
          </Typography>
        </Box>
      </Box>
    </Box>
  )
}
