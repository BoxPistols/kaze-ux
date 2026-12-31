/** 番号を省いた箇所。前後どちらの省略かを名前で持ち、React の key にも使う */
export type PageGap = 'gap-before' | 'gap-after'
export type PageRangeItem = number | PageGap

/** 先頭と末尾の番号のあいだに並べる数 */
const INNER_PAGES = 3

const clamp = (value: number, min: number, max: number) =>
  Math.max(min, Math.min(value, max))

/** ページ番号を 1 〜 totalPages に収める */
export const clampPage = (page: number, totalPages: number) =>
  clamp(page, 1, Math.max(1, totalPages))

/**
 * 並べるページ番号を求める。
 *
 * 先頭と末尾は必ず出し、そのあいだに現在のページを中心とした範囲を置く。
 * 範囲を両端で止めるので、端の近くでも並ぶ数が変わらず、ボタンの位置が動かない。
 */
export const getPageRange = (
  currentPage: number,
  totalPages: number
): PageRangeItem[] => {
  if (totalPages <= 1) return [1]

  const innerFirst = 2
  const innerLast = totalPages - 1
  const from = clamp(
    clampPage(currentPage, totalPages) - Math.floor(INNER_PAGES / 2),
    innerFirst,
    Math.max(innerFirst, innerLast - INNER_PAGES + 1)
  )
  const to = Math.min(from + INNER_PAGES - 1, innerLast)
  const inner = Array.from(
    { length: Math.max(0, to - from + 1) },
    (_, offset) => from + offset
  )

  return [
    1,
    ...(from > innerFirst ? (['gap-before'] as const) : []),
    ...inner,
    ...(to < innerLast ? (['gap-after'] as const) : []),
    totalPages,
  ]
}
