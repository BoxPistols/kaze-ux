// CustomTextField
import {
  FormControl,
  InputLabel,
  TextField,
  type TextFieldProps,
  useTheme,
} from '@mui/material'
import { styled } from '@mui/material/styles'
import type { CSSProperties } from 'react'

import { useDsMessages } from '@/locale'
import { FIELD_LABEL_LINE_HEIGHT, FIELD_TEXT_GAP } from '@/themes/field'

import { HelpHint } from '../HelpHint'
import { RequiredMark } from '../RequiredMark'

type CustomTextFieldProps = TextFieldProps & {
  label: string
  tooltip?: string
  helperText?: string
  required?: boolean
  error?: boolean
  size?: 'small' | 'medium'
  fullWidth?: boolean
  id?: string
  name?: string
  placeholder?: string
}

const StyledFormControl = styled(FormControl)({
  width: '100%',
})

const StyledInputLabel = styled(InputLabel, {
  shouldForwardProp: (prop) => prop !== 'error' && prop !== 'size',
})<{ error?: boolean }>(({ theme, error }) => ({
  position: 'static',
  transform: 'none',
  transition: 'none',
  pointerEvents: 'auto',
  cursor: 'pointer',

  display: 'flex',
  alignItems: 'center',
  alignSelf: 'start',
  fontWeight: 'bold',
  marginBottom: FIELD_TEXT_GAP,
  color: error ? theme.palette.error.main : 'inherit',
}))

const CustomTextField = ({
  label,
  InputProps,
  inputProps,
  required,
  tooltip,
  error,
  name,
  size = 'medium',
  fullWidth = false,
  placeholder: placeholderProp,
  ...props
}: CustomTextFieldProps) => {
  const { common, form } = useDsMessages()
  const placeholder = placeholderProp ?? form.inputPlaceholder
  const theme = useTheme()
  const inputId =
    props.id || `custom-textfield-${label.replace(/\s+/g, '-').toLowerCase()}`
  const inputName = name || inputId

  // ラベルの大きさは FormControl の size で決まる。欄と同じ size を渡す
  return (
    <StyledFormControl size={size}>
      <StyledInputLabel
        shrink
        htmlFor={inputId}
        error={error}
        size={size as 'small' | undefined}
        sx={{
          // 入力部品のラベルは行の高さ・間隔を field.ts でそろえる
          lineHeight: FIELD_LABEL_LINE_HEIGHT,
          color: theme.palette.text.primary,
          // sx の数値は spacing の単位になる（4 → 16px）。px で渡す
          marginBottom: `${FIELD_TEXT_GAP}px`,
        }}>
        {required && <RequiredMark size={size} />}
        {label}
        {tooltip && <HelpHint fieldLabel={label} text={tooltip} size={size} />}
      </StyledInputLabel>
      <TextField
        {...props}
        name={inputName}
        id={inputId}
        fullWidth={fullWidth}
        error={error}
        required={required}
        size={size}
        placeholder={placeholder}
        aria-required={required ? 'true' : 'false'}
        aria-invalid={error ? 'true' : 'false'}
        aria-describedby={tooltip ? `${inputId}-tooltip` : undefined}
        InputLabelProps={{ shrink: true }}
        InputProps={{
          ...InputProps,
          style: {
            ...(InputProps?.style as CSSProperties),
            marginTop: 0,
          },
        }}
        inputProps={{
          ...inputProps,
          'aria-label': required ? common.requiredLabel(label) : label,
          style: {
            ...(inputProps?.style as CSSProperties),
          },
        }}
      />
      {tooltip && (
        <span id={`${inputId}-tooltip`} style={{ display: 'none' }}>
          {tooltip}
        </span>
      )}
    </StyledFormControl>
  )
}

export { CustomTextField }
