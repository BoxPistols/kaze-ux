// src/components/ui/calendar/calendarControl.tsx
import { ChevronLeft, ChevronRight, Today } from '@mui/icons-material'
import {
  Box,
  Typography,
  IconButton,
  Button,
  ButtonGroup,
  type SxProps,
  type Theme,
} from '@mui/material'

import { useDsMessages } from '@/locale'

export type CalendarViewMode = 'day' | 'week' | 'month'

/** 切り替えの並び。期間の長い順 */
const VIEW_MODES: readonly CalendarViewMode[] = ['month', 'week', 'day']

export interface CalendarControlProps {
  /** 現在の表示モード */
  viewMode: CalendarViewMode
  /** 表示モード変更時のコールバック */
  onViewModeChange: (mode: CalendarViewMode) => void
  /** 日付表示テキスト（例: "2024年1月"） */
  dateHeaderText: string
  /** 前へナビゲート */
  onPrev: () => void
  /** 次へナビゲート */
  onNext: () => void
  /** 今日へ移動 */
  onTodayClick: () => void
  /** カスタムスタイル */
  sx?: SxProps<Theme>
  /** 今日ボタンを表示 */
  showTodayButton?: boolean
  /** 表示モード切替を表示 */
  showViewModeToggle?: boolean
}

export const CalendarControl = ({
  viewMode,
  onViewModeChange,
  dateHeaderText,
  onPrev,
  onNext,
  onTodayClick,
  sx,
  showTodayButton = true,
  showViewModeToggle = true,
}: CalendarControlProps) => {
  const { calendar } = useDsMessages()
  return (
    <Box sx={sx}>
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          // 狭い幅では操作部を次の行へ送る。折り返さないと右へはみ出す
          flexWrap: 'wrap',
          gap: 1,
        }}>
        {/* ナビゲーション部分 */}
        <Box
          sx={{ display: 'flex', alignItems: 'center', gap: 2, minWidth: 0 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <IconButton
              onClick={onPrev}
              color='secondary'
              aria-label={calendar.prev}
              size='small'>
              <ChevronLeft />
            </IconButton>
            <IconButton
              onClick={onNext}
              color='secondary'
              aria-label={calendar.next}
              size='small'>
              <ChevronRight />
            </IconButton>
          </Box>
          <Typography
            variant='h5'
            sx={{
              fontWeight: 700,
              color: 'text.primary',
              ml: 1,
              // 通常は 1 行。領域に収まらない長い日付だけ折り返して全文を見せる
              // （省略 + title だと、タッチやキーボードでは全文を読めない）
              minWidth: 0,
              wordBreak: 'keep-all',
              overflowWrap: 'anywhere',
            }}>
            {dateHeaderText}
          </Typography>
        </Box>

        {/* コントロール部分 */}
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, ml: 'auto' }}>
          {showViewModeToggle && (
            <ButtonGroup size='small'>
              {VIEW_MODES.map((mode) => {
                const selected = mode === viewMode
                return (
                  <Button
                    key={mode}
                    variant={selected ? 'contained' : 'outlined'}
                    aria-pressed={selected}
                    onClick={() => onViewModeChange(mode)}
                    sx={{ minHeight: 38 }}>
                    {calendar[mode]}
                  </Button>
                )
              })}
            </ButtonGroup>
          )}
          {showTodayButton && (
            <Button
              variant='outlined'
              startIcon={<Today />}
              onClick={onTodayClick}
              sx={{ whiteSpace: 'nowrap', flexShrink: 0 }}>
              {calendar.today}
            </Button>
          )}
        </Box>
      </Box>
    </Box>
  )
}
