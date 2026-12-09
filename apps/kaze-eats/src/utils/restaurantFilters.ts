import type { Restaurant } from '~/data/restaurants'

/** 並び順。'recommended' はデータの並び（編成順）をそのまま使う */
export type RestaurantSort = 'recommended' | 'rating' | 'fastest' | 'fee'

/** すぐ絞り込める条件。複数を同時に効かせられる */
export type QuickFilter = 'topRated' | 'fast' | 'lowFee'

export interface RestaurantQuery {
  search: string
  category: string
  sort: RestaurantSort
  quickFilters: ReadonlySet<QuickFilter>
}

/** 「高評価」とみなす下限 */
export const TOP_RATED_MIN = 4.7
/** 「早い」とみなす到着見込みの上限（分） */
export const FAST_MAX_MINUTES = 30
/** 「配達料が安い」とみなす上限（円） */
export const LOW_FEE_MAX = 250

const ALL_CATEGORY = 'all'

/**
 * '25-35 min' のような表記から、遅いほうの分数を取り出す。
 *
 * 早いほうで比べると「30 分以内」と言いながら 35 分かかる店が残る。
 * 約束として出す値なので、守れる側（上限）で判定する。
 * 数字が読めない表記は、絞り込みで残らないよう無限大にする
 */
export const maxDeliveryMinutes = (deliveryTime: string): number => {
  const numbers = deliveryTime.match(/\d+/g)
  if (!numbers) return Number.POSITIVE_INFINITY
  return Math.max(...numbers.map(Number))
}

const QUICK_FILTER_TESTS: Record<QuickFilter, (r: Restaurant) => boolean> = {
  topRated: (r) => r.rating >= TOP_RATED_MIN,
  fast: (r) => maxDeliveryMinutes(r.deliveryTime) <= FAST_MAX_MINUTES,
  lowFee: (r) => r.deliveryFee <= LOW_FEE_MAX,
}

const SORTERS: Record<
  Exclude<RestaurantSort, 'recommended'>,
  (a: Restaurant, b: Restaurant) => number
> = {
  rating: (a, b) => b.rating - a.rating || b.reviewCount - a.reviewCount,
  fastest: (a, b) =>
    maxDeliveryMinutes(a.deliveryTime) - maxDeliveryMinutes(b.deliveryTime),
  fee: (a, b) => a.deliveryFee - b.deliveryFee,
}

const matchesSearch = (r: Restaurant, search: string) => {
  const q = search.trim().toLowerCase()
  if (!q) return true
  return (
    r.name.toLowerCase().includes(q) ||
    r.cuisine.toLowerCase().includes(q) ||
    r.tags.some((t) => t.toLowerCase().includes(q))
  )
}

/**
 * 検索語・カテゴリ・絞り込みを適用し、指定の順に並べる。
 * 元の配列は変更しない
 */
export const queryRestaurants = (
  restaurants: readonly Restaurant[],
  { search, category, sort, quickFilters }: RestaurantQuery
): Restaurant[] => {
  const filtered = restaurants.filter(
    (r) =>
      (category === ALL_CATEGORY || r.cuisine === category) &&
      matchesSearch(r, search) &&
      [...quickFilters].every((f) => QUICK_FILTER_TESTS[f](r))
  )
  return sort === 'recommended' ? filtered : filtered.sort(SORTERS[sort])
}

/** 条件が 1 つでも効いているか（「すべて解除」を出すかの判定に使う） */
export const hasActiveQuery = (query: RestaurantQuery) =>
  query.search.trim() !== '' ||
  query.category !== ALL_CATEGORY ||
  query.quickFilters.size > 0
