// src/components/ui/button/saveButton.tsx
// SaveButtonコンポーネント
import SaveIcon from '@mui/icons-material/Save'
import { Button, type SxProps, type Theme } from '@mui/material'

import { useDsMessages } from '@/locale'

export interface SaveButtonProps {
  /** 無効化状態 */
  disabled?: boolean
  /** クリック時のコールバック */
  onClick: () => void
  /** カスタムスタイル */
  sx?: SxProps<Theme>
  /** ボタンテキスト（既定: 言語に応じた「保存」） */
  label?: string
}

/**
 * 保存ボタン。寸法・余白・無効時の見た目は Button の標準に任せる
 * （独自の詰めた余白と overflow: hidden は、押せる範囲まで切っていた）
 */
export const SaveButton = ({
  disabled,
  onClick,
  sx,
  label,
}: SaveButtonProps) => {
  const { common } = useDsMessages()
  return (
    <Button
      variant='outlined'
      startIcon={<SaveIcon />}
      disabled={disabled}
      onClick={onClick}
      sx={sx}>
      {label ?? common.save}
    </Button>
  )
}
