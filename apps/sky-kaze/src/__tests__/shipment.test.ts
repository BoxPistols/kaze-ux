import { describe, expect, it } from 'vitest'

import { DRIVERS, SHIPMENTS, type Shipment } from '~/data/logistics'
import { buildShipment, useShipments } from '~/data/shipmentStore'
import {
  EMPTY_SHIPMENT_FILTER,
  checkAssign,
  deliveredInRun,
  delayBreakdown,
  deliveredOnTime,
  deliveryRecord,
  deliveryRisk,
  driverLoad,
  estimateFee,
  filterShipments,
  hubCity,
  hubDistanceKm,
  isReassignable,
  lateWithoutReason,
  localDay,
  nextShipmentFor,
  onTimeRate,
  routeLabel,
  shipmentMilestones,
  routeStage,
  shipmentStage,
  sortByUrgency,
  unassignedShipments,
} from '~/utils/shipment'

const base = SHIPMENTS[0]
const make = (over: Partial<Shipment>): Shipment => ({ ...base, ...over })

describe('地名の表示', () => {
  it('拠点コードを地名にする', () => {
    expect(hubCity('TKY-C')).toBe('東京')
    expect(routeLabel({ originHub: 'TKY-C', destinationHub: 'NGY-C' })).toBe(
      '東京 → 名古屋'
    )
  })

  it('未登録のコードはそのまま返す', () => {
    expect(hubCity('XXX-9')).toBe('XXX-9')
  })
})

describe('deliveryRisk', () => {
  const today = '2026-12-10'

  it('納期を過ぎた未配達は遅延', () => {
    expect(
      deliveryRisk(
        make({ status: 'in_transit', estimatedDelivery: '2026-12-09' }),
        today
      )
    ).toBe('late')
  })

  it('当日が納期なら本日納期', () => {
    expect(
      deliveryRisk(
        make({ status: 'in_transit', estimatedDelivery: '2026-12-10' }),
        today
      )
    ).toBe('due_today')
  })

  it('配達済み・返送は納期の判定から外す', () => {
    expect(
      deliveryRisk(
        make({ status: 'delivered', estimatedDelivery: '2026-12-01' }),
        today
      )
    ).toBe('done')
    expect(
      deliveryRisk(
        make({ status: 'returned', estimatedDelivery: '2026-12-01' }),
        today
      )
    ).toBe('done')
  })
})

describe('納期遵守', () => {
  it('納期当日までの配達は遵守', () => {
    expect(
      deliveredOnTime({
        deliveredAt: '2026-12-10',
        estimatedDelivery: '2026-12-10',
      })
    ).toBe(true)
    expect(
      deliveredOnTime({
        deliveredAt: '2026-12-11',
        estimatedDelivery: '2026-12-10',
      })
    ).toBe(false)
  })

  it('配達済みが無ければ率は null（0% と区別する）', () => {
    expect(onTimeRate([make({ deliveredAt: null })])).toBeNull()
  })

  it('配達済みだけで率を出す', () => {
    expect(
      onTimeRate([
        make({ deliveredAt: '2026-12-10', estimatedDelivery: '2026-12-10' }),
        make({ deliveredAt: '2026-12-12', estimatedDelivery: '2026-12-10' }),
        make({ deliveredAt: null }),
      ])
    ).toBe(50)
  })
})

describe('shipmentMilestones', () => {
  it('集荷待ちは「集荷」が現在地で、時刻は予定', () => {
    const steps = shipmentMilestones(
      make({ status: 'awaiting_pickup', actualPickup: null })
    )
    expect(steps.map((s) => s.state)).toEqual([
      'done',
      'current',
      'upcoming',
      'upcoming',
      'upcoming',
    ])
    expect(steps[1].planned).toBe(true)
  })

  it('配達完了は最後の節目まで済み', () => {
    const steps = shipmentMilestones(
      make({ status: 'delivered', deliveredAt: '2026-12-10' })
    )
    expect(steps[4].planned).toBe(false)
    expect(steps.every((s) => s.state === 'done')).toBe(true)
  })

  it('返送は最後の節目の名前を変える', () => {
    expect(shipmentMilestones(make({ status: 'returned' }))[4].label).toBe(
      '返送'
    )
  })
})

describe('配車の判定', () => {
  const driver = { ...DRIVERS[0], maxLoadWeight: 1000, currentLoadWeight: 400 }
  const target = make({ id: 'T1', driver: null, weight: 500 })

  it('台帳の積載量を起点に、付け替えた分だけ増やす', () => {
    const added = make({ id: 'T2', driver: driver.id, status: 'sorting' })
    expect(driverLoad(driver, [], [])).toBe(400)
    expect(driverLoad(driver, [{ ...added, weight: 300 }], [])).toBe(700)
  })

  it('最初から担当していた荷物を外すと、その分だけ減る', () => {
    const held = make({
      id: 'T3',
      driver: driver.id,
      status: 'sorting',
      weight: 150,
    })
    expect(driverLoad(driver, [{ ...held, driver: null }], [held])).toBe(250)
  })

  it('余裕があれば積める', () => {
    const check = checkAssign(driver, target, [target], [target])
    expect(check).toEqual({ ok: true, block: null, remaining: 100 })
  })

  it('積載を超えるなら積めない', () => {
    const heavy = { ...target, weight: 700 }
    const check = checkAssign(driver, heavy, [heavy], [heavy])
    expect(check.ok).toBe(false)
    expect(check.block).toBe('overweight')
    expect(check.remaining).toBe(-100)
  })

  it('本人が担当中の荷物は二重に数えない', () => {
    const mine = { ...target, driver: driver.id, status: 'sorting' as const }
    // 台帳の 400kg には含まれていない新規の割当
    const check = checkAssign(driver, mine, [mine], [])
    expect(check.remaining).toBe(100)
  })

  it('勤務外・運転時間の上限は重さより先に止める', () => {
    expect(
      checkAssign({ ...driver, status: 'off_duty' }, target, [], []).block
    ).toBe('off_duty')
    expect(
      checkAssign({ ...driver, totalDrivingHours: 9 }, target, [], []).block
    ).toBe('hours')
  })

  it('走り出した荷物は付け替えられない', () => {
    expect(isReassignable({ status: 'awaiting_pickup' })).toBe(true)
    expect(isReassignable({ status: 'in_transit' })).toBe(false)
    expect(isReassignable({ status: 'delivered' })).toBe(false)
  })

  it('未割当は、これから運ぶ荷物だけ数える', () => {
    const list = [
      make({ id: 'a', driver: null, status: 'awaiting_pickup' }),
      make({ id: 'b', driver: null, status: 'delivered' }),
      make({ id: 'c', driver: 'D001', status: 'awaiting_pickup' }),
    ]
    expect(unassignedShipments(list).map((s) => s.id)).toEqual(['a'])
  })
})

describe('filterShipments', () => {
  const list = [
    make({
      id: 'a',
      trackingNo: 'KL-1',
      contents: '冷凍食品',
      status: 'awaiting_pickup',
      priority: 'same_day',
      driver: null,
      originHub: 'TKY-C',
      destinationHub: 'OSK-C',
    }),
    make({
      id: 'b',
      trackingNo: 'KL-2',
      contents: '電子部品',
      status: 'in_transit',
      priority: 'standard',
      driver: 'D001',
      originHub: 'NGY-C',
      destinationHub: 'FUK-D',
    }),
    make({ id: 'c', trackingNo: 'KL-3', status: 'delivered', driver: 'D001' }),
  ]
  const ids = (f: Partial<typeof EMPTY_SHIPMENT_FILTER>) =>
    filterShipments(list, { ...EMPTY_SHIPMENT_FILTER, ...f }).map((s) => s.id)

  it('条件が無ければ全件', () => {
    expect(ids({})).toEqual(['a', 'b', 'c'])
  })

  it('追跡番号・内容・地名で探せる（大文字小文字を区別しない）', () => {
    expect(ids({ query: 'kl-2' })).toEqual(['b'])
    expect(ids({ query: '冷凍' })).toEqual(['a'])
    expect(ids({ query: '大阪' })).toEqual(['a'])
    expect(ids({ query: ' 福岡 ' })).toEqual(['b'])
  })

  it('区分・未割当を組み合わせられる', () => {
    expect(ids({ stage: 'pending' })).toEqual(['a'])
    expect(ids({ stage: 'closed' })).toEqual(['c'])
    expect(ids({ stage: 'open' })).toEqual(['a', 'b'])
    expect(ids({ query: '部品', stage: 'moving' })).toEqual(['b'])
    expect(ids({ unassignedOnly: true })).toEqual(['a'])
  })

  it('納期超過 → 本日納期 → 優先度 → 納期の近い順に並べる', () => {
    const today = '2026-12-10'
    const sorted = sortByUrgency(
      [
        make({
          id: 'std',
          status: 'sorting',
          priority: 'standard',
          estimatedDelivery: '2026-12-12',
        }),
        make({
          id: 'done',
          status: 'delivered',
          priority: 'same_day',
          estimatedDelivery: '2026-12-01',
        }),
        make({
          id: 'exp-far',
          status: 'sorting',
          priority: 'express',
          estimatedDelivery: '2026-12-14',
        }),
        make({
          id: 'exp-near',
          status: 'sorting',
          priority: 'express',
          estimatedDelivery: '2026-12-11',
        }),
        make({
          id: 'today',
          status: 'sorting',
          priority: 'standard',
          estimatedDelivery: '2026-12-10',
        }),
        make({
          id: 'late',
          status: 'in_transit',
          priority: 'standard',
          estimatedDelivery: '2026-12-08',
        }),
      ],
      today
    )
    expect(sorted.map((s) => s.id)).toEqual([
      'late',
      'today',
      'exp-near',
      'exp-far',
      'std',
      'done',
    ])
  })

  it('区分は状態から決まる', () => {
    expect(shipmentStage({ status: 'sorting' })).toBe('pending')
    expect(shipmentStage({ status: 'out_for_delivery' })).toBe('moving')
    expect(shipmentStage({ status: 'cancelled' })).toBe('closed')
  })
})

describe('料金の見積り', () => {
  it('東京〜大阪の直線距離はおよそ 400km', () => {
    const km = hubDistanceKm('TKY-C', 'OSK-C')
    expect(km).toBeGreaterThan(350)
    expect(km).toBeLessThan(450)
  })

  it('未登録の拠点は距離 0', () => {
    expect(hubDistanceKm('TKY-C', 'XXX')).toBe(0)
  })

  it('内訳の合計が総額に一致する', () => {
    const fee = estimateFee({
      originHub: 'TKY-C',
      destinationHub: 'OSK-C',
      weight: 100,
      priority: 'express',
    })
    expect(fee.totalFee).toBe(
      fee.baseFee + fee.distanceFee + fee.weightFee + fee.surcharge
    )
    expect(fee.surcharge).toBeGreaterThan(0)
  })
})

describe('荷物の追加', () => {
  const input = {
    contents: ' 医薬品 ',
    senderCompany: 'A社',
    receiverCompany: '',
    originHub: 'TKY-C',
    destinationHub: 'OSK-C',
    weight: 40,
    priority: 'same_day' as const,
    specialInstructions: '',
  }

  it('現地日付の追跡番号と、重ならない連番を振る', () => {
    const now = new Date(2026, 11, 10, 8, 0)
    const s = buildShipment(input, SHIPMENTS, now)
    expect(s.id).toBe('S011')
    expect(s.trackingNo).toBe('KL-20261210-0011')
    expect(localDay(now)).toBe('2026-12-10')
  })

  it('当日便は当日が納期、担当は未定、集荷待ちで始まる', () => {
    const s = buildShipment(input, SHIPMENTS, new Date(2026, 11, 10, 8, 0))
    expect(s.estimatedDelivery).toBe('2026-12-10')
    expect(s.driver).toBeNull()
    expect(s.status).toBe('awaiting_pickup')
    expect(s.contents).toBe('医薬品')
    expect(s.receiver.company).toBe('未登録')
  })

  it('集荷時刻を過ぎていたら集荷予定は翌日', () => {
    const s = buildShipment(input, SHIPMENTS, new Date(2026, 11, 10, 15, 0))
    expect(new Date(s.scheduledPickup).getDate()).toBe(11)
  })

  it('台帳に追加され、担当を付け替えられる', () => {
    useShipments.getState().reset()
    const added = useShipments.getState().add(input)
    expect(useShipments.getState().shipments[0].id).toBe(added.id)
    useShipments.getState().assign(added.id, 'D003')
    expect(useShipments.getState().shipments[0].driver).toBe('D003')
    useShipments.getState().assign(added.id, null)
    expect(useShipments.getState().shipments[0].driver).toBeNull()
    useShipments.getState().reset()
    expect(useShipments.getState().shipments).toHaveLength(SHIPMENTS.length)
  })
})

describe('nextShipmentFor', () => {
  const today = '2026-12-10'

  it('積んでいる荷物（輸送中）を、出荷待ちより先に届ける', () => {
    const list = [
      make({
        id: 'A',
        driver: 'D001',
        status: 'awaiting_pickup',
        priority: 'same_day',
        estimatedDelivery: today,
      }),
      make({
        id: 'B',
        driver: 'D001',
        status: 'in_transit',
        priority: 'standard',
        estimatedDelivery: '2026-12-13',
      }),
    ]
    expect(nextShipmentFor('D001', list, today)?.id).toBe('B')
  })

  it('積んでいる荷物が無ければ、納期の厳しい出荷待ちを選ぶ', () => {
    const list = [
      make({
        id: 'A',
        driver: 'D001',
        status: 'awaiting_pickup',
        priority: 'standard',
        estimatedDelivery: '2026-12-13',
      }),
      make({
        id: 'B',
        driver: 'D001',
        status: 'awaiting_pickup',
        priority: 'same_day',
        estimatedDelivery: today,
      }),
    ]
    expect(nextShipmentFor('D001', list, today)?.id).toBe('B')
  })

  it('配達済みと他の車両の荷物は選ばない', () => {
    const list = [
      make({ id: 'A', driver: 'D001', status: 'delivered' }),
      make({ id: 'B', driver: 'D002', status: 'awaiting_pickup' }),
    ]
    expect(nextShipmentFor('D001', list, today)).toBeNull()
  })
})

describe('deliveredInRun', () => {
  it('運行前から配達済みだった荷物は数えない', () => {
    const initial = [
      make({ id: 'A', driver: 'D001', status: 'delivered' }),
      make({ id: 'B', driver: 'D001', status: 'in_transit' }),
      make({ id: 'C', driver: 'D002', status: 'in_transit' }),
    ]
    const now = initial.map((s) =>
      s.id === 'A' ? s : { ...s, status: 'delivered' as const }
    )
    expect(deliveredInRun('D001', now, initial)).toBe(1)
    expect(deliveredInRun('D002', now, initial)).toBe(1)
    expect(deliveredInRun('D003', now, initial)).toBe(0)
  })
})

describe('台帳の進行（depart / deliver）', () => {
  it('出発で輸送中になり、集荷時刻が入る。配達で完了日と現在地が入る', () => {
    useShipments.getState().reset()
    const now = new Date(2026, 11, 10, 9, 0)
    useShipments.getState().depart('S005', now)
    const moving = useShipments
      .getState()
      .shipments.find((s) => s.id === 'S005')
    expect(moving?.status).toBe('in_transit')
    expect(moving?.actualPickup).toBe(now.toISOString())

    useShipments.getState().deliver('S005', now)
    const done = useShipments.getState().shipments.find((s) => s.id === 'S005')
    expect(done?.status).toBe('delivered')
    expect(done?.deliveredAt).toBe('2026-12-10')
    expect(done?.currentHub).toBe(done?.destinationHub)
    useShipments.getState().reset()
  })
})

describe('deliveryRecord', () => {
  it('届け終えていなければ null', () => {
    expect(
      deliveryRecord(
        make({ deliveredAt: null, estimatedDelivery: '2026-12-10' })
      )
    ).toBeNull()
  })

  it('納期内なら遅れ 0 日、過ぎていれば日数を返す', () => {
    expect(
      deliveryRecord(
        make({ deliveredAt: '2026-12-09', estimatedDelivery: '2026-12-10' })
      )
    ).toEqual({ deliveredDay: '2026-12-09', daysLate: 0 })
    expect(
      deliveryRecord(
        make({ deliveredAt: '2027-01-02', estimatedDelivery: '2026-12-30' })
      )
    ).toEqual({ deliveredDay: '2027-01-02', daysLate: 3 })
  })
})

describe('routeStage', () => {
  it('返送・取消は、配達完了と分けて返す', () => {
    expect(routeStage({ status: 'returned' })).toBe('returned')
    expect(routeStage({ status: 'cancelled' })).toBe('cancelled')
  })

  it('それ以外は段階と同じ', () => {
    expect(routeStage({ status: 'delivered' })).toBe('closed')
    expect(routeStage({ status: 'in_transit' })).toBe('moving')
    expect(routeStage({ status: 'awaiting_pickup' })).toBe('pending')
  })
})

describe('lateWithoutReason', () => {
  const base = { estimatedDelivery: '2026-12-08' }

  it('遅れて届き、理由が無い荷物だけを返す', () => {
    const late = { ...base, id: 'a', deliveredAt: '2026-12-09' }
    const explained = { ...late, id: 'b', delayReason: 'traffic' as const }
    const onTime = { ...base, id: 'c', deliveredAt: '2026-12-08' }
    const open = { ...base, id: 'd', deliveredAt: null }
    const result = lateWithoutReason([
      late,
      explained,
      onTime,
      open,
    ] as Shipment[])
    expect(result.map((s) => s.id)).toEqual(['a'])
  })
})

describe('setDelayReason', () => {
  it('理由を記録し、null で取り消せる', () => {
    useShipments.getState().reset()
    const id = SHIPMENTS[0].id
    useShipments.getState().setDelayReason(id, 'weather')
    const find = () =>
      useShipments.getState().shipments.find((s) => s.id === id)
    expect(find()?.delayReason).toBe('weather')
    useShipments.getState().setDelayReason(id, null)
    expect(find()?.delayReason).toBeUndefined()
    useShipments.getState().reset()
  })
})

describe('delayBreakdown', () => {
  const late = (over: Partial<Shipment>) =>
    make({
      status: 'delivered',
      estimatedDelivery: '2026-12-08',
      deliveredAt: '2026-12-10',
      delayReason: undefined,
      ...over,
    })

  it('遅れた荷物を理由ごとに数え、多い順に並べる', () => {
    const rows = delayBreakdown([
      late({ id: 'a', delayReason: 'weather' }),
      late({ id: 'b', delayReason: 'traffic' }),
      late({ id: 'c', delayReason: 'traffic' }),
    ])
    expect(rows).toEqual([
      { reason: 'traffic', count: 2 },
      { reason: 'weather', count: 1 },
    ])
  })

  it('未記入は件数が多くても最後に置く', () => {
    const rows = delayBreakdown([
      late({ id: 'a' }),
      late({ id: 'b' }),
      late({ id: 'c', delayReason: 'vehicle' }),
    ])
    expect(rows).toEqual([
      { reason: 'vehicle', count: 1 },
      { reason: null, count: 2 },
    ])
  })

  it('納期内に届いた荷物と未配達は数えない', () => {
    const rows = delayBreakdown([
      make({
        id: 'a',
        status: 'delivered',
        estimatedDelivery: '2026-12-10',
        deliveredAt: '2026-12-10',
        delayReason: 'traffic',
      }),
      make({ id: 'b', status: 'in_transit', deliveredAt: null }),
    ])
    expect(rows).toEqual([])
  })
})

describe('deliver の受け取りの記録', () => {
  it('対面で渡したものとして、届け先の担当者と時刻を記録する', () => {
    useShipments.getState().reset()
    const target = SHIPMENTS.find((s) => s.status === 'in_transit')
    if (!target) throw new Error('輸送中の荷物が種データに無い')
    const now = new Date(2026, 11, 10, 15, 4)
    useShipments.getState().deliver(target.id, now)
    const proof = useShipments
      .getState()
      .shipments.find((s) => s.id === target.id)?.proof
    expect(proof).toEqual({
      method: 'in_person',
      receivedBy: target.receiver.name,
      at: now.toISOString(),
    })
    useShipments.getState().reset()
  })

  it('届け先の電話番号を入れると、受け取る人の確認に使える形で台帳に入る', () => {
    useShipments.getState().reset()
    const input = {
      contents: '部品',
      senderCompany: 'A社',
      receiverCompany: 'B社',
      originHub: 'TKY-C',
      destinationHub: 'NGY-C',
      weight: 10,
      priority: 'standard' as const,
      specialInstructions: '',
    }
    const withPhone = useShipments
      .getState()
      .add({ ...input, receiverPhone: ' 052-3456-7890 ' })
    expect(withPhone.receiver.phone).toBe('052-3456-7890')
    // 入れなければ空のまま（追跡ページは問い合わせを案内する）
    expect(useShipments.getState().add(input).receiver.phone).toBe('')
    useShipments.getState().reset()
  })

  it('担当者名の無い届け先は、空文字でなく null で持つ', () => {
    useShipments.getState().reset()
    const added = useShipments.getState().add({
      contents: '部品',
      senderCompany: 'A社',
      receiverCompany: 'B社',
      originHub: 'TKY-C',
      destinationHub: 'NGY-C',
      weight: 10,
      priority: 'standard',
      specialInstructions: '',
    })
    useShipments.getState().deliver(added.id, new Date())
    const proof = useShipments
      .getState()
      .shipments.find((s) => s.id === added.id)?.proof
    expect(proof?.receivedBy).toBeNull()
    useShipments.getState().reset()
  })
})

describe('受け取り方法の希望', () => {
  const inTransit = () => {
    const target = SHIPMENTS.find((s) => s.status === 'in_transit')
    if (!target) throw new Error('輸送中の荷物が種データに無い')
    return target
  }
  const find = (id: string) =>
    useShipments.getState().shipments.find((s) => s.id === id)

  it('選んだ方法が台帳に入る', () => {
    useShipments.getState().reset()
    const target = inTransit()
    useShipments.getState().requestHandover(target.id, 'locker')
    expect(find(target.id)?.handoverRequest).toBe('locker')
    useShipments.getState().reset()
  })

  it('同じ方法を選び直しても台帳を作り直さない', () => {
    useShipments.getState().reset()
    const target = inTransit()
    useShipments.getState().requestHandover(target.id, 'doorstep')
    const before = useShipments.getState().shipments
    useShipments.getState().requestHandover(target.id, 'doorstep')
    expect(useShipments.getState().shipments).toBe(before)
    useShipments.getState().reset()
  })

  it('届け終えた荷物には効かない', () => {
    useShipments.getState().reset()
    const done = SHIPMENTS.find((s) => s.status === 'delivered')
    if (!done) throw new Error('配達済みの荷物が種データに無い')
    const before = useShipments.getState().shipments
    useShipments.getState().requestHandover(done.id, 'doorstep')
    expect(useShipments.getState().shipments).toBe(before)
    useShipments.getState().reset()
  })

  it('選んだ方法で渡した記録になり、対面でなければ受取人は付かない', () => {
    useShipments.getState().reset()
    const target = inTransit()
    useShipments.getState().requestHandover(target.id, 'doorstep')
    const now = new Date(2026, 11, 10, 15, 4)
    useShipments.getState().deliver(target.id, now)
    expect(find(target.id)?.proof).toEqual({
      method: 'doorstep',
      receivedBy: null,
      at: now.toISOString(),
    })
    useShipments.getState().reset()
  })
})
