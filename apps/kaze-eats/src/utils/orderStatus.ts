import BlockIcon from '@mui/icons-material/Block'
import CheckCircleIcon from '@mui/icons-material/CheckCircle'
import DeliveryDiningIcon from '@mui/icons-material/DeliveryDining'
import SoupKitchenIcon from '@mui/icons-material/SoupKitchen'
import { createElement, type ReactElement } from 'react'

import type { JourneyStage } from '@/components/spatial/journey/journeyTypes'
import type { StatusTone } from '@/components/ui/status-badge'

import type { Order } from '~/data/orders'

export type OrderStatus = 'preparing' | 'on-the-way' | 'delivered' | 'cancelled'

export type Tone = StatusTone

export interface StatusMeta {
  label: string
  tone: Tone
  /** 状態を表す絵。同じ状態には画面をまたいで同じ絵を使う */
  icon?: ReactElement
}

/**
 * 状態の表示名と色調。画面ごとに書かず、ここだけを見る。
 * 配達済みは「終わったこと」なので目立たせない（neutral）。
 * 色を使うのは、いま動いている注文と、うまくいかなかった注文だけ
 */
export const ORDER_STATUS_META: Record<OrderStatus, StatusMeta> = {
  preparing: {
    label: 'Preparing',
    tone: 'warning',
    icon: createElement(SoupKitchenIcon),
  },
  'on-the-way': {
    label: 'On the way',
    tone: 'info',
    icon: createElement(DeliveryDiningIcon),
  },
  delivered: {
    label: 'Delivered',
    tone: 'neutral',
    icon: createElement(CheckCircleIcon),
  },
  cancelled: {
    label: 'Cancelled',
    tone: 'error',
    icon: createElement(BlockIcon),
  },
}

/** 注文から到着までのうち、調理に充てる割合。これを過ぎたら配達中とみなす */
export const PREPARING_SHARE = 0.45

/**
 * 注文の現在の状態を時刻から決める。
 *
 * 状態をデータに固定で持つと、開いた時刻に関係なく「配達中」のまま
 * 止まった注文になる。注文時刻と到着予定から求めれば、時間が経つと
 * 調理中 → 配達中 → 配達済みへ自然に進む
 */
export const getOrderStatus = (order: Order, now: Date): OrderStatus => {
  if (order.cancelled) return 'cancelled'
  const placed = new Date(order.placedAt).getTime()
  const eta = new Date(order.estimatedDelivery).getTime()
  const current = now.getTime()
  if (current >= eta) return 'delivered'
  const span = eta - placed
  if (span <= 0) return 'delivered'
  return (current - placed) / span >= PREPARING_SHARE
    ? 'on-the-way'
    : 'preparing'
}

/** 注文の時間のうち、どこまで経ったか（0〜1）。注文時刻が 0、到着予定が 1 */
const elapsedRatio = (order: Order, now: Date) => {
  const placed = new Date(order.placedAt).getTime()
  const eta = new Date(order.estimatedDelivery).getTime()
  const span = eta - placed
  if (span <= 0) return 1
  return Math.min(1, Math.max(0, (now.getTime() - placed) / span))
}

/**
 * 届くまでの道のりの位置（0 = お店、1 = 届け先）。
 *
 * 調理中はまだお店を出ていないので 0。配達中は、調理に充てた時間
 * （PREPARING_SHARE）を除いた残りの時間の経過で進める。
 * 届いたら 1。キャンセルは動いていないので 0 に置く
 */
export const deliveryProgress = (order: Order, now: Date): number => {
  const status = getOrderStatus(order, now)
  if (status === 'delivered') return 1
  if (status !== 'on-the-way') return 0
  const r = elapsedRatio(order, now)
  return Math.min(1, Math.max(0, (r - PREPARING_SHARE) / (1 - PREPARING_SHARE)))
}

/** 注文の状態を、道のりの図（JourneyScene）の段階に写す */
export const JOURNEY_STAGE: Record<OrderStatus, JourneyStage> = {
  preparing: 'waiting',
  'on-the-way': 'moving',
  delivered: 'arrived',
  cancelled: 'stopped',
}

export const isActiveStatus = (status: OrderStatus) =>
  status === 'preparing' || status === 'on-the-way'

/** 到着までの残り分。端数は切り上げる（「あと 0 分」と出さない） */
export const minutesUntil = (iso: string, now: Date) =>
  Math.max(1, Math.ceil((new Date(iso).getTime() - now.getTime()) / 60_000))

export interface TrackingStep {
  id: 'placed' | 'preparing' | 'on-the-way' | 'delivered'
  label: string
  state: 'done' | 'current' | 'upcoming'
}

const STEP_ORDER: TrackingStep['id'][] = [
  'placed',
  'preparing',
  'on-the-way',
  'delivered',
]

const STEP_LABELS: Record<TrackingStep['id'], string> = {
  placed: 'Order placed',
  preparing: 'Preparing your order',
  'on-the-way': 'On the way',
  delivered: 'Delivered',
}

/**
 * 追跡画面に出す工程。
 * 配達済みは全工程が済み。キャンセルは工程を出さないので空を返す
 */
export const getTrackingSteps = (status: OrderStatus): TrackingStep[] => {
  if (status === 'cancelled') return []
  const currentIndex = STEP_ORDER.indexOf(status)
  return STEP_ORDER.map((id, index) => ({
    id,
    label: STEP_LABELS[id],
    state:
      status === 'delivered' || index < currentIndex
        ? 'done'
        : index === currentIndex
          ? 'current'
          : 'upcoming',
  }))
}
