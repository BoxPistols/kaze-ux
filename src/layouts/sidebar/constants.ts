import type { MenuItem } from './types'

/**
 * 常設のサイドバーの幅（px）。
 * 閉じた幅は、アイコン 1 つと左右の余白が収まる大きさ
 */
export const SIDEBAR_WIDTH = {
  laptop: {
    // 本文の幅を優先し、項目名が折り返さない範囲で詰める
    open: 200,
    closed: 56,
  },
  desktop: {
    open: 240,
    closed: 56,
  },
} as const

/**
 * 狭い画面で本文の上に重ねて開くときの幅。
 * 画面幅を超えないよう、利用側で 85vw を上限にしている
 */
export const OVERLAY_WIDTH = 280

/**
 * 狭い画面で常設する上部バーの高さ（メニューを開くボタンの置き場）
 */
export const MOBILE_TOP_BAR_HEIGHT = 48

/** メニューの見出しに使う、よくある分類の名前 */
export const MENU_CATEGORIES = {
  MAIN: 'MAIN MENU',
  ADMIN: 'ADMIN',
  ACCOUNT: 'ACCOUNT',
} as const

/** メニューを渡さないときの項目 */
export const defaultMenuItems: MenuItem[] = []

/**
 * 本文の上下の余白（テーマの spacing の単位）。
 * 広い画面には上部バーが無いので、上を少し広く空ける
 */
export const MAIN_ELEMENT_PADDING_TOP_SPACING = 4
export const MAIN_ELEMENT_PADDING_BOTTOM_SPACING = 3

/** 本文の最大幅。テーマに layout が無いときに使う。値の意味はテーマ側と同じ */
export const CONTAINER_MAX_WIDTH = {
  standard: 1280,
  narrow: 960,
  wide: 1600,
  full: '100%',
} as const

export type ContainerMaxWidthVariant = keyof typeof CONTAINER_MAX_WIDTH
