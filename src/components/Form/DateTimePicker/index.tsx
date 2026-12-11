// src/components/Form/DateTimePicker/index.tsx
// DateTimePickerコンポーネント
import HelpOutlineIcon from '@mui/icons-material/HelpOutline'
import { Box, FormHelperText, Tooltip, Typography } from '@mui/material'
import { styled, type SxProps, type Theme } from '@mui/material/styles'
import {
  DatePicker,
  DateTimePicker as MuiDateTimePicker,
  LocalizationProvider,
} from '@mui/x-date-pickers'
import { AdapterDayjs } from '@mui/x-date-pickers/AdapterDayjs'
import dayjs, { type Dayjs } from 'dayjs'
import 'dayjs/locale/ja'

import { useDsMessages } from '@/locale'
import { FIELD_LABEL_LINE_HEIGHT } from '@/themes/field'
import { fontSizesVariant } from '@/themes/typography'

// ラベルコンテナ
const LabelContainer = styled(Box)({
  display: 'flex',
  alignItems: 'center',
  gap: 4,
  marginBottom: 4,
})

// 必須マーク
const RequiredMark = styled('span')(({ theme }) => ({
  color: theme.palette.error.main,
  marginRight: theme.spacing(1),
}))

export interface DateTimePickerProps {
  /** ラベル */
  label: string
  /** 値（Dayjs形式） */
  value: Dayjs | null
  /** 値変更時のコールバック */
  onChange: (value: Dayjs | null) => void
  /** フォーマット文字列 (デフォルト: 'YYYY/MM/DD HH:mm') */
  format?: string
  /** 無効化 */
  disabled?: boolean
  /** 最小日時 */
  minDateTime?: Dayjs
  /** 最大日時 */
  maxDateTime?: Dayjs
  /** エラー状態 */
  error?: boolean
  /** ヘルパーテキスト */
  helperText?: string
  /** 必須項目 */
  required?: boolean
  /** ツールチップ */
  tooltip?: string
  /** カスタムスタイル */
  sx?: SxProps<Theme>
  /** サイズ */
  size?: 'small' | 'medium'
  /** 幅100% */
  fullWidth?: boolean
  /** プレースホルダー */
  placeholder?: string
}

export const DateTimePicker = ({
  label,
  value,
  onChange,
  format = 'YYYY/MM/DD HH:mm',
  disabled = false,
  minDateTime,
  maxDateTime,
  error = false,
  helperText,
  required = false,
  tooltip,
  sx,
  size = 'medium',
  fullWidth = true,
  placeholder,
}: DateTimePickerProps) => {
  const { dateLocale } = useDsMessages()
  // フォーマットに時間が含まれるかどうかで表示するピッカーを変える
  const hasTime =
    format.includes('H') || format.includes('h') || format.includes('m')

  const commonSlotProps = {
    textField: {
      size,
      fullWidth,
      error,
      placeholder,
      sx: {
        '& .MuiOutlinedInput-root': {
          borderRadius: 1.5,
        },
      },
    },
  }

  return (
    <LocalizationProvider dateAdapter={AdapterDayjs} adapterLocale={dateLocale}>
      <Box sx={sx}>
        {/* ラベル部分 */}
        <LabelContainer>
          <Typography
            component='label'
            variant='body2'
            sx={{
              // ほかの DS の入力部品（CustomTextField 等）と同じラベルにする:
              // 太字、欄の size に応じた大きさ、必須マークは前
              fontWeight: 700,
              fontSize:
                size === 'small' ? fontSizesVariant.sm : fontSizesVariant.md,
              color: 'text.primary',
              // 行の高さが違うと、隣の欄と枠の上端がずれる
              lineHeight: FIELD_LABEL_LINE_HEIGHT,
            }}>
            {required && <RequiredMark aria-hidden='true'>*</RequiredMark>}
            {label}
          </Typography>
          {tooltip && (
            <Tooltip title={tooltip} arrow placement='top'>
              <HelpOutlineIcon
                sx={{ fontSize: 16, color: 'text.secondary', cursor: 'help' }}
                aria-label={`${label}についてのヘルプ`}
              />
            </Tooltip>
          )}
        </LabelContainer>

        {/* ピッカー本体 */}
        {hasTime ? (
          <MuiDateTimePicker
            value={value}
            onChange={onChange}
            format={format}
            disabled={disabled}
            minDateTime={minDateTime}
            maxDateTime={maxDateTime}
            slotProps={commonSlotProps}
          />
        ) : (
          <DatePicker
            value={value}
            onChange={onChange}
            format={format}
            disabled={disabled}
            minDate={minDateTime}
            maxDate={maxDateTime}
            slotProps={commonSlotProps}
          />
        )}

        {/* ヘルパーテキスト */}
        {helperText && (
          <FormHelperText error={error}>{helperText}</FormHelperText>
        )}
      </Box>
    </LocalizationProvider>
  )
}

// dayjsユーティリティもエクスポート
export { dayjs }
export type { Dayjs }
