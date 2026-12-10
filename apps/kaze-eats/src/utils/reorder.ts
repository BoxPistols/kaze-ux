import type { CartItem } from '~/data/cart'
import type { Order } from '~/data/orders'
import type { Restaurant } from '~/data/restaurants'

export interface ReorderResult {
  restaurant: Restaurant
  items: CartItem[]
  /** いまのメニューに無く、カートへ入れられなかった品の名前 */
  missing: string[]
}

/**
 * 過去の注文を、いまのメニューに照らしてカートの中身に組み直す。
 *
 * 注文時の価格ではなく現在の価格を使う。古い価格のまま入れると、
 * チェックアウトで金額が変わって見える。メニューから消えた品は
 * 入れずに名前を返し、呼び出し側が利用者に伝える
 */
export const buildReorder = (
  order: Order,
  restaurants: readonly Restaurant[]
): ReorderResult | null => {
  const restaurant = restaurants.find((r) => r.id === order.restaurantId)
  if (!restaurant) return null

  const items: CartItem[] = []
  const missing: string[] = []
  for (const ordered of order.items) {
    const menuItem = restaurant.menu.find((m) => m.name === ordered.name)
    if (menuItem) items.push({ ...menuItem, quantity: ordered.quantity })
    else missing.push(ordered.name)
  }
  return { restaurant, items, missing }
}
