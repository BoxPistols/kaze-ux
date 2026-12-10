import { describe, expect, it } from 'vitest'

import { SHIPMENTS, type Shipment } from '~/data/logistics'
import {
  HANDOVER_CHOICES,
  canChooseHandover,
  consigneeMilestones,
  findByTrackingNo,
  notableHandoverRequest,
  parseTrackingHash,
  trackingHash,
  trackingHeadline,
  trackingProgress,
} from '~/utils/tracking'

const base = SHIPMENTS[0]
const make = (over: Partial<Shipment>): Shipment => ({ ...base, ...over })
const TODAY = '2026-12-10'

describe('追跡ページの場所', () => {
  it('番号を hash にして、また読み戻せる', () => {
    const hash = trackingHash('KL-20260318-0001')
    expect(hash).toBe('#/track/KL-20260318-0001')
    expect(parseTrackingHash(hash)).toBe('KL-20260318-0001')
  })

  it('番号なしは検索だけの入口になる', () => {
    expect(trackingHash()).toBe('#/track')
    expect(parseTrackingHash('#/track')).toBe('')
    expect(parseTrackingHash('#/track/')).toBe('')
  })

  it('追跡ページ以外の hash は null', () => {
    expect(parseTrackingHash('')).toBeNull()
    expect(parseTrackingHash('#/other')).toBeNull()
    expect(parseTrackingHash('#/tracking')).toBeNull()
  })

  it('壊れた % 表記でも落ちずに入口を開く', () => {
    expect(parseTrackingHash('#/track/%E0%A4%A')).toBe('')
  })
})

describe('追跡番号で探す', () => {
  it('伝票どおりの番号で見つける', () => {
    expect(findByTrackingNo(SHIPMENTS, base.trackingNo)?.id).toBe(base.id)
  })

  it('空白・ハイフンなし・小文字・全角でも見つける', () => {
    const plain = base.trackingNo.replace(/-/g, '')
    expect(findByTrackingNo(SHIPMENTS, ` ${plain.toLowerCase()} `)?.id).toBe(
      base.id
    )
    const fullWidth = base.trackingNo.replace(/[A-Z0-9]/g, (c) =>
      String.fromCharCode(c.charCodeAt(0) + 0xfee0)
    )
    expect(findByTrackingNo(SHIPMENTS, fullWidth)?.id).toBe(base.id)
  })

  it('空の入力や無い番号は見つからない', () => {
    expect(findByTrackingNo(SHIPMENTS, '')).toBeUndefined()
    expect(findByTrackingNo(SHIPMENTS, '  -  ')).toBeUndefined()
    expect(findByTrackingNo(SHIPMENTS, 'KL-00000000-9999')).toBeUndefined()
  })
})

describe('道のり上の位置', () => {
  it('進むほど届け先に近づく', () => {
    const order: Shipment['status'][] = [
      'awaiting_pickup',
      'picked_up',
      'sorting',
      'in_transit',
      'at_hub',
      'out_for_delivery',
      'delivered',
    ]
    const values = order.map((status) => trackingProgress({ status }))
    expect(values[0]).toBe(0)
    expect(values[values.length - 1]).toBe(1)
    expect([...values].sort((a, b) => a - b)).toEqual(values)
    expect(new Set(values).size).toBe(values.length)
  })

  it('届かずに終わった荷物は発地側に置く', () => {
    expect(trackingProgress({ status: 'returned' })).toBe(0)
    expect(trackingProgress({ status: 'cancelled' })).toBe(0)
  })
})

describe('見出し', () => {
  it('今日が納期なら「本日」と答える', () => {
    const h = trackingHeadline(
      make({ status: 'in_transit', estimatedDelivery: TODAY }),
      TODAY
    )
    expect(h.title).toBe('本日お届けの予定です')
    expect(h.tone).toBe('info')
  })

  it('配達に出ていれば言い切る', () => {
    const h = trackingHeadline(
      make({ status: 'out_for_delivery', estimatedDelivery: TODAY }),
      TODAY
    )
    expect(h.title).toBe('本日お届けします')
    expect(h.detail).toBe('お届け先へ向かっています')
  })

  it('先の納期は日付で答える', () => {
    const h = trackingHeadline(
      make({ status: 'picked_up', estimatedDelivery: '2026-12-12' }),
      TODAY
    )
    expect(h.title).toBe('12/12 にお届けの予定です')
  })

  it('遅れは隠さず、理由があれば添える', () => {
    const late = make({
      status: 'in_transit',
      estimatedDelivery: '2026-12-08',
      delayReason: undefined,
    })
    expect(trackingHeadline(late, TODAY).title).toBe('お届けが遅れています')
    expect(trackingHeadline(late, TODAY).tone).toBe('warning')
    expect(
      trackingHeadline({ ...late, delayReason: 'weather' }, TODAY).detail
    ).toContain('天候のため遅れています')
  })

  it('届いた荷物は配達の日時を出す', () => {
    const h = trackingHeadline(
      make({
        status: 'delivered',
        deliveredAt: '2026-12-09T05:30:00.000Z',
        proof: undefined,
      }),
      TODAY
    )
    expect(h.title).toBe('お届けしました')
    expect(h.tone).toBe('success')
    expect(h.detail).toMatch(/に配達$/)
  })

  it('受け取りの記録があれば、いつ・どう渡したかまで答える', () => {
    const at = new Date(2026, 11, 9, 14, 32).toISOString()
    const detail = (method: 'in_person' | 'locker' | 'doorstep') =>
      trackingHeadline(
        make({
          status: 'delivered',
          deliveredAt: '2026-12-09',
          proof: { method, receivedBy: '山本', at },
        }),
        TODAY
      ).detail
    expect(detail('in_person')).toBe('12/9 14:32 に対面でお渡ししました')
    expect(detail('locker')).toBe('12/9 14:32 に宅配ボックスにお届けしました')
    expect(detail('doorstep')).toContain('置き配')
    // 受け取った人の名前は、誰でも開けるページには出さない
    expect(detail('in_person')).not.toContain('山本')
  })

  it('返送と取消は届いたように見せない', () => {
    expect(trackingHeadline(make({ status: 'returned' }), TODAY).tone).toBe(
      'neutral'
    )
    expect(trackingHeadline(make({ status: 'cancelled' }), TODAY).title).toBe(
      'このお荷物は取り消されました'
    )
  })
})

describe('節目', () => {
  it('済んだことは過去形、いまは進行形、これからは名詞で書く', () => {
    const steps = consigneeMilestones(make({ status: 'in_transit' }))
    expect(steps.map((s) => s.label)).toEqual([
      'ご依頼を受け付けました',
      'お荷物をお預かりしました',
      '輸送しています',
      '配達',
      'お届け',
    ])
    expect(steps[2].state).toBe('current')
  })

  it('まだ預かっていない荷物に「お預かりしました」と出さない', () => {
    const steps = consigneeMilestones(make({ status: 'awaiting_pickup' }))
    expect(steps[1].label).toBe('お預かりの準備をしています')
    expect(steps.map((s) => s.label)).not.toContain('お荷物をお預かりしました')
  })

  it('届いた荷物はすべて過去形で終わる', () => {
    const steps = consigneeMilestones(make({ status: 'delivered' }))
    expect(steps.map((s) => s.label)).toEqual([
      'ご依頼を受け付けました',
      'お荷物をお預かりしました',
      '輸送しました',
      '配達に出ました',
      'お届けしました',
    ])
  })

  it('受け取りの記録があれば、お届けの節目に渡した時刻を出す', () => {
    const at = new Date(2026, 11, 9, 14, 32).toISOString()
    const last = consigneeMilestones(
      make({
        status: 'delivered',
        deliveredAt: '2026-12-09',
        proof: { method: 'locker', receivedBy: null, at },
      })
    ).at(-1)
    expect(last?.at).toBe(at)
    expect(last?.planned).toBe(false)
  })

  it('取消は、預かっていなければ受付と終わり方だけを出す', () => {
    const steps = consigneeMilestones(
      make({ status: 'cancelled', actualPickup: null })
    )
    expect(steps.map((s) => s.label)).toEqual([
      'ご依頼を受け付けました',
      '取り消されました',
    ])
  })

  it('返送は、預かった実績があればそれも出す', () => {
    const steps = consigneeMilestones(
      make({ status: 'returned', actualPickup: '2026-12-08T00:15:00.000Z' })
    )
    expect(steps.map((s) => s.label)).toEqual([
      'ご依頼を受け付けました',
      'お荷物をお預かりしました',
      '発送元へお返ししました',
    ])
  })

  it('届かずに終わった荷物に、お届けの予定日を出さない', () => {
    const last = consigneeMilestones(
      make({ status: 'returned', estimatedDelivery: '2026-12-11' })
    ).at(-1)
    expect(last?.at).toBeNull()
    expect(last?.planned).toBe(false)
  })
})

describe('受け取り方法の選択', () => {
  it('届ける前の荷物だけ選べる', () => {
    expect(canChooseHandover({ status: 'awaiting_pickup' })).toBe(true)
    expect(canChooseHandover({ status: 'out_for_delivery' })).toBe(true)
    expect(canChooseHandover({ status: 'delivered' })).toBe(false)
    expect(canChooseHandover({ status: 'returned' })).toBe(false)
    expect(canChooseHandover({ status: 'cancelled' })).toBe(false)
  })

  it('選択肢は方法ごとに 1 つずつ、対面が先頭', () => {
    expect(HANDOVER_CHOICES.map((c) => c.method)).toEqual([
      'in_person',
      'locker',
      'doorstep',
    ])
  })
})

describe('一覧で知らせる受け取りの希望', () => {
  it('対面以外を選んだ、届ける前の荷物だけ知らせる', () => {
    expect(
      notableHandoverRequest({
        status: 'in_transit',
        handoverRequest: 'locker',
      })
    ).toBe('locker')
    expect(
      notableHandoverRequest({
        status: 'in_transit',
        handoverRequest: 'in_person',
      })
    ).toBeNull()
    expect(notableHandoverRequest({ status: 'in_transit' })).toBeNull()
    expect(
      notableHandoverRequest({
        status: 'delivered',
        handoverRequest: 'doorstep',
      })
    ).toBeNull()
  })
})

describe('走行に合わせた進み具合', () => {
  it('輸送中は、走行の進み具合に合わせて前へ進む', () => {
    const start = trackingProgress({ status: 'in_transit' }, 0)
    const mid = trackingProgress({ status: 'in_transit' }, 0.5)
    const end = trackingProgress({ status: 'out_for_delivery' }, 1)
    expect(start).toBeLessThan(mid)
    expect(mid).toBeLessThan(end)
    // 発地と届け先の印には重ねない
    expect(start).toBeGreaterThan(0)
    expect(end).toBeLessThan(1)
  })

  it('走行の進み具合が分からなければ、状態ごとの位置に置く', () => {
    const fixed = trackingProgress({ status: 'in_transit' })
    expect(trackingProgress({ status: 'in_transit' }, null)).toBe(fixed)
    expect(trackingProgress({ status: 'in_transit' }, Number.NaN)).toBe(fixed)
  })

  it('輸送中でない荷物は、走行の進み具合を使わない', () => {
    expect(trackingProgress({ status: 'delivered' }, 0.3)).toBe(1)
    expect(trackingProgress({ status: 'awaiting_pickup' }, 0.3)).toBe(0)
  })
})
