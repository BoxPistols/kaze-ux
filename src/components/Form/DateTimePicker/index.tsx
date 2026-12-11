// src/components/Form/DateTimePicker/index.tsx
// DateTimePickerコンポーネント
import HelpOutlineIcon from '@mui/icons-material/HelpOutline'
import { Box, FormHelperText, Tooltip, Typography } from '@mui/material'
import { type SxProps, type Theme } from '@mui/material/styles'
import {
  DatePicker,
  DateTimePicker as MuiDateTimePicker,
  LocalizationProvider,
} from '@mui/x-date-pickers'
import { AdapterDayjs } from '@mui/x-date-pickers/AdapterDayjs'
import { enUS, jaJP } from '@mui/x-date-pickers/locales'
import dayjs, { type Dayjs } from 'dayjs'
import { useId } from 'react'
import 'dayjs/locale/ja'

import { useDsMessages } from '@/locale'

import { LabelContainer, RequiredMark, labelSx } from './label'

/**
 * 日付ピッカーの文言（年・月・日の読み上げ名、ボタン名など）。
 * adapterLocale だけでは日付の書式しか変わらず、日本語の画面でも
 * 「Year / Month / Day」と読み上げられていた
 */
const PICKER_LOCALE_TEXT = {
  ja: jaJP.components.MuiLocalizationProvider.defaultProps.localeText,
  en: enUS.components.MuiLocalizationProvider.defaultProps.localeText,
} as const

/** 画面には出さず、読み上げにだけ残す */
const VISUALLY_HIDDEN = {
  position: 'absolute',
  width: 1,
  height: 1,
  overflow: 'hidden',
  clipPath: 'inset(50%)',
  whiteSpace: 'nowrap',
} as const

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
  const { dateLocale, common } = useDsMessages()
  // 表示ラベルと入力を結ぶ。ラベルを入力の外に自前で置いているので、
  // 結ばないと読み上げで項目名が伝わらない
  const baseId = useId()
  const labelId = `${baseId}-label`
  const helperId = `${baseId}-helper`
  // フォーマットに時間が含まれるかどうかで表示するピッカーを変える
  const hasTime =
    format.includes('H') || format.includes('h') || format.includes('m')

  const commonSlotProps = {
    textField: {
      size,
      fullWidth,
      error,
      placeholder,
      // 必須マーク（*）は読み上げから外しているので、必須は入力側で伝える
      required,
      // 項目名と補足は、入力（role=group の section 群）に付ける。MUI X は
      // 自前の label を渡したときしか結ばないので、InputProps で上書きする
      InputProps: {
        'aria-labelledby': labelId,
        'aria-describedby': helperText ? helperId : undefined,
      },
      sx: {
        '& .MuiOutlinedInput-root': {
          borderRadius: 1.5,
        },
      },
    },
  }

  return (
    <LocalizationProvider
      dateAdapter={AdapterDayjs}
      adapterLocale={dateLocale}
      localeText={PICKER_LOCALE_TEXT[dateLocale]}>
      <Box sx={sx}>
        {/* ラベル部分 */}
        <LabelContainer>
          <Typography
            component='label'
            id={labelId}
            variant='body2'
            sx={labelSx(size)}>
            {required && <RequiredMark aria-hidden='true'>*</RequiredMark>}
            {label}
            {/* 入力は role=group で aria-required を持てない。必須は読み上げ用の
                文言としてラベル（= 入力の項目名）に含める */}
            {required && (
              <Box component='span' sx={VISUALLY_HIDDEN}>
                {common.requiredLabel('')}
              </Box>
            )}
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
          <FormHelperText id={helperId} error={error}>
            {helperText}
          </FormHelperText>
        )}
      </Box>
    </LocalizationProvider>
  )
}

// dayjsユーティリティもエクスポート
export { dayjs }
export type { Dayjs }
