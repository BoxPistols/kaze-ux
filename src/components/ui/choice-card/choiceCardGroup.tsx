import RadioButtonCheckedIcon from '@mui/icons-material/RadioButtonChecked'
import RadioButtonUncheckedIcon from '@mui/icons-material/RadioButtonUnchecked'
import { Box, Typography } from '@mui/material'
import { useId, type ReactNode } from 'react'
import type { SxProps, Theme } from '@mui/material'

import { motionOf } from '@/themes/motion'

import { ICON_SIZE } from '../icon'

export interface ChoiceCardOption<T extends string = string> {
  value: T
  /** 選択肢の名前。する事が分かる言い方にする */
  label: string
  /** 補足。選ぶと何が起きるか、注意点 */
  description?: string
  /** 絵。色ではなく形で選択肢を見分けられるようにする */
  icon?: ReactNode
  disabled?: boolean
}

export interface ChoiceCardGroupProps<T extends string = string> {
  /** 何を選ぶのか。読み上げで選択肢の前に伝わる */
  legend: ReactNode
  options: readonly ChoiceCardOption<T>[]
  value: T
  onChange: (value: T) => void
  /** ラジオボタンの組の名前。省くと自動で付く */
  name?: string
  /**
   * 横に並べる数。既定は 1（縦に並べる）。
   * 説明文のある選択肢を横に並べると 1 枚が狭くなり、文が数文字ごとに
   * 折り返す。横に並べるのは、名前だけの短い選択肢に限る
   */
  columns?: 1 | 2 | 3
  /** 選択肢の下に添える 1 文。選び直した結果を読み上げにも伝える */
  status?: ReactNode
  sx?: SxProps<Theme>
}

/**
 * カードの形をしたラジオボタンの組。
 *
 * 2〜4 個の選択肢から 1 つを選ぶ場面で、選択肢ごとに説明を添えたいときに使う。
 * 見た目はカードだが、中身は本物のラジオボタン（`fieldset` + `legend`）。
 * 矢印キーで選べて、読み上げでも「n 個のうち 1 つを選ぶ」と伝わる。
 *
 * 選んだ印は枠の色だけに頼らない。内側の線で太くし、ラジオの絵も切り替える。
 */
export const ChoiceCardGroup = <T extends string = string>({
  legend,
  options,
  value,
  onChange,
  name,
  columns = 1,
  status,
  sx,
}: ChoiceCardGroupProps<T>) => {
  const autoName = useId()
  const groupName = name ?? autoName

  return (
    <Box
      component='fieldset'
      sx={[
        { m: 0, p: 0, border: 0, minWidth: 0 },
        ...(Array.isArray(sx) ? sx : [sx]),
      ]}>
      <Box
        component='legend'
        sx={{ p: 0, mb: 3, fontSize: 14, color: 'text.secondary' }}>
        {legend}
      </Box>
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: {
            xs: '1fr',
            sm: `repeat(${columns}, minmax(0, 1fr))`,
          },
          gap: 2,
        }}>
        {options.map((option) => {
          const checked = option.value === value
          const disabled = option.disabled === true
          return (
            <Box
              component='label'
              key={option.value}
              sx={{
                position: 'relative',
                display: 'flex',
                alignItems: 'flex-start',
                gap: 2.5,
                p: 3,
                borderRadius: 2,
                border: 1,
                borderColor: checked ? 'primary.main' : 'divider',
                boxShadow: (theme) =>
                  checked
                    ? `inset 0 0 0 1px ${theme.palette.primary.main}`
                    : 'none',
                cursor: disabled ? 'not-allowed' : 'pointer',
                opacity: disabled ? 0.56 : 1,
                transition: motionOf(['border-color', 'box-shadow'], 'micro'),
                '&:hover': disabled
                  ? undefined
                  : { borderColor: 'primary.main' },
                '&:has(input:focus-visible)': {
                  outline: 2,
                  outlineColor: 'primary.main',
                  outlineOffset: 2,
                },
              }}>
              <Box
                component='input'
                type='radio'
                name={groupName}
                value={option.value}
                checked={checked}
                disabled={disabled}
                onChange={() => onChange(option.value)}
                sx={{
                  // 見えなくするが、キーボードと読み上げには残す。
                  // カード全体を覆うので、どこを押しても選べる
                  position: 'absolute',
                  inset: 0,
                  width: 1,
                  height: 1,
                  m: 0,
                  opacity: 0,
                  cursor: 'inherit',
                }}
              />
              {option.icon && (
                <Box
                  component='span'
                  aria-hidden='true'
                  sx={{
                    display: 'inline-flex',
                    flexShrink: 0,
                    color: checked ? 'primary.main' : 'text.secondary',
                    '& .MuiSvgIcon-root': { fontSize: ICON_SIZE.feature },
                  }}>
                  {option.icon}
                </Box>
              )}
              <Box sx={{ minWidth: 0, flex: 1 }}>
                <Typography sx={{ fontSize: 14, fontWeight: 700 }}>
                  {option.label}
                </Typography>
                {option.description && (
                  <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>
                    {option.description}
                  </Typography>
                )}
              </Box>
              {checked ? (
                <RadioButtonCheckedIcon
                  aria-hidden='true'
                  sx={{
                    fontSize: ICON_SIZE.control,
                    color: 'primary.main',
                    flexShrink: 0,
                  }}
                />
              ) : (
                <RadioButtonUncheckedIcon
                  aria-hidden='true'
                  sx={{
                    fontSize: ICON_SIZE.control,
                    color: 'text.disabled',
                    flexShrink: 0,
                  }}
                />
              )}
            </Box>
          )
        })}
      </Box>
      {status && (
        <Typography
          role='status'
          sx={{ mt: 3, fontSize: 13, color: 'text.secondary' }}>
          {status}
        </Typography>
      )}
    </Box>
  )
}
