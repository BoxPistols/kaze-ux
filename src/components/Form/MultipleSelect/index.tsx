import {
  Checkbox,
  FormControl,
  FormHelperText,
  InputLabel,
  ListItemText,
  MenuItem,
  Select,
  type SelectChangeEvent,
  type SxProps,
  type Theme,
} from '@mui/material'
import { useId } from 'react'

const ITEM_HEIGHT = 48
const ITEM_PADDING_TOP = 8
const MenuProps = {
  PaperProps: {
    style: {
      maxHeight: ITEM_HEIGHT * 4.5 + ITEM_PADDING_TOP,
      width: 250,
    },
  },
}

export interface MultipleSelectProps {
  /** ラベル */
  label: string
  /** 選択肢リスト */
  items: string[]
  /** 選択された値のリスト */
  selectedItems: string[]
  /** 選択変更時のコールバック */
  onSelectedItemsChange: (selectedItems: string[]) => void
  /** カスタムスタイル */
  sx?: SxProps<Theme>
  /** エラー状態 */
  error?: boolean
  /** ヘルパーテキスト */
  helperText?: string
  /** 無効状態 */
  disabled?: boolean
  /** 必須 */
  required?: boolean
  /** サイズ */
  size?: 'small' | 'medium'
}

/**
 * 複数選択セレクトコンポーネント
 * チェックボックス付きのドロップダウンで複数選択が可能
 */
export const MultipleSelect = ({
  label,
  items,
  selectedItems,
  onSelectedItemsChange,
  sx,
  error = false,
  helperText,
  disabled = false,
  required = false,
  size = 'medium',
}: MultipleSelectProps) => {
  const fieldId = useId()
  const labelId = `${fieldId}-label`
  const helperTextId = `${fieldId}-helper-text`

  // ブラウザの自動入力は、選んだ値をカンマでつないだ文字列で届ける
  const handleChange = ({ target }: SelectChangeEvent<string[]>) => {
    onSelectedItemsChange(
      Array.isArray(target.value) ? target.value : target.value.split(',')
    )
  }

  return (
    <FormControl fullWidth sx={sx} error={error} disabled={disabled}>
      <InputLabel id={labelId} required={required}>
        {label}
      </InputLabel>
      <Select
        multiple
        id={fieldId}
        labelId={labelId}
        aria-describedby={helperText ? helperTextId : undefined}
        SelectDisplayProps={{ 'aria-required': required || undefined }}
        // 枠線の切れ目を、ラベルの幅に合わせる
        label={label}
        value={selectedItems}
        renderValue={(selected) => selected.join(', ')}
        onChange={handleChange}
        MenuProps={MenuProps}
        size={size}>
        {items.map((item) => (
          <MenuItem key={item} value={item}>
            {/* 選択の状態は項目の側が伝える。二重に読ませず、Tab でも止めない */}
            <Checkbox
              checked={selectedItems.includes(item)}
              tabIndex={-1}
              inputProps={{ 'aria-hidden': true }}
            />
            <ListItemText primary={item} />
          </MenuItem>
        ))}
      </Select>
      {helperText && (
        <FormHelperText id={helperTextId}>{helperText}</FormHelperText>
      )}
    </FormControl>
  )
}
