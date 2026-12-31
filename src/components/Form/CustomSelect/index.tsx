import ClearIcon from '@mui/icons-material/Clear'
import {
  FormControl,
  FormHelperText,
  FormLabel,
  IconButton,
  MenuItem,
  Select,
} from '@mui/material'
import { useForkRef } from '@mui/material/utils'
import { useRef, useState } from 'react'
import type { SelectChangeEvent, SelectProps } from '@mui/material'
import type { MouseEvent } from 'react'

import { useDsMessages } from '@/locale'
import { FIELD_LABEL_LINE_HEIGHT, FIELD_TEXT_GAP } from '@/themes/field'
import { fontSizesVariant } from '@/themes/typography'

import { isBlank, isClearable, labelsOf, valueAfterClear } from './selection'
import { HelpHint } from '../HelpHint'
import { RequiredMark } from '../RequiredMark'

import type { SelectOption, SelectValue } from './selection'

type FieldSize = 'small' | 'medium'

type CustomSelectProps = Omit<
  SelectProps,
  'label' | 'multiple' | 'value' | 'onChange' | 'size'
> & {
  /** 欄の上に出す名前。読み上げにも使う */
  label: string
  options: SelectOption[]
  /** 渡すと親が値を管理する。省くと部品の中で値を持つ */
  value?: SelectValue
  onChange?: (event: SelectChangeEvent<unknown>, value: SelectValue) => void
  multiple?: boolean
  /** 選んだ値を解除する操作を出す */
  clearable?: boolean
  size?: FieldSize
  /** 何も選んでいないときに欄へ出す文 */
  placeholder?: string
  tooltip?: string
  helperText?: string
}

/** 一覧を開いたときの高さの上限（px） */
const MENU_MAX_HEIGHT = 300
/** 右端の矢印が占める幅（px） */
const ARROW_SPACE = 32
/** 解除ボタンの一辺（px） */
const CLEAR_BUTTON_SIZE = 28
const CLEAR_BUTTON_GAP = 4

/** 「すべて解除」の項目の値。選択肢の値と重ならない文字列にする */
const CLEAR_ALL = '__kaze-select-clear-all__'

const defaultIdOf = (label: string) =>
  `custom-select-${label.replace(/\s/g, '-').toLowerCase()}`

const toList = <T,>(value: T | readonly T[]): readonly T[] =>
  Array.isArray(value) ? value : [value as T]

export const CustomSelect = ({
  label,
  options,
  value: controlledValue,
  onChange,
  multiple = false,
  clearable = true,
  required = false,
  error,
  disabled,
  size = 'medium',
  fullWidth = false,
  placeholder,
  tooltip,
  helperText,
  id,
  name,
  inputProps,
  inputRef,
  MenuProps,
  SelectDisplayProps,
  ...selectProps
}: CustomSelectProps) => {
  const { common, form } = useDsMessages()
  const fieldId = id || defaultIdOf(label)
  const fieldName = name || fieldId
  const labelId = `${fieldId}-label`
  const tooltipId = `${fieldId}-tooltip`
  const helperTextId = `${fieldId}-helper-text`

  const [ownValue, setOwnValue] = useState<SelectValue>(multiple ? [] : '')
  const value = controlledValue ?? ownValue

  const focusTarget = useRef<{ focus: () => void }>(null)
  const handleInputRef = useForkRef(focusTarget, inputRef)

  const blank = isBlank(value)
  const emptyText =
    placeholder ??
    (multiple ? form.multiSelectPlaceholder : form.selectPlaceholder)
  const canClear =
    clearable &&
    !disabled &&
    !selectProps.readOnly &&
    isClearable(value, required)

  const commit = (event: SelectChangeEvent<unknown>, next: SelectValue) => {
    if (controlledValue === undefined) setOwnValue(next)
    onChange?.(event, next)
  }

  const clear = () => {
    const next = valueAfterClear(value, required)
    // 呼び出し側は event.target.value も読むので、選択のときと同じ形で渡す
    commit(
      {
        target: { value: next, name: fieldName },
      } as SelectChangeEvent<unknown>,
      next
    )
  }

  const handleSelect = (event: SelectChangeEvent<unknown>) => {
    const next = event.target.value as SelectValue
    if (Array.isArray(next)) {
      if (next.some((picked) => picked === CLEAR_ALL)) return clear()
      // 必須の欄では、最後の 1 件を外させない
      if (required && next.length === 0) return
    }
    commit(event, next)
  }

  const handleClearClick = (event: MouseEvent<HTMLElement>) => {
    event.stopPropagation()
    clear()
    // 押したボタンは消えるので、フォーカスを欄へ戻す
    focusTarget.current?.focus()
  }

  const describedBy =
    [helperText && helperTextId, tooltip && tooltipId]
      .filter(Boolean)
      .join(' ') || undefined

  return (
    <FormControl
      fullWidth={fullWidth}
      error={error}
      size={size}
      sx={{ width: '100%' }}>
      <FormLabel
        // 欄は input ではないので、label の for では結べない。Select に labelId を
        // 渡すと、ラベルを押したときに欄へフォーカスが移る
        component='div'
        id={labelId}
        sx={(theme) => ({
          display: 'flex',
          alignItems: 'center',
          alignSelf: 'flex-start',
          mb: `${FIELD_TEXT_GAP}px`,
          fontSize:
            size === 'small' ? fontSizesVariant.sm : fontSizesVariant.md,
          fontWeight: 'bold',
          lineHeight: FIELD_LABEL_LINE_HEIGHT,
          cursor: disabled ? 'default' : 'pointer',
          '&, &.Mui-focused': { color: theme.palette.text.primary },
          '&.Mui-error': {
            color: theme.palette.error.textContrast ?? theme.palette.error.main,
          },
        })}>
        {required && <RequiredMark size={size} />}
        {label}
        {tooltip && <HelpHint fieldLabel={label} text={tooltip} size={size} />}
      </FormLabel>

      <Select
        variant='outlined'
        labelId={labelId}
        {...selectProps}
        id={fieldId}
        name={fieldName}
        label=''
        multiple={multiple}
        value={value}
        onChange={handleSelect}
        required={required}
        error={error}
        disabled={disabled}
        size={size}
        displayEmpty
        renderValue={() =>
          blank ? <em>{emptyText}</em> : labelsOf(value, options)
        }
        aria-describedby={describedBy}
        inputRef={handleInputRef}
        inputProps={{
          'aria-label': required ? common.requiredLabel(label) : label,
          ...inputProps,
        }}
        SelectDisplayProps={{
          // labelId を渡すとラベルの要素が名前になり、「（必須）」が抜ける。
          // 欄自身を指して aria-label を使わせ、それも空なら今の値を名前にする
          'aria-labelledby': fieldId,
          ...SelectDisplayProps,
        }}
        MenuProps={{
          ...MenuProps,
          PaperProps: {
            ...MenuProps?.PaperProps,
            sx: [
              { maxHeight: MENU_MAX_HEIGHT },
              ...toList(MenuProps?.PaperProps?.sx ?? null),
            ],
          },
        }}
        endAdornment={
          canClear && (
            <IconButton
              size='small'
              onClick={handleClearClick}
              aria-label={form.clearSelectionOf(label)}
              title={form.clearSelection}
              sx={{
                position: 'absolute',
                top: `calc(50% - ${CLEAR_BUTTON_SIZE / 2}px)`,
                right: ARROW_SPACE,
                width: CLEAR_BUTTON_SIZE,
                height: CLEAR_BUTTON_SIZE,
                p: 0,
                color: 'text.secondary',
                '&:hover': {
                  backgroundColor: 'transparent',
                  color: 'text.primary',
                },
              }}>
              <ClearIcon fontSize='small' />
            </IconButton>
          )
        }
        sx={{
          // 解除ボタンは枠に重ねて置く。末尾の要素のための余白が残ると、
          // その幅だけ押しても一覧が開かない
          pr: 0,
          '& .MuiSelect-icon': { color: 'text.secondary' },
          // MUI は矢印の余白をクラス 3 つ分の強さで指定している
          '& .MuiSelect-select.MuiSelect-select.MuiSelect-select': {
            color: blank ? 'text.secondary' : 'text.primary',
            pr: canClear
              ? `${ARROW_SPACE + CLEAR_BUTTON_SIZE + CLEAR_BUTTON_GAP}px`
              : `${ARROW_SPACE}px`,
          },
        }}>
        {multiple && canClear && !required && (
          <MenuItem
            value={CLEAR_ALL}
            divider
            // 解除するとこの項目は消える。次の項目へ移して矢印キーの操作を続けられるようにする
            onClick={(event) => {
              const next = event.currentTarget.nextElementSibling
              if (next instanceof HTMLElement) next.focus()
            }}
            sx={{ py: 1.5, color: 'text.secondary' }}>
            {form.clearAll}
          </MenuItem>
        )}
        {!multiple && emptyText && (
          <MenuItem value='' disabled>
            <em>{emptyText}</em>
          </MenuItem>
        )}
        {options.map((option) => (
          <MenuItem key={option.value} value={option.value}>
            {option.label}
          </MenuItem>
        ))}
      </Select>

      {helperText && (
        <FormHelperText id={helperTextId}>{helperText}</FormHelperText>
      )}
      {tooltip && (
        <span id={tooltipId} hidden>
          {tooltip}
        </span>
      )}
    </FormControl>
  )
}
