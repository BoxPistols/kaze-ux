import { describe, expect, it, vi } from 'vitest'
describe('JST 早朝', () => {
  it('当日便が late にならない', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-10T22:30:00Z')) // JST 12/11 07:30
    const { SHIPMENTS } = await import('~/data/logistics')
    const { deliveryRisk, localDay } = await import('~/utils/shipment')
    const today = localDay(new Date())
    expect(today).toBe('2026-12-11')
    const late = SHIPMENTS.filter(
      (s) => s.priority === 'same_day' && deliveryRisk(s, today) === 'late'
    )
    expect(late).toEqual([])
    vi.useRealTimers()
  })
})
