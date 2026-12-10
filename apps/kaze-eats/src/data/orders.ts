import { create } from 'zustand'
import { persist } from 'zustand/middleware'

import { restaurants } from './restaurants'

import { calcTotals } from '~/utils/pricing'

export type OrderItem = {
  id: string
  name: string
  quantity: number
  price: number
}

export type DropOff = 'door' | 'meet'

export type Order = {
  id: string
  restaurantId: string
  restaurantName: string
  items: OrderItem[]
  subtotal: number
  deliveryFee: number
  serviceFee: number
  tip: number
  total: number
  /** 注文時刻（ISO） */
  placedAt: string
  /** 到着予定、または到着した時刻（ISO） */
  estimatedDelivery: string
  deliveryAddress: string
  dropOff: DropOff
  paymentLabel: string
  note?: string
  courierName?: string
  cancelled?: boolean
}

export const DEFAULT_ADDRESS = '1-2-3 Jingumae, Shibuya-ku, Tokyo'
export const DEFAULT_PAYMENT_LABEL = 'Visa ···· 4242'

type SeedOrder = Pick<
  Order,
  'id' | 'restaurantId' | 'restaurantName' | 'items' | 'cancelled'
> & {
  /** 進行中の注文: 「いま」から何分前に注文したか */
  placedMinutesAgo?: number
  /** 過去の注文: 何日前の何時（HH:mm）に注文したか */
  daysAgo?: number
  at?: string
  /** 注文から到着までの分数 */
  durationMinutes: number
  courierName?: string
  tip?: number
}

// 注文時刻は「いま」からの相対で持つ。日付を固定で書くと、開いた日に
// 関係なく同じ日の注文が並び、進行中の注文が何か月も配達中のままになる。
// 過去の注文は日数だけ相対にして時刻は固定する（分単位で相対にすると、
// 夜に開いたとき「昨日の午前 3 時に寿司を注文」になる）
const SEED_ORDERS: SeedOrder[] = [
  {
    id: 'o1',
    restaurantId: 'r1',
    restaurantName: 'Sakura Sushi',
    items: [
      { id: 'i1', name: 'Salmon Nigiri Set', quantity: 1, price: 1580 },
      { id: 'i2', name: 'Dragon Roll', quantity: 1, price: 1280 },
      { id: 'i3', name: 'Miso Soup', quantity: 2, price: 280 },
    ],
    daysAgo: 1,
    at: '12:30',
    durationMinutes: 35,
    courierName: 'Kenji Tanaka',
    tip: 100,
  },
  {
    id: 'o2',
    restaurantId: 'r4',
    restaurantName: 'Seoul Kitchen',
    items: [
      { id: 'i4', name: 'Bibimbap', quantity: 2, price: 1080 },
      { id: 'i5', name: 'Korean Fried Chicken', quantity: 1, price: 1280 },
    ],
    placedMinutesAgo: 23,
    durationMinutes: 35,
    courierName: 'Yuki Sato',
  },
  {
    id: 'o3',
    restaurantId: 'r2',
    restaurantName: 'Napoli Pizza House',
    items: [
      { id: 'i6', name: 'Margherita Pizza', quantity: 1, price: 1380 },
      { id: 'i7', name: 'Carbonara', quantity: 1, price: 1280 },
      { id: 'i8', name: 'Tiramisu', quantity: 1, price: 680 },
    ],
    placedMinutesAgo: 6,
    durationMinutes: 35,
  },
  {
    id: 'o4',
    restaurantId: 'r5',
    restaurantName: 'Burger Lab',
    items: [
      { id: 'i9', name: 'Double Bacon Burger', quantity: 2, price: 1380 },
      { id: 'i10', name: 'Truffle Fries', quantity: 1, price: 580 },
      { id: 'i11', name: 'Milkshake', quantity: 2, price: 580 },
    ],
    daysAgo: 3,
    at: '19:00',
    durationMinutes: 20,
    courierName: 'Haruto Ito',
    tip: 100,
  },
  {
    id: 'o5',
    restaurantId: 'r7',
    restaurantName: 'Sweet Tooth Bakery',
    items: [
      { id: 'i12', name: 'Matcha Cheesecake', quantity: 2, price: 680 },
      { id: 'i13', name: 'Strawberry Shortcake', quantity: 1, price: 780 },
    ],
    daysAgo: 4,
    at: '15:30',
    durationMinutes: 35,
    courierName: 'Mika Watanabe',
  },
  {
    id: 'o6',
    restaurantId: 'r3',
    restaurantName: 'Dragon Palace',
    items: [
      { id: 'i14', name: 'Peking Duck', quantity: 1, price: 2480 },
      { id: 'i15', name: 'Xiaolongbao (6pc)', quantity: 2, price: 980 },
    ],
    daysAgo: 5,
    at: '18:15',
    durationMinutes: 30,
    cancelled: true,
  },
  {
    id: 'o7',
    restaurantId: 'r8',
    restaurantName: 'Taro Ramen',
    items: [
      { id: 'i16', name: 'Tonkotsu Ramen', quantity: 1, price: 1080 },
      { id: 'i17', name: 'Gyoza (6pc)', quantity: 1, price: 480 },
      { id: 'i18', name: 'Karaage', quantity: 1, price: 580 },
    ],
    daysAgo: 6,
    at: '12:00',
    durationMinutes: 25,
    courierName: 'Aoi Nakamura',
  },
  {
    id: 'o8',
    restaurantId: 'r6',
    restaurantName: 'Green Bowl Cafe',
    items: [
      { id: 'i19', name: 'Acai Bowl', quantity: 1, price: 980 },
      { id: 'i20', name: 'Matcha Latte', quantity: 1, price: 480 },
    ],
    daysAgo: 7,
    at: '08:30',
    durationMinutes: 30,
    courierName: 'Sakura Yoshida',
  },
]

const MS_PER_MINUTE = 60_000

const sumItems = (items: OrderItem[]) =>
  items.reduce((sum, item) => sum + item.price * item.quantity, 0)

const seedPlacedAt = (seed: SeedOrder, now: Date) => {
  if (seed.daysAgo === undefined || seed.at === undefined) {
    return now.getTime() - (seed.placedMinutesAgo ?? 0) * MS_PER_MINUTE
  }
  const [hours, minutes] = seed.at.split(':').map(Number)
  return new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() - seed.daysAgo,
    hours,
    minutes
  ).getTime()
}

const buildSeedOrder = (seed: SeedOrder, now: Date): Order => {
  const restaurant = restaurants.find((r) => r.id === seed.restaurantId)
  const totals = calcTotals({
    subtotal: sumItems(seed.items),
    baseDeliveryFee: restaurant?.deliveryFee ?? 0,
    // 済んだ注文に最低注文額の判定は要らない
    minOrder: 0,
    tip: seed.tip,
  })
  const placed = seedPlacedAt(seed, now)
  return {
    id: seed.id,
    restaurantId: seed.restaurantId,
    restaurantName: seed.restaurantName,
    items: seed.items,
    subtotal: totals.subtotal,
    deliveryFee: totals.deliveryFee,
    serviceFee: totals.serviceFee,
    tip: totals.tip,
    total: totals.total,
    placedAt: new Date(placed).toISOString(),
    estimatedDelivery: new Date(
      placed + seed.durationMinutes * MS_PER_MINUTE
    ).toISOString(),
    deliveryAddress: DEFAULT_ADDRESS,
    dropOff: 'door',
    paymentLabel: DEFAULT_PAYMENT_LABEL,
    courierName: seed.courierName,
    cancelled: seed.cancelled,
  }
}

/** 見本の注文履歴を、渡した時刻を基準に組み立てる */
export const buildSeedOrders = (now: Date): Order[] =>
  SEED_ORDERS.map((seed) => buildSeedOrder(seed, now))

const seedOrders = buildSeedOrders(new Date())

/** この端末で入れる注文の最初の番号。見本の注文（o1…）と重ならない形にする */
const FIRST_ORDER_NUMBER = 1042

const COURIER_NAMES = ['Ren Kobayashi', 'Hina Mori', 'Sota Ishii', 'Mei Ogawa']

export type NewOrderInput = Omit<
  Order,
  'id' | 'placedAt' | 'estimatedDelivery' | 'courierName' | 'cancelled'
> & {
  /** 到着までの見込み分数 */
  etaMinutes: number
}

type OrderStore = {
  /** この端末で入れた注文（新しい順） */
  placed: Order[]
  placeOrder: (input: NewOrderInput, now?: Date) => Order
}

export const useOrderStore = create<OrderStore>()(
  persist(
    (set, get) => ({
      placed: [],
      placeOrder: ({ etaMinutes, ...input }, now = new Date()) => {
        const count = get().placed.length
        const order: Order = {
          ...input,
          id: `ke${FIRST_ORDER_NUMBER + count}`,
          placedAt: now.toISOString(),
          estimatedDelivery: new Date(
            now.getTime() + etaMinutes * MS_PER_MINUTE
          ).toISOString(),
          courierName: COURIER_NAMES[count % COURIER_NAMES.length],
        }
        set({ placed: [order, ...get().placed] })
        return order
      },
    }),
    { name: 'kaze-eats-orders' }
  )
)

/** 入れた注文と見本の履歴を合わせ、新しい順に並べる */
export const mergeOrders = (placed: Order[]): Order[] =>
  [...placed, ...seedOrders].sort(
    (a, b) => new Date(b.placedAt).getTime() - new Date(a.placedAt).getTime()
  )

export const useOrders = (): Order[] => {
  const placed = useOrderStore((s) => s.placed)
  return mergeOrders(placed)
}

/** 注文番号の表示（#O1）。内部 ID をそのまま見せず大文字にそろえる */
export const formatOrderNumber = (id: string) => `#${id.toUpperCase()}`
