/**
 * 荷物の台帳（画面で変わる状態）
 *
 * 追加・担当の付け替え・詳細の開閉をここに集める。走行の再現
 * （simulation.ts）は初期データのルートを使うので、台帳とは切り離している
 */
import { create } from 'zustand'

import {
  SHIPMENTS,
  type Customer,
  type DelayReason,
  type HandoverMethod,
  type Shipment,
} from './logistics'

import { estimateFee, localDay } from '~/utils/shipment'
import { canChooseHandover } from '~/utils/tracking'

export interface NewShipmentInput {
  contents: string
  senderCompany: string
  receiverCompany: string
  /** 届け先の電話番号。受け取る人が受け取り方法を変えるときの確認に使う */
  receiverPhone?: string
  originHub: string
  destinationHub: string
  weight: number
  priority: Shipment['priority']
  specialInstructions: string
}

/** 優先度ごとの納期（受付日からの日数） */
const LEAD_DAYS: Record<Shipment['priority'], number> = {
  same_day: 0,
  express: 1,
  standard: 3,
}

const PICKUP_HOUR = 9

/** 台帳に無い会社を、連絡先が未登録の荷主として扱う */
const adHocCustomer = (
  id: string,
  company: string,
  type: Customer['type'],
  phone = ''
): Customer => ({
  id,
  name: '',
  company: company.trim() || '未登録',
  phone: phone.trim(),
  email: '',
  address: '',
  city: '',
  type,
  contractType: 'spot',
  creditLimit: 0,
})

/** 既存の番号と重ならない連番を返す */
const nextSequence = (shipments: Shipment[]): number =>
  shipments.reduce((max, s) => {
    const n = Number(s.id.replace(/\D/g, ''))
    return Number.isFinite(n) && n > max ? n : max
  }, 0) + 1

export const buildShipment = (
  input: NewShipmentInput,
  existing: Shipment[],
  now: Date
): Shipment => {
  const seq = nextSequence(existing)
  const id = `S${String(seq).padStart(3, '0')}`
  const day = localDay(now)
  const due = new Date(now)
  due.setDate(due.getDate() + LEAD_DAYS[input.priority])
  const pickup = new Date(now)
  pickup.setHours(PICKUP_HOUR, 0, 0, 0)
  // 当日の集荷時刻を過ぎていたら翌日に回す
  if (pickup.getTime() <= now.getTime()) pickup.setDate(pickup.getDate() + 1)
  const fee = estimateFee(input)
  return {
    id,
    trackingNo: `KL-${day.replace(/-/g, '')}-${String(seq).padStart(4, '0')}`,
    sender: adHocCustomer(`${id}-from`, input.senderCompany, 'sender'),
    receiver: adHocCustomer(
      `${id}-to`,
      input.receiverCompany,
      'receiver',
      input.receiverPhone
    ),
    originHub: input.originHub,
    destinationHub: input.destinationHub,
    currentHub: input.originHub,
    driver: null,
    status: 'awaiting_pickup',
    weight: input.weight,
    dimensions: '',
    contents: input.contents.trim(),
    priority: input.priority,
    // cost は請求総額と同じ値で持つ（内訳は ...fee 側）
    cost: fee.totalFee,
    createdAt: day,
    estimatedDelivery: localDay(due),
    deliveredAt: null,
    scheduledPickup: pickup.toISOString(),
    actualPickup: null,
    specialInstructions: input.specialInstructions.trim(),
    insuranceValue: 0,
    paymentMethod: 'prepaid',
    ...fee,
  }
}

interface ShipmentState {
  shipments: Shipment[]
  /** 詳細を開いている荷物 */
  selectedId: string | null
  open: (id: string) => void
  close: () => void
  add: (input: NewShipmentInput) => Shipment
  /** 担当を付け替える。null で未割当に戻す */
  assign: (shipmentId: string, driverId: string | null) => void
  /** 車両が荷物を載せて出発した */
  depart: (shipmentId: string, now: Date) => void
  /** 受け取る人が受け取り方法を選んだ。届け終えた荷物には効かない */
  requestHandover: (shipmentId: string, method: HandoverMethod) => void
  /** 届け先で荷下ろしが終わった */
  deliver: (shipmentId: string, now: Date) => void
  /** 遅れの理由を記録する。null で取り消す */
  setDelayReason: (shipmentId: string, reason: DelayReason | null) => void
  reset: () => void
}

export const useShipments = create<ShipmentState>((set, get) => ({
  shipments: SHIPMENTS,
  selectedId: null,
  open: (id) => set({ selectedId: id }),
  close: () => set({ selectedId: null }),
  add: (input) => {
    const shipment = buildShipment(input, get().shipments, new Date())
    // 新しい荷物を先頭に置く。追加した直後に一覧で見つけられる
    set((s) => ({ shipments: [shipment, ...s.shipments] }))
    return shipment
  },
  assign: (shipmentId, driverId) =>
    set((s) => ({
      shipments: s.shipments.map((sh) =>
        sh.id === shipmentId ? { ...sh, driver: driverId } : sh
      ),
    })),
  depart: (shipmentId, now) =>
    set((s) => ({
      shipments: s.shipments.map((sh) =>
        sh.id === shipmentId
          ? {
              ...sh,
              status: 'in_transit',
              actualPickup: sh.actualPickup ?? now.toISOString(),
            }
          : sh
      ),
    })),
  requestHandover: (shipmentId, method) =>
    set((s) => {
      const target = s.shipments.find((sh) => sh.id === shipmentId)
      // 変わらないときは台帳を作り直さない（ほかのタブへの知らせも出さない）
      if (
        !target ||
        !canChooseHandover(target) ||
        target.handoverRequest === method
      ) {
        return s
      }
      return {
        shipments: s.shipments.map((sh) =>
          sh.id === shipmentId ? { ...sh, handoverRequest: method } : sh
        ),
      }
    }),
  deliver: (shipmentId, now) =>
    set((s) => ({
      shipments: s.shipments.map((sh) => {
        if (sh.id !== shipmentId) return sh
        // 受け取る人が選んだ方法で渡す。選んでいなければ対面
        const method = sh.handoverRequest ?? 'in_person'
        return {
          ...sh,
          status: 'delivered',
          currentHub: sh.destinationHub,
          deliveredAt: localDay(now),
          proof: {
            method,
            // 受取人が居るのは対面のときだけ。画面から追加した荷物は
            // 担当者名が空なので、空文字でなく「無い」として持つ
            receivedBy:
              method === 'in_person' ? sh.receiver.name || null : null,
            at: now.toISOString(),
          },
        }
      }),
    })),
  setDelayReason: (shipmentId, reason) =>
    set((s) => ({
      shipments: s.shipments.map((sh) =>
        sh.id === shipmentId ? { ...sh, delayReason: reason ?? undefined } : sh
      ),
    })),
  reset: () => set({ shipments: SHIPMENTS, selectedId: null }),
}))
