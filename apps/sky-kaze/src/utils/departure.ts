/**
 * 出発前点検。車両ごとに「走らせてよいか」を確かめる。
 *
 * 点検は車両 1 台ずつ行うもの（アルコール検査は本人、日常点検はその車両）なので、
 * 全体で 1 枚のチェックリストにはしない
 */
import { isClosed, shipmentStage, sortByUrgency } from './shipment'

import type { Driver, Shipment } from '~/data/logistics'

export interface DepartureCheck {
  id: 'alcohol' | 'vehicle' | 'cargo'
  label: string
  note: string
}

export const DEPARTURE_CHECKS: DepartureCheck[] = [
  {
    id: 'alcohol',
    label: 'アルコール検査',
    note: '検知器の数値と本人確認を記録',
  },
  {
    id: 'vehicle',
    label: '車両の日常点検',
    note: '燃料・タイヤ・ブレーキ・灯火',
  },
  {
    id: 'cargo',
    label: '積荷と伝票の照合',
    note: '送り状と荷物の数を突き合わせる',
  },
]

/** 出発する車両 1 台分 */
export interface Departure {
  driver: Driver
  /** この車両が運ぶ荷物。先に届ける順 */
  shipments: Shipment[]
}

/** 今日走らせる車両。勤務外を除き、運ぶ荷物を持つ車両だけ */
export const departures = (
  drivers: Driver[],
  shipments: Shipment[],
  today: string
): Departure[] =>
  drivers
    .filter((d) => d.status !== 'off_duty')
    .map((driver) => ({
      driver,
      shipments: sortByUrgency(
        shipments.filter((s) => s.driver === driver.id && !isClosed(s)),
        today
      ),
    }))
    .filter((d) => d.shipments.length > 0)

export const checkKey = (driverId: string, checkId: DepartureCheck['id']) =>
  `${driverId}:${checkId}`

/** その車両の点検が済んだ数 */
export const checkedCount = (driverId: string, checked: Set<string>): number =>
  DEPARTURE_CHECKS.filter((c) => checked.has(checkKey(driverId, c.id))).length

export const isCleared = (driverId: string, checked: Set<string>): boolean =>
  checkedCount(driverId, checked) === DEPARTURE_CHECKS.length

/** 点検が済んでいない車両 */
export const pendingDepartures = (
  list: Departure[],
  checked: Set<string>
): Departure[] => list.filter((d) => !isCleared(d.driver.id, checked))

export type CargoCaution = '温度管理' | '割れ物' | '精密機器' | '火気厳禁'

/** 積荷の扱いで気を付けること。特記事項から拾う */
export const cargoCautions = (shipments: Shipment[]): CargoCaution[] => {
  const text = shipments.map((s) => s.specialInstructions).join(' ')
  const cautions: CargoCaution[] = []
  if (/冷凍|冷蔵|℃/.test(text)) cautions.push('温度管理')
  if (/割れ物|天地無用/.test(text)) cautions.push('割れ物')
  if (/精密|衝撃/.test(text)) cautions.push('精密機器')
  if (/火気/.test(text)) cautions.push('火気厳禁')
  return cautions
}

/** 出発前の車両の状況。荷物の割当から決める */
export type DutyStatus = 'off_duty' | 'break' | 'on_route' | 'ready' | 'free'

export const dutyStatus = (
  driver: Pick<Driver, 'id' | 'status'>,
  shipments: Shipment[]
): DutyStatus => {
  if (driver.status === 'off_duty') return 'off_duty'
  if (driver.status === 'break') return 'break'
  const mine = shipments.filter((s) => s.driver === driver.id && !isClosed(s))
  if (mine.some((s) => shipmentStage(s) === 'moving')) return 'on_route'
  return mine.length > 0 ? 'ready' : 'free'
}
