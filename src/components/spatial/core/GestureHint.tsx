import { Box } from '@mui/material'

import { useDsMessages } from '@/locale/DsLocaleProvider'
import { motionOf } from '@/themes/motion'

import type { GestureHintKind } from './hooks/useCooperativeGestures'

export interface GestureHintProps {
  /** 出す案内。null で隠す */
  kind: GestureHintKind | null
  reducedMotion?: boolean
}

/**
 * 協調ジェスチャーの案内（「Ctrl + スクロールで拡大」など）。
 *
 * ページをスクロールしようとした人の邪魔をしないよう、図の上に重ねるだけで
 * 押せず（pointer-events: none）、読み上げもしない（同じ内容はキー操作の
 * 説明として SceneViewport の aria-describedby で伝えている）。
 */
export const GestureHint = ({
  kind,
  reducedMotion = false,
}: GestureHintProps) => {
  const t = useDsMessages().spatial.hint
  return (
    <Box
      aria-hidden='true'
      data-gesture-hint={kind ?? undefined}
      sx={{
        position: 'absolute',
        inset: 0,
        display: 'grid',
        placeItems: 'center',
        pointerEvents: 'none',
        bgcolor: 'action.disabledBackground',
        opacity: kind ? 1 : 0,
        transition: reducedMotion ? 'none' : motionOf(['opacity'], 'short'),
        zIndex: 2,
      }}>
      <Box
        component='p'
        sx={{
          m: 0,
          px: 2,
          py: 1,
          borderRadius: 1,
          bgcolor: 'background.paper',
          color: 'text.primary',
          typography: 'body2',
          boxShadow: 2,
        }}>
        {kind ? t[kind] : ''}
      </Box>
    </Box>
  )
}
