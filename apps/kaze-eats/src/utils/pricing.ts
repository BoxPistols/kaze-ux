/**
 * 注文金額の計算。
 *
 * カート・チェックアウト・レシートが同じ式を使う。画面ごとに足し算を
 * 書くと、手数料を足した画面と足していない画面で合計がずれる
 */

/** この小計以上で配達料を無料にする */
export const FREE_DELIVERY_THRESHOLD = 3000
/** サービス料率（小計に対して） */
export const SERVICE_FEE_RATE = 0.05
/** サービス料の上限 */
export const SERVICE_FEE_MAX = 350
/** サービス料を丸める単位 */
const SERVICE_FEE_STEP = 10

/** 配達員へのチップの選択肢（円）。0 は「なし」 */
export const TIP_OPTIONS = [0, 100, 200, 300] as const

export interface PricingInput {
  subtotal: number
  /** 店舗の配達料（無料条件を適用する前） */
  baseDeliveryFee: number
  /** 店舗の最低注文額 */
  minOrder: number
  tip?: number
}

export interface OrderTotals {
  subtotal: number
  deliveryFee: number
  /** 無料条件で配達料が 0 になったか */
  freeDelivery: boolean
  serviceFee: number
  tip: number
  total: number
  /** 最低注文額までの不足。0 なら注文できる */
  minOrderShortfall: number
  /** 配達料無料までの不足。0 なら適用済み */
  freeDeliveryShortfall: number
}

export const calcServiceFee = (subtotal: number) => {
  const raw = subtotal * SERVICE_FEE_RATE
  const rounded = Math.round(raw / SERVICE_FEE_STEP) * SERVICE_FEE_STEP
  return Math.min(rounded, SERVICE_FEE_MAX)
}

export const calcTotals = ({
  subtotal,
  baseDeliveryFee,
  minOrder,
  tip = 0,
}: PricingInput): OrderTotals => {
  const freeDelivery = subtotal >= FREE_DELIVERY_THRESHOLD
  const deliveryFee = freeDelivery ? 0 : baseDeliveryFee
  const serviceFee = calcServiceFee(subtotal)
  return {
    subtotal,
    deliveryFee,
    freeDelivery,
    serviceFee,
    tip,
    total: subtotal + deliveryFee + serviceFee + tip,
    minOrderShortfall: Math.max(0, minOrder - subtotal),
    freeDeliveryShortfall: Math.max(0, FREE_DELIVERY_THRESHOLD - subtotal),
  }
}
