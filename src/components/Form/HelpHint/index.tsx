import HelpOutlineOutlinedIcon from '@mui/icons-material/HelpOutlineOutlined'
import { Tooltip } from '@mui/material'

import { useDsMessages } from '@/locale'

interface HelpHintProps {
  /** 説明する欄の名前。アイコンの読み上げに使う */
  fieldLabel: string
  /** 吹き出しに出す説明 */
  text: string
  /** 付ける欄の大きさ */
  size?: 'small' | 'medium'
}

const ICON_SCALE = { small: '1.3em', medium: '1.5em' } as const

/** 入力欄のラベルの後ろに置く「?」。重ねると説明を吹き出しで出す */
export const HelpHint = ({
  fieldLabel,
  text,
  size = 'medium',
}: HelpHintProps) => {
  const { form } = useDsMessages()
  return (
    <Tooltip title={text} arrow>
      <HelpOutlineOutlinedIcon
        aria-label={form.helpOf(fieldLabel)}
        sx={{ ml: 1, fontSize: ICON_SCALE[size] }}
      />
    </Tooltip>
  )
}
