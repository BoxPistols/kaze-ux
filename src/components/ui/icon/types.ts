// src/components/ui/icon/types.ts
import type { SvgIconProps } from '@mui/material/SvgIcon'

/**
 * 自作の SVG アイコンが受け取る props。
 * MUI のアイコンと差し替えて使えるよう、color や fontSize も同じ形で受ける
 */
export type CustomIconProps = SvgIconProps & {
  /**
   * 絵の描き方。filled は面で、outlined は線だけで描く
   */
  variant?: 'filled' | 'outlined'
}

/**
 * アイコンの寸法（px）。置き場所の役割で決める
 * - inline: 文字と並べる（バッジ・表のセル・補足）
 * - control: 操作部品の中（ボタン・入力欄）
 * - feature: 見出しやカードで対象そのものを表す
 */
export const ICON_SIZE = {
  inline: 16,
  control: 20,
  feature: 24,
} as const

export type IconSizeRole = keyof typeof ICON_SIZE
