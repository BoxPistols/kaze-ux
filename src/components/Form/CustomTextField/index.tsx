// CustomTextField
import HelpOutlineOutlinedIcon from '@mui/icons-material/HelpOutlineOutlined'
import {
  TextField,
  type TextFieldProps,
  Tooltip,
  useTheme,
} from '@mui/material'
import { FormControl, InputLabel } from '@mui/material'
import { styled } from '@mui/material/styles'
import type { CSSProperties } from 'react'

import { useDsMessages } from '@/locale'
import { FIELD_LABEL_LINE_HEIGHT, FIELD_TEXT_GAP } from '@/themes/field'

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

const RequiredMark = styled('span')(({ theme }) => ({
  color: theme.palette.error.main,
  marginRight: theme.spacing(1),
  marginLeft: 0,
  fontSize: '1.2em',
  // 大きく描く必須マークが行を押し広げないようにする。広がると、必須の欄だけ
  // ラベルが高くなり、同じ行の隣の欄と枠の上端がずれる
  lineHeight: 0,
}))

const TooltipIcon = styled(HelpOutlineOutlinedIcon)<{
  size?: 'small' | 'medium'
}>(({ size }) => ({
  fontSize: size === 'small' ? '0.875rem' : '1rem',
  marginLeft: '4px',
  color: 'inherit',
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
        {required && (
          <RequiredMark
            aria-hidden='true'
            sx={{
              fontSize: size === 'small' ? '1.3em' : '1.5em',
              mr: 1,
              ml: 0,
              lineHeight: 0,
              color: theme.palette.error.main,
            }}>
            *
          </RequiredMark>
        )}
        {label}
        {tooltip && (
          <Tooltip
            title={tooltip}
            arrow
            sx={{
              fontSize: size === 'small' ? '1.3em' : '1.5em',
              // color: theme.palette.text.secondary,
            }}>
            <TooltipIcon aria-label={`${label}についてのヘルプ`} size={size} />
          </Tooltip>
        )}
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
