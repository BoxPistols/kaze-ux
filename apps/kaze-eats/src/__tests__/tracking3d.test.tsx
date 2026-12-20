import { ThemeProvider } from '@mui/material/styles'
import { act, render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  stubWebGL,
  unstubWebGL,
} from '@/components/spatial/core/__tests__/webgl'
import { resetDefaultSpatialSettingsStore } from '@/components/spatial/core/spatialSettings'
import { SpatialSettingsProvider } from '@/components/spatial/core/SpatialSettingsProvider'
import type { RenderTier } from '@/types/spatial'
import { DsLocaleProvider } from '@/locale'

import { useOrders } from '~/data/orders'
import { OrderTrackingPage } from '~/pages/OrderTrackingPage'
import { keLightTheme } from '~/theme/keTheme'
import { deliveryProgress } from '~/utils/orderStatus'

// runtime（three）を読んだ回数を数え、描くときに例外を投げる見せかけに替える。
// three の部品が壊れても、追跡画面は平面の図と文字で読めることを確かめる
const spy = vi.hoisted(() => ({ loaded: vi.fn(), rendered: vi.fn() }))
vi.mock('@/components/spatial/three/scenes/JourneyScene3D', () => {
  spy.loaded()
  return {
    JourneyScene3D: () => {
      spy.rendered()
      throw new Error('three exploded')
    },
  }
})

/** React Router v7 の挙動を先取りする（未指定だと警告が出る） */
const ROUTER_FUTURE = { v7_startTransition: true, v7_relativeSplatPath: true }

/** requestIdleCallback と requestAnimationFrame も偽の時計で回す */
const useFakeClock = () =>
  vi.useFakeTimers({
    toFake: [
      'setTimeout',
      'clearTimeout',
      'setInterval',
      'clearInterval',
      'requestAnimationFrame',
      'cancelAnimationFrame',
      'requestIdleCallback',
      'cancelIdleCallback',
      'performance',
    ],
  })

const renderTracking = (orderId: string, tierOverride: RenderTier | null) =>
  render(
    <DsLocaleProvider locale='en'>
      <SpatialSettingsProvider tierOverride={tierOverride} persist={false}>
        <ThemeProvider theme={keLightTheme}>
          <MemoryRouter
            future={ROUTER_FUTURE}
            initialEntries={[`/orders/${orderId}`]}>
            <Routes>
              <Route path='/orders/:id' element={<OrderTrackingPage />} />
            </Routes>
          </MemoryRouter>
        </ThemeProvider>
      </SpatialSettingsProvider>
    </DsLocaleProvider>
  )

/** 見本の注文 o2（配達中の Seoul Kitchen）の、いまの道のりの位置（%） */
const o2Percent = () => {
  let percent = -1
  const Probe = () => {
    const order = useOrders().find((o) => o.id === 'o2')
    if (order) percent = Math.round(deliveryProgress(order, new Date()) * 100)
    return null
  }
  render(<Probe />).unmount()
  return percent
}

afterEach(() => {
  vi.useRealTimers()
  unstubWebGL()
  resetDefaultSpatialSettingsStore()
  window.localStorage.clear()
  spy.loaded.mockClear()
  spy.rendered.mockClear()
})

describe('注文の追跡: 届くまでの道のり', () => {
  it('o2（配達中）で、道のりの図が role=img と「いまどこか」の 1 文を持つ', () => {
    const percent = o2Percent()
    expect(percent).toBeGreaterThan(0)
    expect(percent).toBeLessThan(100)
    renderTracking('o2', null)

    const figure = screen.getByRole('img', {
      name: `Your courier is ${percent}% of the way from Seoul Kitchen to your address.`,
    })
    expect(figure).toBeTruthy()
    // 図の見出しと要約・一覧（DOM の等価物）も出る
    expect(screen.getByRole('heading', { name: 'Delivery route' })).toBeTruthy()
    expect(
      screen.getByText(
        `${percent}% of the way from Seoul Kitchen to 1-2-3 Jingumae`
      )
    ).toBeTruthy()
    // 情報の正本（h1 と工程）はそのまま
    expect(
      screen.getByRole('heading', { level: 1, name: /Arriving in \d+ min/ })
    ).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Progress' })).toBeTruthy()
  })

  it('jsdom（WebGL なし）では、idle の後も three を読まない', async () => {
    useFakeClock()
    const { container } = renderTracking('o2', null)

    // runtime を読みにいく時機（idle の上限）を十分に過ぎるまで進める
    await act(async () => {
      vi.advanceTimersByTime(5000)
    })
    await act(async () => {
      await Promise.resolve()
    })

    expect(spy.loaded).not.toHaveBeenCalled()
    const root = container.querySelector('[data-scene-intent="data"]')
    expect(['flat', 'fallback']).toContain(
      root?.getAttribute('data-scene-state')
    )
    // progress は平面の図が既定の表示なので、「立体を使えない」とは知らせない
    expect(
      within(container as HTMLElement).queryByText(
        /flat view is shown|does not support 3D|turned off/
      )
    ).toBeNull()
  })

  it('three が例外を投げても、追跡画面は平面の図と文字で描ける', async () => {
    useFakeClock()
    stubWebGL()
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { container } = renderTracking('o2', 'high')

    // idle の後に runtime を読みにいく（ここで例外を投げる）
    await act(async () => {
      vi.advanceTimersByTime(2000)
    })
    vi.useRealTimers()
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 50))
    })

    expect(spy.loaded).toHaveBeenCalled()
    // 例外は描いたときに出た（読み込んだだけで止まっていない）
    expect(spy.rendered).toHaveBeenCalled()
    const root = container.querySelector('[data-scene-intent="data"]')
    expect(root).not.toBeNull()
    // ErrorBoundary → onError → 平面へ戻した
    expect(root?.getAttribute('data-scene-state')).toBe('fallback')
    expect(
      within(container).getByText(
        'The 3D view was interrupted, so a flat view is shown'
      )
    ).toBeTruthy()
    expect(
      within(container).getByRole('button', { name: 'Try again' })
    ).toBeTruthy()
    // 平面の図・h1・工程は残っている
    expect(
      within(container).getAllByRole('img', { name: /Seoul Kitchen/ }).length
    ).toBeGreaterThan(0)
    expect(
      screen.getByRole('heading', { level: 1, name: /Arriving in \d+ min/ })
    ).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Progress' })).toBeTruthy()
    errors.mockRestore()
  })

  it('既存の画面の文言（getByText）は一意のまま', () => {
    renderTracking('o1', null)
    // pages.test.tsx が引く文言。図を足しても重ならない
    expect(screen.getAllByText(/Order #O1/)).toHaveLength(1)
    expect(screen.getAllByText('Delivery details')).toHaveLength(1)
    expect(screen.getAllByText('Receipt')).toHaveLength(1)
    expect(screen.getAllByText('Delivery route')).toHaveLength(1)
  })
})
