import { Box, ToggleButtonGroup as MuiToggleButtonGroup } from '@mui/material'
import { useId } from 'react'

import { ToggleButton } from '@/components/ui/toggle-button'
import { useDsMessages } from '@/locale/DsLocaleProvider'
import type { ViewMode } from '@/types/spatial'

export interface ViewModeToggleProps {
  value: ViewMode
  onChange: (mode: ViewMode) => void
  /** 並べる表示。既定は平面・立体・表 */
  modes?: readonly ViewMode[]
  /**
   * 立体を選べない理由（messages.spatial.status の文）。
   * 渡すと立体は aria-disabled になり、理由を横に出す
   */
  unavailableReason?: string | null
  /** 立体にホバー・フォーカスしたとき（three を先読みする） */
  onIntent?: () => void
  size?: 'small' | 'medium'
}

const DEFAULT_MODES: readonly ViewMode[] = ['flat', 'spatial', 'table']

/**
 * 表示の切り替え（平面 / 立体 / 表）。既定は平面。
 *
 * 立体を選べないときも項目は消さずに aria-disabled にし、理由を出す
 * （消すと「この画面には立体が無い」のか「この端末では使えない」のかが
 * 分からない）。立体にホバー・フォーカスした時点で onIntent を呼び、
 * 押す前に runtime の読み込みを始める。
 */
export const ViewModeToggle = ({
  value,
  onChange,
  modes = DEFAULT_MODES,
  unavailableReason,
  onIntent,
  size = 'small',
}: ViewModeToggleProps) => {
  const t = useDsMessages().spatial.viewMode
  const reasonId = useId()
  const spatialDisabled = Boolean(unavailableReason)

  return (
    <Box sx={{ display: 'inline-flex', flexDirection: 'column', gap: 0.5 }}>
      {/* DS の ToggleButtonGroup は options から項目を作り、項目ごとの
          aria-disabled・aria-describedby・onFocus（先読み）を持てないため、
          DS の ToggleButton を MUI の group で束ねる（scripts/ds-equivalents.mjs の例外） */}
      <MuiToggleButtonGroup
        exclusive
        size={size}
        color='primary'
        aria-label={t.label}
        value={value}
        onChange={(_e, next: ViewMode | null) => {
          // 押し直しで null が来る（排他の選択を外させない）
          if (!next || next === value) return
          if (next === 'spatial' && spatialDisabled) return
          onChange(next)
        }}>
        {modes.map((mode) => {
          const disabled = mode === 'spatial' && spatialDisabled
          return (
            <ToggleButton
              key={mode}
              value={mode}
              aria-disabled={disabled || undefined}
              aria-describedby={disabled ? reasonId : undefined}
              onMouseEnter={
                mode === 'spatial' && !disabled ? onIntent : undefined
              }
              onFocus={mode === 'spatial' && !disabled ? onIntent : undefined}
              // DS の ToggleButton は sx をオブジェクトとして重ねる（配列は渡さない）。
              // 選べない項目も文字は読める濃さ（text.secondary）に保つ。理由を横に出すので
              // 押せないことは文で伝わる。text.disabled は 4.5:1 を割る
              sx={
                disabled
                  ? {
                      px: 1.5,
                      color: 'text.secondary',
                      borderStyle: 'dashed',
                      cursor: 'not-allowed',
                    }
                  : { px: 1.5 }
              }>
              {t[mode]}
            </ToggleButton>
          )
        })}
      </MuiToggleButtonGroup>
      {spatialDisabled && (
        <Box
          component='span'
          id={reasonId}
          sx={{ typography: 'caption', color: 'text.secondary' }}>
          {unavailableReason}
        </Box>
      )}
    </Box>
  )
}
