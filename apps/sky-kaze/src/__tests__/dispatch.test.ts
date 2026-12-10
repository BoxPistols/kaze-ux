import { describe, expect, it } from 'vitest'

import type { Shipment } from '~/data/logistics'
import type { DriverPosition, Incident } from '~/data/simulation'
import { toCsv } from '~/utils/csv'
import {
  drivingHoursLevel,
  formatDuration,
  formatEta,
  loadRate,
  sortForDispatch,
  summarizeIncidents,
  urgentPendingShipments,
} from '~/utils/dispatch'
import {
  DRIVER_STATUS_META,
  ROSTER_STATUS_META,
  SHIPMENT_STATUS_META,
} from '~/utils/statusMeta'

const position = (
  driverId: string,
  status: DriverPosition['status'],
  eta: number | null = null
): DriverPosition => ({
  driverId,
  name: driverId,
  position: { lat: 0, lng: 0 },
  bearing: 0,
  speed: 0,
  shipmentId: null,
  status,
  routeProgress: 0,
  route: [],
  eta,
})

const incident = (id: string, resolved: boolean): Incident => ({
  id,
  driverId: 'D001',
  type: 'traffic_jam',
  title: '',
  description: '',
  occurredAt: 0,
  resolved,
  resolution: resolved ? '迂回' : null,
})

describe('sortForDispatch', () => {
  it('対応が要る車両を最上段に、動かせない車両を下に置く', () => {
    const sorted = sortForDispatch([
      position('off', 'off_duty'),
      position('idle', 'idle'),
      position('move', 'moving', 120),
      position('inc', 'incident'),
      position('break', 'break'),
    ])
    expect(sorted.map((p) => p.driverId)).toEqual([
      'inc',
      'move',
      'idle',
      'break',
      'off',
    ])
  })

  it('同じ状態なら到着が近い車両を先にする（ETA 未確定は後ろ）', () => {
    const sorted = sortForDispatch([
      position('far', 'moving', 600),
      position('unknown', 'moving', null),
      position('near', 'moving', 30),
    ])
    expect(sorted.map((p) => p.driverId)).toEqual(['near', 'far', 'unknown'])
  })

  it('走行中でも未解決のインシデントを抱える車両は最上段にする', () => {
    const sorted = sortForDispatch(
      [position('near', 'moving', 10), position('jam', 'moving', 900)],
      new Set(['jam'])
    )
    expect(sorted.map((p) => p.driverId)).toEqual(['jam', 'near'])
  })

  it('元の配列を並べ替えない', () => {
    const input = [position('a', 'idle'), position('b', 'incident')]
    sortForDispatch(input)
    expect(input[0].driverId).toBe('a')
  })
})

describe('loadRate', () => {
  it('積載率を % で返す', () => {
    expect(loadRate({ currentLoadWeight: 2850, maxLoadWeight: 4000 })).toBe(71)
  })

  it('最大積載量が 0 でも NaN にしない', () => {
    expect(loadRate({ currentLoadWeight: 100, maxLoadWeight: 0 })).toBe(0)
  })
})

describe('drivingHoursLevel', () => {
  it('7 時間から注意、9 時間で超過', () => {
    expect(drivingHoursLevel(6.5)).toBe('ok')
    expect(drivingHoursLevel(7)).toBe('warning')
    expect(drivingHoursLevel(9)).toBe('over')
  })
})

describe('urgentPendingShipments', () => {
  it('当日便で集荷待ちのものだけを拾う', () => {
    const shipments = [
      { id: 'a', priority: 'same_day', status: 'awaiting_pickup' },
      { id: 'b', priority: 'same_day', status: 'in_transit' },
      { id: 'c', priority: 'express', status: 'awaiting_pickup' },
    ] as Shipment[]
    expect(urgentPendingShipments(shipments).map((s) => s.id)).toEqual(['a'])
  })
})

describe('summarizeIncidents', () => {
  it('発生が無いときの解決率は 0% ではなく null', () => {
    expect(summarizeIncidents([])).toEqual({
      total: 0,
      open: 0,
      resolved: 0,
      resolutionRate: null,
    })
  })

  it('未解決と解決済みを数える', () => {
    const summary = summarizeIncidents([
      incident('1', true),
      incident('2', false),
      incident('3', false),
    ])
    expect(summary).toEqual({
      total: 3,
      open: 2,
      resolved: 1,
      resolutionRate: 33,
    })
  })
})

describe('formatDuration / formatEta', () => {
  it('稼働時間を日本語で返す', () => {
    expect(formatDuration(45)).toBe('45秒')
    expect(formatDuration(125)).toBe('2分')
    expect(formatDuration(3900)).toBe('1時間5分')
    expect(formatDuration(-5)).toBe('0秒')
  })

  it('到着までの残りを返す', () => {
    expect(formatEta(null)).toBeNull()
    expect(formatEta(0)).toBe('まもなく到着')
    expect(formatEta(65)).toBe('あと 1:05')
  })
})

describe('statusMeta', () => {
  it('表示名に生の enum を残さない', () => {
    const labels = [
      ...Object.values(DRIVER_STATUS_META),
      ...Object.values(ROSTER_STATUS_META),
      ...Object.values(SHIPMENT_STATUS_META),
    ].map((m) => m.label)
    for (const label of labels) {
      expect(label).not.toMatch(/[a-z_]/)
    }
  })
})

describe('toCsv', () => {
  it('カンマ・引用符を含む値を囲み、数式に見える値を文字列にする', () => {
    const csv = toCsv(
      ['追跡番号', '内容', '金額'],
      [
        ['KL-1', '部品, "A"', 1200],
        ['KL-2', '=SUM(A1)', -300],
      ]
    )
    expect(csv).toBe(
      '追跡番号,内容,金額\r\nKL-1,"部品, ""A""",1200\r\nKL-2,\'=SUM(A1),-300'
    )
  })
})
