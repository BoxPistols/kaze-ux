import type { ReactNode } from 'react'

/**
 * サイドバーの行き先 1 つ
 */
export type MenuItem = {
  /** 項目どうしを見分ける名前。開閉の記録にも使う */
  id: string
  /** 表示ラベル */
  label: string
  /** 畳んだときは、これだけが見える */
  icon: ReactNode
  /** リンク先URL */
  href: string
  /** 下の階層。1 つ以上あれば、広げている間は押すと開閉する。畳んでいる間は href へ移る */
  children?: MenuItem[]
  /** 同じ名前の項目を、1 つの見出しの下にまとめる */
  category?: string
  /** 指すと出る補足 */
  description?: string
}

/**
 * アカウントメニューアイテムの型定義
 */
export type AccountMenuItem = {
  id: string
  label: string
  icon: ReactNode
  onClick: () => void
}

/**
 * アカウントメニューの型定義
 */
export type AccountMenu = {
  userName?: string
  userEmail?: string
  menuItems?: AccountMenuItem[]
}
