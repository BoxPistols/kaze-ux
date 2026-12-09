import { create } from 'zustand'
import { persist } from 'zustand/middleware'

import type { MenuItem, Restaurant } from './restaurants'

export type CartItem = MenuItem & {
  quantity: number
}

/** カートが覚えておく店舗の情報。料金計算と表示に要るものだけ持つ */
export type CartRestaurant = Pick<
  Restaurant,
  'id' | 'name' | 'deliveryFee' | 'minOrder' | 'deliveryTime'
>

type CartStore = {
  items: CartItem[]
  restaurant: CartRestaurant | null
  /**
   * 品を 1 つ足す。別の店の品が入っているときは足さずに false を返す。
   * 黙って中身を入れ替えると、選んだ品が知らないうちに消える
   */
  addItem: (item: MenuItem, restaurant: CartRestaurant) => boolean
  /** カートを空にしてから、この店の品で始め直す */
  replaceWith: (item: MenuItem, restaurant: CartRestaurant) => void
  /** 過去の注文の中身でカートを置き換える */
  setItems: (items: CartItem[], restaurant: CartRestaurant) => void
  removeItem: (itemId: string) => void
  updateQuantity: (itemId: string, quantity: number) => void
  clearCart: () => void
}

const toCartRestaurant = (r: CartRestaurant): CartRestaurant => ({
  id: r.id,
  name: r.name,
  deliveryFee: r.deliveryFee,
  minOrder: r.minOrder,
  deliveryTime: r.deliveryTime,
})

export const useCartStore = create<CartStore>()(
  persist(
    (set, get) => ({
      items: [],
      restaurant: null,

      addItem: (item, restaurant) => {
        const { items, restaurant: current } = get()
        if (current && current.id !== restaurant.id && items.length > 0) {
          return false
        }
        const existing = items.find((i) => i.id === item.id)
        set({
          items: existing
            ? items.map((i) =>
                i.id === item.id ? { ...i, quantity: i.quantity + 1 } : i
              )
            : [...items, { ...item, quantity: 1 }],
          restaurant: toCartRestaurant(restaurant),
        })
        return true
      },

      replaceWith: (item, restaurant) =>
        set({
          items: [{ ...item, quantity: 1 }],
          restaurant: toCartRestaurant(restaurant),
        }),

      setItems: (items, restaurant) =>
        set({ items, restaurant: toCartRestaurant(restaurant) }),

      removeItem: (itemId) => {
        const items = get().items.filter((i) => i.id !== itemId)
        set({ items, restaurant: items.length === 0 ? null : get().restaurant })
      },

      updateQuantity: (itemId, quantity) => {
        if (quantity <= 0) {
          get().removeItem(itemId)
          return
        }
        set({
          items: get().items.map((i) =>
            i.id === itemId ? { ...i, quantity } : i
          ),
        })
      },

      clearCart: () => set({ items: [], restaurant: null }),
    }),
    // 画面を閉じてもカートを残す。選び直しをさせない
    { name: 'kaze-eats-cart' }
  )
)

/** カート内の点数（数量の合計） */
export const selectItemCount = (s: Pick<CartStore, 'items'>) =>
  s.items.reduce((sum, i) => sum + i.quantity, 0)

/** カートの小計 */
export const selectSubtotal = (s: Pick<CartStore, 'items'>) =>
  s.items.reduce((sum, i) => sum + i.price * i.quantity, 0)
