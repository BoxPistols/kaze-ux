import { describe, expect, it } from 'vitest'

import { DRIVERS, SHIPMENTS, type Shipment } from '~/data/logistics'
import {
  DEPARTURE_CHECKS,
  cargoCautions,
  checkKey,
  checkedCount,
  departures,
  dutyStatus,
  isCleared,
  pendingDepartures,
} from '~/utils/departure'

const today = '2026-12-10'
const make = (over: Partial<Shipment>): Shipment => ({
  ...SHIPMENTS[0],
  ...over,
})

describe('departures', () => {
  it('運ぶ荷物を持つ車両だけが並ぶ', () => {
    const list = departures(DRIVERS, SHIPMENTS, today)
    // D001・D002・D003 が未完了の荷物を持つ。D004・D005 は荷物なし、D006 は勤務外
    expect(list.map((d) => d.driver.id)).toEqual(['D001', 'D002', 'D003'])
  })

  it('勤務外の車両は荷物を持っていても走らせない', () => {
    const shipments = [make({ id: 'A', driver: 'D006', status: 'at_hub' })]
    expect(departures(DRIVERS, shipments, today)).toEqual([])
  })

  it('配達済みの荷物しか無い車両は並ばない', () => {
    const shipments = [make({ id: 'A', driver: 'D001', status: 'delivered' })]
    expect(departures(DRIVERS, shipments, today)).toEqual([])
  })

  it('荷物は先に届ける順に並ぶ', () => {
    const d001 = departures(DRIVERS, SHIPMENTS, today).find(
      (d) => d.driver.id === 'D001'
    )
    expect(d001?.shipments.map((s) => s.id)).toEqual(['S001', 'S008'])
  })
})

describe('点検の進み具合', () => {
  it('3 項目すべて済むとその車両は出発できる', () => {
    const checked = new Set<string>()
    expect(isCleared('D001', checked)).toBe(false)
    for (const c of DEPARTURE_CHECKS) checked.add(checkKey('D001', c.id))
    expect(checkedCount('D001', checked)).toBe(3)
    expect(isCleared('D001', checked)).toBe(true)
    // 他の車両の点検には数えない
    expect(checkedCount('D002', checked)).toBe(0)
  })

  it('点検の済んでいない車両だけを返す', () => {
    const list = departures(DRIVERS, SHIPMENTS, today)
    const checked = new Set(DEPARTURE_CHECKS.map((c) => checkKey('D001', c.id)))
    checked.add(checkKey('D002', 'alcohol'))
    expect(pendingDepartures(list, checked).map((d) => d.driver.id)).toEqual([
      'D002',
      'D003',
    ])
  })
})

describe('cargoCautions', () => {
  it('特記事項から扱いの注意を拾う', () => {
    expect(
      cargoCautions([
        make({ specialInstructions: '冷凍車必須 -18℃以下厳守。' }),
        make({ specialInstructions: '天地無用。割れ物注意。' }),
      ])
    ).toEqual(['温度管理', '割れ物'])
  })

  it('注意が無ければ空', () => {
    expect(
      cargoCautions([make({ specialInstructions: '常温輸送可。' })])
    ).toEqual([])
  })
})

describe('dutyStatus', () => {
  const driver = (id: string) => DRIVERS.find((d) => d.id === id)!

  it('輸送中の荷物を持てば運行中、出荷待ちだけなら出発待ち、無ければ空き', () => {
    expect(
      dutyStatus(driver('D003'), [
        make({ driver: 'D003', status: 'in_transit' }),
      ])
    ).toBe('on_route')
    expect(
      dutyStatus(driver('D003'), [
        make({ driver: 'D003', status: 'awaiting_pickup' }),
      ])
    ).toBe('ready')
    expect(dutyStatus(driver('D003'), [])).toBe('free')
  })

  it('勤務外・休憩中は荷物に関わらずそのまま', () => {
    const shipments = [make({ driver: 'D006', status: 'awaiting_pickup' })]
    expect(dutyStatus(driver('D006'), shipments)).toBe('off_duty')
    expect(dutyStatus(driver('D004'), [])).toBe('break')
  })
})
