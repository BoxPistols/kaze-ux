import { describe, expect, it } from 'vitest'

import { restaurants } from '~/data/restaurants'
import {
  FAST_MAX_MINUTES,
  LOW_FEE_MAX,
  TOP_RATED_MIN,
  hasActiveQuery,
  maxDeliveryMinutes,
  queryRestaurants,
  type QuickFilter,
  type RestaurantQuery,
} from '~/utils/restaurantFilters'

const query = (over: Partial<RestaurantQuery> = {}): RestaurantQuery => ({
  search: '',
  category: 'all',
  sort: 'recommended',
  quickFilters: new Set<QuickFilter>(),
  ...over,
})

describe('maxDeliveryMinutes', () => {
  it('幅のある表記は遅いほうを返す', () => {
    expect(maxDeliveryMinutes('25-35 min')).toBe(35)
  })

  it('単一の値はその値を返す', () => {
    expect(maxDeliveryMinutes('20 min')).toBe(20)
  })

  it('数字が無い表記は絞り込みに残らない値を返す', () => {
    expect(maxDeliveryMinutes('soon')).toBe(Number.POSITIVE_INFINITY)
  })
})

describe('queryRestaurants', () => {
  it('条件なしは全件を元の順で返し、元の配列を変えない', () => {
    const before = restaurants.map((r) => r.id)
    const result = queryRestaurants(restaurants, query({ sort: 'rating' }))

    expect(result).toHaveLength(restaurants.length)
    expect(restaurants.map((r) => r.id)).toEqual(before)
    expect(queryRestaurants(restaurants, query()).map((r) => r.id)).toEqual(
      before
    )
  })

  it('評価順は高い順に並ぶ', () => {
    const ratings = queryRestaurants(
      restaurants,
      query({ sort: 'rating' })
    ).map((r) => r.rating)

    expect(ratings).toEqual([...ratings].sort((a, b) => b - a))
  })

  it('配達料順は安い順に並ぶ', () => {
    const fees = queryRestaurants(restaurants, query({ sort: 'fee' })).map(
      (r) => r.deliveryFee
    )

    expect(fees).toEqual([...fees].sort((a, b) => a - b))
  })

  it('早い順は到着見込みの上限が短い順に並ぶ', () => {
    const minutes = queryRestaurants(
      restaurants,
      query({ sort: 'fastest' })
    ).map((r) => maxDeliveryMinutes(r.deliveryTime))

    expect(minutes).toEqual([...minutes].sort((a, b) => a - b))
  })

  it('絞り込みは条件を満たす店だけを残す', () => {
    const fast = queryRestaurants(
      restaurants,
      query({ quickFilters: new Set<QuickFilter>(['fast']) })
    )
    const lowFee = queryRestaurants(
      restaurants,
      query({ quickFilters: new Set<QuickFilter>(['lowFee']) })
    )
    const topRated = queryRestaurants(
      restaurants,
      query({ quickFilters: new Set<QuickFilter>(['topRated']) })
    )

    // どの条件も「全件」でも「0 件」でもないこと。しきい値が
    // データに対して意味を持たなくなったら、ここで気づける
    for (const list of [fast, lowFee, topRated]) {
      expect(list.length).toBeGreaterThan(0)
      expect(list.length).toBeLessThan(restaurants.length)
    }
    expect(
      fast.every((r) => maxDeliveryMinutes(r.deliveryTime) <= FAST_MAX_MINUTES)
    ).toBe(true)
    expect(lowFee.every((r) => r.deliveryFee <= LOW_FEE_MAX)).toBe(true)
    expect(topRated.every((r) => r.rating >= TOP_RATED_MIN)).toBe(true)
  })

  it('複数の絞り込みは同時に効く（AND）', () => {
    const both = queryRestaurants(
      restaurants,
      query({ quickFilters: new Set<QuickFilter>(['fast', 'lowFee']) })
    )

    expect(
      both.every(
        (r) =>
          maxDeliveryMinutes(r.deliveryTime) <= FAST_MAX_MINUTES &&
          r.deliveryFee <= LOW_FEE_MAX
      )
    ).toBe(true)
  })

  it('検索語は店名・ジャンル・タグを大文字小文字を区別せず見る', () => {
    const result = queryRestaurants(restaurants, query({ search: 'SUSHI' }))

    expect(result.length).toBeGreaterThan(0)
    expect(result.some((r) => r.name === 'Sakura Sushi')).toBe(true)
  })
})

describe('hasActiveQuery', () => {
  it('何も指定していなければ false', () => {
    expect(hasActiveQuery(query())).toBe(false)
  })

  it('並び順だけを変えても「絞り込み中」にはしない', () => {
    expect(hasActiveQuery(query({ sort: 'fee' }))).toBe(false)
  })

  it('検索語・カテゴリ・絞り込みのどれかがあれば true', () => {
    expect(hasActiveQuery(query({ search: 'a' }))).toBe(true)
    expect(hasActiveQuery(query({ category: 'japanese' }))).toBe(true)
    expect(
      hasActiveQuery(query({ quickFilters: new Set<QuickFilter>(['fast']) }))
    ).toBe(true)
  })
})
