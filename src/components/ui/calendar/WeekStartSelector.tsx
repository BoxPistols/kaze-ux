// src/components/ui/calendar/WeekStartSelector.tsx
import CalendarTodayIcon from '@mui/icons-material/CalendarToday'
import {
  Box,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
  type SxProps,
  type Theme,
} from '@mui/material'

import {
  useCalendarSettings,
  WEEK_START_OPTIONS,
  type WeekStart,
} from '@/hooks'
import { useDsMessages } from '@/locale'

export interface WeekStartSelectorProps {
  /** コンパクト表示（ラベルなし） */
  compact?: boolean
  /** カスタムスタイル */
  sx?: SxProps<Theme>
  /** ラベルテキスト */
  label?: string
  /** 説明テキスト */
  description?: string
}

/**
 * 週開始曜日を選択するコンポーネント
 * 日曜/月曜/土曜から選択可能
 */
export const WeekStartSelector = ({
  compact = false,
  sx,
  label: labelProp,
  description: descriptionProp,
}: WeekStartSelectorProps) => {
  const { calendar } = useDsMessages()
  const label = labelProp ?? calendar.weekStartLabel
  const description = descriptionProp ?? calendar.weekStartDescription
  const { settings, setWeekStart } = useCalendarSettings()

  const handleChange = (
    _event: React.MouseEvent<HTMLElement>,
    newValue: WeekStart | null
  ) => {
    if (newValue !== null) {
      setWeekStart(newValue)
    }
  }

  if (compact) {
    return (
      <Box sx={sx}>
        <ToggleButtonGroup
          value={settings.weekStart}
          exclusive
          onChange={handleChange}
          aria-label={calendar.weekStartSelector}
          size='small'>
          {WEEK_START_OPTIONS.map((option) => (
            <ToggleButton
              key={option.value}
              value={option.value}
              aria-label={calendar.weekdays[option.value]}>
              {calendar.weekdaysShort[option.value]}
            </ToggleButton>
          ))}
        </ToggleButtonGroup>
      </Box>
    )
  }

  return (
    <Box sx={sx}>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
        <CalendarTodayIcon sx={{ fontSize: 20, color: 'text.secondary' }} />
        <Typography variant='subtitle2' fontWeight={700}>
          {label}
        </Typography>
      </Box>
      {description && (
        <Typography variant='body2' color='text.secondary' sx={{ mb: 2 }}>
          {description}
        </Typography>
      )}
      <ToggleButtonGroup
        value={settings.weekStart}
        exclusive
        onChange={handleChange}
        aria-label={calendar.weekStartSelector}>
        {WEEK_START_OPTIONS.map((option) => (
          <ToggleButton
            key={option.value}
            value={option.value}
            aria-label={calendar.weekdays[option.value]}>
            {calendar.weekdays[option.value]}
          </ToggleButton>
        ))}
      </ToggleButtonGroup>
    </Box>
  )
}
