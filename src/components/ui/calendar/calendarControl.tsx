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

export type CalendarViewMode = 'day' | 'week' | 'month'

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
              aria-label='前へ'
              size='small'>
              <ChevronLeft />
            </IconButton>
            <IconButton
              onClick={onNext}
              color='secondary'
              aria-label='次へ'
              size='small'>
              <ChevronRight />
            </IconButton>
          </Box>
          <Typography
            variant='h5'
            // 長い日付は領域内で省略し、全文はツールチップで読めるようにする
            title={dateHeaderText}
            sx={{
              fontWeight: 700,
              color: 'text.primary',
              ml: 1,
              minWidth: 0,
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}>
            {dateHeaderText}
          </Typography>
        </Box>

        {/* コントロール部分 */}
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, ml: 'auto' }}>
          {showViewModeToggle && (
            <ButtonGroup size='small'>
              <Button
                variant={viewMode === 'month' ? 'contained' : 'outlined'}
                onClick={() => onViewModeChange('month')}
                sx={{ minHeight: 38 }}>
                月
              </Button>
              <Button
                variant={viewMode === 'week' ? 'contained' : 'outlined'}
                onClick={() => onViewModeChange('week')}
                sx={{ minHeight: 38 }}>
                週
              </Button>
              <Button
                variant={viewMode === 'day' ? 'contained' : 'outlined'}
                onClick={() => onViewModeChange('day')}
                sx={{ minHeight: 38 }}>
                日
              </Button>
            </ButtonGroup>
          )}
          {showTodayButton && (
            <Button
              variant='outlined'
              startIcon={<Today />}
              onClick={onTodayClick}
              sx={{ whiteSpace: 'nowrap', flexShrink: 0 }}>
              今日
            </Button>
          )}
        </Box>
      </Box>
    </Box>
  )
}
