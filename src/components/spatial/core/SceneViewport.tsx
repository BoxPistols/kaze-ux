import { Box, useTheme, type SxProps, type Theme } from '@mui/material'
import { useId, useRef, type ReactNode } from 'react'

import { useDsMessages } from '@/locale/DsLocaleProvider'
import { focusRing, focusRingColor } from '@/themes/focus'
import type { SpatialNavigation, SpatialViewApi } from '@/types/spatial'

import { GestureHint } from './GestureHint'
import { useCooperativeGestures } from './hooks/useCooperativeGestures'
import {
  useSpatialKeyboard,
  type SpatialEscapeHandlers,
} from './hooks/useSpatialKeyboard'
import { useSpatialReducedMotion } from './hooks/useSpatialReducedMotion'
import { SceneAnnouncer } from './SceneAnnouncer'
import { visuallyHiddenSx } from './visuallyHidden'

export interface SceneViewportProps {
  /** 領域の名前（aria-label）。何の図かを短く */
  label: string
  /** 地図か立体か（aria-roledescription） */
  kind?: 'map' | 'scene'
  navigation: SpatialNavigation
  api?: SpatialViewApi | null
  /**
   * ページに埋め込んでいるか。埋め込みでは修飾キーの無いホイールと
   * 1 本指をページへ譲る（全画面の Dialog の中では false）
   */
  embedded?: boolean
  /** 協調ジェスチャーの案内を出すか（MapLibre が自分で出すなら false） */
  gestureHint?: boolean
  /** Ctrl / ⌘ + ホイールの拡大を受け持つ（runtime が自分で受けるなら省く） */
  onZoom?: (steps: number, point: { x: number; y: number }) => void
  /** 表示している対象の数（読み上げの要約に入れる） */
  count: number
  /** すぐに読み上げる文（選択の変化など） */
  message?: string | null
  /** ] / [ / Enter の操作 */
  onNext?: () => void
  onPrev?: () => void
  onSelect?: () => void
  onFrame?: () => void
  /** Esc の段 */
  escape?: SpatialEscapeHandlers
  /** 追加で説明する要素の id（要約など） */
  describedBy?: string
  children: ReactNode
  sx?: SxProps<Theme>
}

/**
 * 立体・地図の操作領域。Tab で 1 回だけ止まり、フォーカスがある間だけ
 * キー操作が効く。キー操作の説明を aria-describedby で伝え、
 * 視点の要約を動き終わりに 1 回だけ読み上げる。
 */
export const SceneViewport = ({
  label,
  kind = 'scene',
  navigation,
  api,
  embedded = true,
  gestureHint = true,
  onZoom,
  count,
  message,
  onNext,
  onPrev,
  onSelect,
  onFrame,
  escape,
  describedBy,
  children,
  sx,
}: SceneViewportProps) => {
  const t = useDsMessages().spatial
  const theme = useTheme()
  const ref = useRef<HTMLDivElement>(null)
  const hintId = useId()
  const reducedMotion = useSpatialReducedMotion()
  const { onKeyDown } = useSpatialKeyboard(api, navigation, {
    onNext,
    onPrev,
    onSelect,
    onFrame,
    escape,
  })
  const { hint } = useCooperativeGestures(ref, {
    embedded,
    onZoom,
    enabled: gestureHint || onZoom !== undefined,
  })
  const ring = focusRingColor(
    theme.palette.primary.main,
    theme.palette.background
  )

  return (
    <Box
      ref={ref}
      role='group'
      tabIndex={0}
      aria-roledescription={t.roleDescription[kind]}
      aria-label={label}
      aria-describedby={[hintId, describedBy].filter(Boolean).join(' ')}
      onKeyDown={onKeyDown}
      data-embedded={embedded ? 'true' : 'false'}
      sx={[
        {
          position: 'relative',
          outline: 'none',
          // 埋め込みでは縦のスクロールをページに残す
          touchAction: embedded ? 'pan-x pan-y' : 'none',
          '&:focus-visible': focusRing(ring),
        },
        ...(Array.isArray(sx) ? sx : sx ? [sx] : []),
      ]}>
      <Box component='span' id={hintId} sx={visuallyHiddenSx}>
        {t.hint.keyboardJoin(
          [
            navigation === 'map' ? t.hint.keyboardMap : t.hint.keyboardOrbit,
            // ] / [ と Enter は、選べる操作領域でだけ案内する
            onNext || onPrev ? t.hint.keyboardSelect : null,
            api ? t.hint.keyboardView : null,
          ].filter((part): part is string => part !== null)
        )}
      </Box>
      {children}
      {gestureHint && <GestureHint kind={hint} reducedMotion={reducedMotion} />}
      <SceneAnnouncer api={api} count={count} message={message} />
    </Box>
  )
}
