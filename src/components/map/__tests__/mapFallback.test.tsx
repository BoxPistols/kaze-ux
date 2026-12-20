import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { DsLocaleProvider } from '@/locale/DsLocaleProvider'
import { EN_MESSAGES, JA_MESSAGES } from '@/locale/messages'

import {
  MapFallback,
  fallbackExtent,
  projectEquirect,
  type MapFallbackItem,
} from '../MapFallback'

const ja = JA_MESSAGES.spatial

const items: MapFallbackItem[] = [
  {
    id: 'tokyo',
    label: '東京',
    value: 12,
    unit: '件',
    position: [139.7, 35.6],
  },
  { id: 'osaka', label: '大阪', value: 4, unit: '件', position: [135.5, 34.7] },
]

describe('fallbackExtent / projectEquirect', () => {
  it('対象がすべて範囲に入り、viewBox の内側へ写る', () => {
    const extent = fallbackExtent([137, 35], 9, items)
    for (const item of items) {
      const [x, y] = projectEquirect(item.position, extent)
      expect(x).toBeGreaterThan(0)
      expect(x).toBeLessThan(640)
      expect(y).toBeGreaterThan(0)
      expect(y).toBeLessThan(360)
    }
  })

  it('等距円筒図法: 経度と緯度を同じ尺度で描く（縦横比を保つ）', () => {
    const extent = fallbackExtent([137, 35], 6)
    const lngPerPx = (extent.east - extent.west) / 640
    const latPerPx = (extent.north - extent.south) / 360
    expect(lngPerPx).toBeCloseTo(latPerPx, 6)
    // 東ほど右、北ほど上
    const [x1, y1] = projectEquirect([136, 34], extent)
    const [x2, y2] = projectEquirect([138, 36], extent)
    expect(x2).toBeGreaterThan(x1)
    expect(y2).toBeLessThan(y1)
  })
})

describe('MapFallback', () => {
  it('図は読み上げず、同じ情報を表で持つ', () => {
    const { container } = render(
      <MapFallback
        title='拠点'
        status='unsupported'
        center={[137, 35]}
        zoom={6}
        items={items}
      />
    )
    expect(container.querySelector('svg')?.getAttribute('aria-hidden')).toBe(
      'true'
    )
    expect(container.querySelectorAll('svg [data-item-id]').length).toBe(2)
    const table = screen.getByRole('table', { name: ja.table.caption('拠点') })
    expect(table.textContent).toContain('東京')
    expect(table.textContent).toContain('12件')
    expect(screen.getByRole('status').textContent).toContain(
      ja.status.unsupported
    )
  })

  it('状態ごとの文言。lost では「もう一度表示する」を出す', () => {
    const onRetry = vi.fn()
    const { rerender } = render(
      <MapFallback title='拠点' status='loading' center={[137, 35]} zoom={6} />
    )
    expect(screen.getByRole('status').textContent).toContain(ja.status.loading)
    expect(
      screen.queryByRole('button', { name: ja.status.retry })
    ).not.toBeInTheDocument()

    rerender(
      <MapFallback
        title='拠点'
        status='lost'
        center={[137, 35]}
        zoom={6}
        onRetry={onRetry}
      />
    )
    expect(screen.getByRole('status').textContent).toContain(ja.status.lost)
    fireEvent.click(screen.getByRole('button', { name: ja.status.retry }))
    expect(onRetry).toHaveBeenCalled()
  })

  it('showList={false} では表を出さない（呼ぶ側が出す）', () => {
    render(
      <MapFallback
        title='拠点'
        status='error'
        center={[137, 35]}
        zoom={6}
        items={items}
        showList={false}
      />
    )
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
    expect(screen.getByRole('status').textContent).toContain(ja.status.blocked)
  })

  it('英語', () => {
    render(
      <DsLocaleProvider locale='en'>
        <MapFallback
          title='Depots'
          status='unsupported'
          center={[137, 35]}
          zoom={6}
          items={items}
        />
      </DsLocaleProvider>
    )
    expect(screen.getByRole('status').textContent).toContain(
      EN_MESSAGES.spatial.status.unsupported
    )
    expect(
      screen.getByRole('table', {
        name: EN_MESSAGES.spatial.table.caption('Depots'),
      })
    ).toBeInTheDocument()
  })
})
