import type { MenuItem } from './types'

/** category を持たない項目の行き先 */
const UNCATEGORIZED = 'DEFAULT'

/** 項目をカテゴリごとに束ねる。カテゴリは最初に現れた順に並ぶ */
export const groupMenuItemsByCategory = (
  items: MenuItem[]
): Record<string, MenuItem[]> => {
  const byCategory = new Map<string, MenuItem[]>()
  for (const item of items) {
    const name = item.category || UNCATEGORIZED
    byCategory.set(name, [...(byCategory.get(name) ?? []), item])
  }
  return Object.fromEntries(byCategory)
}

/**
 * 項目が現在地（または現在地を含む階層）を指しているか。
 * 区切りの「/」まで見て、/project が /projects に反応しないようにする
 */
export const isCurrentPath = (pathname: string, href: string): boolean => {
  if (pathname === href) return true
  const parent = href.replace(/\/$/, '')
  return parent !== '' && `${pathname}/`.startsWith(`${parent}/`)
}

/** パスが一覧のどれかに当たるか。文字列は完全一致、正規表現は検索で見る */
export const matchesAnyPath = (
  patterns: readonly (string | RegExp)[],
  pathname: string
): boolean =>
  patterns.some((pattern) =>
    typeof pattern === 'string'
      ? pattern === pathname
      : // test() は g フラグ付きだと前回の続きから探し、結果が交互に変わる
        pathname.search(pattern) >= 0
  )

/**
 * 本文の最大幅を CSS の値にする。制限しないときは undefined。
 * 名前付きの幅に無い文字列は、CSS の値としてそのまま使う
 */
export const toCssMaxWidth = (
  maxWidth: number | string,
  namedWidths: Readonly<Record<string, number | string>>
): string | undefined => {
  const width = namedWidths[maxWidth] ?? maxWidth
  if (width === 'full' || width === '100%') return undefined
  return typeof width === 'number' ? `${width}px` : width
}
