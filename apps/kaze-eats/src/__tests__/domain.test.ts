import { beforeEach, describe, expect, it } from 'vitest'

import { selectItemCount, selectSubtotal, useCartStore } from '~/data/cart'
import { buildSeedOrders, mergeOrders, type Order } from '~/data/orders'
import { restaurants } from '~/data/restaurants'
import {
  formatDeliveryTime,
  formatOrderDay,
  formatPrice,
  pluralize,
} from '~/utils/format'
import {
  JOURNEY_STAGE,
  PREPARING_SHARE,
  deliveryProgress,
  getOrderStatus,
  getTrackingSteps,
  minutesUntil,
} from '~/utils/orderStatus'
import {
  FREE_DELIVERY_THRESHOLD,
  SERVICE_FEE_MAX,
  calcServiceFee,
  calcTotals,
} from '~/utils/pricing'
import { buildReorder } from '~/utils/reorder'

const NOW = new Date(2026, 5, 15, 12, 0, 0)
const minutesFromNow = (minutes: number) =>
  new Date(NOW.getTime() + minutes * 60_000).toISOString()

const makeOrder = (overrides: Partial<Order> = {}): Order => ({
  id: 't1',
  restaurantId: 'r1',
  restaurantName: 'Sakura Sushi',
  items: [{ id: 'i1', name: 'Salmon Nigiri Set', quantity: 2, price: 1580 }],
  subtotal: 3160,
  deliveryFee: 0,
  serviceFee: 160,
  tip: 0,
  total: 3320,
  placedAt: minutesFromNow(-10),
  estimatedDelivery: minutesFromNow(20),
  deliveryAddress: 'x',
  dropOff: 'door',
  paymentLabel: 'Visa',
  ...overrides,
})

describe('format', () => {
  it('価格は実行環境のロケールに関係なく桁区切りで出す', () => {
    expect(formatPrice(1580)).toBe('¥1,580')
    expect(formatPrice(0)).toBe('¥0')
  })

  it('注文日は今日・昨日を相対で、それ以前は月日で出す', () => {
    expect(formatOrderDay(new Date(2026, 5, 15, 0, 5), NOW)).toBe('Today')
    expect(formatOrderDay(new Date(2026, 5, 14, 23, 55), NOW)).toBe('Yesterday')
    expect(formatOrderDay(new Date(2026, 5, 1, 9, 0), NOW)).toBe('Jun 1')
  })

  it('年をまたいだ日付だけ年を付ける', () => {
    expect(formatOrderDay(new Date(2025, 11, 31, 9, 0), NOW)).toBe(
      'Dec 31, 2025'
    )
  })

  it('範囲は en ダッシュ、数は単複を合わせる', () => {
    expect(formatDeliveryTime('25-35 min')).toBe('25–35 min')
    expect(pluralize(1, 'item')).toBe('1 item')
    expect(pluralize(3, 'item')).toBe('3 items')
  })
})

describe('pricing', () => {
  it('サービス料は 10 円単位に丸め、上限で止める', () => {
    expect(calcServiceFee(2140)).toBe(110)
    expect(calcServiceFee(100_000)).toBe(SERVICE_FEE_MAX)
  })

  it('合計は小計・配達料・サービス料・チップの和になる', () => {
    const totals = calcTotals({
      subtotal: 2140,
      baseDeliveryFee: 300,
      minOrder: 1000,
      tip: 200,
    })
    expect(totals).toMatchObject({
      deliveryFee: 300,
      freeDelivery: false,
      serviceFee: 110,
      total: 2750,
      minOrderShortfall: 0,
      freeDeliveryShortfall: FREE_DELIVERY_THRESHOLD - 2140,
    })
  })

  it('しきい値ちょうどから配達料が無料になる', () => {
    const below = calcTotals({
      subtotal: FREE_DELIVERY_THRESHOLD - 1,
      baseDeliveryFee: 300,
      minOrder: 0,
    })
    const at = calcTotals({
      subtotal: FREE_DELIVERY_THRESHOLD,
      baseDeliveryFee: 300,
      minOrder: 0,
    })
    expect(below.deliveryFee).toBe(300)
    expect(at.deliveryFee).toBe(0)
    expect(at.freeDelivery).toBe(true)
    expect(at.freeDeliveryShortfall).toBe(0)
  })

  it('最低注文額に届かない分を返す', () => {
    expect(
      calcTotals({ subtotal: 380, baseDeliveryFee: 300, minOrder: 1000 })
        .minOrderShortfall
    ).toBe(620)
  })
})

describe('orderStatus', () => {
  it('注文直後は調理中、調理の割合を過ぎたら配達中、到着予定を過ぎたら配達済み', () => {
    const order = makeOrder({
      placedAt: minutesFromNow(0),
      estimatedDelivery: minutesFromNow(40),
    })
    const at = (minutes: number) =>
      getOrderStatus(order, new Date(NOW.getTime() + minutes * 60_000))
    expect(at(0)).toBe('preparing')
    expect(at(40 * PREPARING_SHARE - 1)).toBe('preparing')
    expect(at(40 * PREPARING_SHARE)).toBe('on-the-way')
    expect(at(39)).toBe('on-the-way')
    expect(at(40)).toBe('delivered')
  })

  it('キャンセルは時刻に関係なくキャンセルのまま', () => {
    expect(getOrderStatus(makeOrder({ cancelled: true }), NOW)).toBe(
      'cancelled'
    )
  })

  it('残り分は切り上げ、0 分とは出さない', () => {
    expect(minutesUntil(minutesFromNow(11.2), NOW)).toBe(12)
    expect(minutesUntil(minutesFromNow(0.1), NOW)).toBe(1)
    expect(minutesUntil(minutesFromNow(-5), NOW)).toBe(1)
  })

  it('工程は現在地の前を済み、後をこれからにする', () => {
    expect(getTrackingSteps('on-the-way').map((s) => s.state)).toEqual([
      'done',
      'done',
      'current',
      'upcoming',
    ])
    expect(getTrackingSteps('delivered').every((s) => s.state === 'done')).toBe(
      true
    )
    expect(getTrackingSteps('cancelled')).toEqual([])
  })
})

describe('deliveryProgress（届くまでの道のりの位置）', () => {
  const order = makeOrder({
    placedAt: minutesFromNow(0),
    estimatedDelivery: minutesFromNow(40),
  })
  const at = (minutes: number) =>
    deliveryProgress(order, new Date(NOW.getTime() + minutes * 60_000))

  it('調理中はお店を出ていないので 0', () => {
    expect(at(0)).toBe(0)
    expect(at(40 * PREPARING_SHARE - 1)).toBe(0)
  })

  it('配達中は (r − PREPARING_SHARE) / (1 − PREPARING_SHARE) で進む', () => {
    expect(at(40 * PREPARING_SHARE)).toBeCloseTo(0, 6)
    const minutes = 30
    const r = minutes / 40
    expect(at(minutes)).toBeCloseTo(
      (r - PREPARING_SHARE) / (1 - PREPARING_SHARE),
      6
    )
    // 時間が経つほど届け先に近づく（戻らない）
    expect(at(35)).toBeGreaterThan(at(30))
    expect(at(39.9)).toBeLessThan(1)
  })

  it('配達済みは 1、キャンセルは 0', () => {
    expect(at(40)).toBe(1)
    expect(at(120)).toBe(1)
    expect(deliveryProgress(makeOrder({ cancelled: true }), NOW)).toBe(0)
  })

  it('注文の状態を道のりの段階に写す', () => {
    expect(JOURNEY_STAGE).toEqual({
      preparing: 'waiting',
      'on-the-way': 'moving',
      delivered: 'arrived',
      cancelled: 'stopped',
    })
  })
})

describe('orders', () => {
  it('見本の注文は開いた時刻を基準に、進行中と過去の両方を含む', () => {
    const statuses = buildSeedOrders(NOW).map((o) => getOrderStatus(o, NOW))
    expect(statuses).toContain('preparing')
    expect(statuses).toContain('on-the-way')
    expect(statuses).toContain('delivered')
    expect(statuses).toContain('cancelled')
  })

  it('見本の注文の合計は内訳の和と一致する', () => {
    for (const o of buildSeedOrders(NOW)) {
      expect(o.total).toBe(o.subtotal + o.deliveryFee + o.serviceFee + o.tip)
    }
  })

  it('入れた注文と見本を新しい順に並べる', () => {
    // 見本はモジュール読み込み時の実時刻が基準なので、ここも実時刻で作る
    const justNow = new Date(Date.now() + 60_000).toISOString()
    const merged = mergeOrders([makeOrder({ placedAt: justNow })])
    expect(merged[0].id).toBe('t1')
    const times = merged.map((o) => new Date(o.placedAt).getTime())
    expect([...times].sort((a, b) => b - a)).toEqual(times)
  })
})

describe('buildReorder', () => {
  it('いまのメニューの価格と数量でカートの中身を組む', () => {
    const result = buildReorder(makeOrder(), restaurants)
    expect(result?.restaurant.id).toBe('r1')
    expect(result?.items).toHaveLength(1)
    expect(result?.items[0]).toMatchObject({ id: 'm1', quantity: 2 })
    expect(result?.missing).toEqual([])
  })

  it('メニューから消えた品は入れずに名前を返す', () => {
    const result = buildReorder(
      makeOrder({
        items: [
          { id: 'i1', name: 'Salmon Nigiri Set', quantity: 1, price: 1 },
          { id: 'i2', name: 'Discontinued Roll', quantity: 1, price: 1 },
        ],
      }),
      restaurants
    )
    expect(result?.items.map((i) => i.name)).toEqual(['Salmon Nigiri Set'])
    expect(result?.missing).toEqual(['Discontinued Roll'])
  })

  it('店が無くなっていれば null', () => {
    expect(
      buildReorder(makeOrder({ restaurantId: 'gone' }), restaurants)
    ).toBeNull()
  })
})

describe('cart', () => {
  const [sushi, pizza] = restaurants
  beforeEach(() => useCartStore.getState().clearCart())

  it('同じ品を足すと数量が増え、点数と小計が追従する', () => {
    const { addItem } = useCartStore.getState()
    expect(addItem(sushi.menu[0], sushi)).toBe(true)
    expect(addItem(sushi.menu[0], sushi)).toBe(true)
    const state = useCartStore.getState()
    expect(state.items).toHaveLength(1)
    expect(selectItemCount(state)).toBe(2)
    expect(selectSubtotal(state)).toBe(sushi.menu[0].price * 2)
  })

  it('別の店の品は黙って入れ替えず、足さずに false を返す', () => {
    const { addItem } = useCartStore.getState()
    addItem(sushi.menu[0], sushi)
    expect(addItem(pizza.menu[0], pizza)).toBe(false)
    const state = useCartStore.getState()
    expect(state.restaurant?.id).toBe(sushi.id)
    expect(state.items).toHaveLength(1)
  })

  it('replaceWith は中身を捨てて新しい店で始め直す', () => {
    const { addItem, replaceWith } = useCartStore.getState()
    addItem(sushi.menu[0], sushi)
    replaceWith(pizza.menu[0], pizza)
    const state = useCartStore.getState()
    expect(state.restaurant?.id).toBe(pizza.id)
    expect(state.items.map((i) => i.id)).toEqual([pizza.menu[0].id])
  })

  it('数量を 0 にすると品が消え、空になれば店も外れる', () => {
    const { addItem, updateQuantity } = useCartStore.getState()
    addItem(sushi.menu[0], sushi)
    updateQuantity(sushi.menu[0].id, 0)
    const state = useCartStore.getState()
    expect(state.items).toEqual([])
    expect(state.restaurant).toBeNull()
  })
})
