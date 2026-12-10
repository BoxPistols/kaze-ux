// src/components/ui/icon/types.ts
import type { SvgIconProps } from '@mui/material/SvgIcon'

/**
 * カスタムSVGアイコンコンポーネントの共通Props型
 *
 * MUI SvgIconPropsを継承することで、ダークモード対応を含む
 * MUIアイコンと同等のインターフェースを提供します。
 */
export type CustomIconProps = SvgIconProps & {
  /**
   * アイコンのバリアント
   * - filled: 塗りつぶし
   * - outlined: アウトライン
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
