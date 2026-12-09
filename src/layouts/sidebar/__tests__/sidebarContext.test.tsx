import { ThemeProvider } from '@mui/material/styles'
import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { lightTheme } from '@/themes/theme'

import { SidebarProvider, useSidebar } from '../sidebarContext'

import type { ReactNode } from 'react'

const STORAGE_KEY = 'kaze-ux-sidebar-open'

/**
 * 画面幅を偽装する。jsdom は matchMedia を実装していないので、
 * 「max-width のクエリに当たるか」だけを幅から計算して返す
 */
const mockViewport = (width: number) => {
  vi.stubGlobal('matchMedia', (query: string): MediaQueryList => {
    const max = /max-width:\s*(\d+)px/.exec(query)
    const min = /min-width:\s*(\d+)px/.exec(query)
    const matches =
      (max ? width <= Number(max[1]) : true) &&
      (min ? width >= Number(min[1]) : true)
    return {
      matches,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }
  })
}

const wrapper = ({ children }: { children: ReactNode }) => (
  <ThemeProvider theme={lightTheme}>
    <SidebarProvider>{children}</SidebarProvider>
  </ThemeProvider>
)

describe('SidebarProvider', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('広い画面では既定で開き、本文の横に幅を取る', () => {
    mockViewport(1440)
    const { result } = renderHook(() => useSidebar(), { wrapper })

    expect(result.current.isMobile).toBe(false)
    expect(result.current.isSidebarOpen).toBe(true)
    expect(result.current.sidebarWidth).toBeGreaterThan(0)
  })

  it('狭い画面では既定で閉じ、本文を押しのけない', () => {
    // PC で開いたまま保存された状態を持ち越さないこと
    localStorage.setItem(STORAGE_KEY, 'true')
    mockViewport(390)
    const { result } = renderHook(() => useSidebar(), { wrapper })

    expect(result.current.isMobile).toBe(true)
    expect(result.current.isSidebarOpen).toBe(false)
    expect(result.current.sidebarWidth).toBe(0)
  })

  it('狭い画面での開閉は保存しない（広い画面の設定を上書きしない）', () => {
    localStorage.setItem(STORAGE_KEY, 'false')
    mockViewport(390)
    const { result } = renderHook(() => useSidebar(), { wrapper })

    act(() => result.current.toggleSidebar())

    expect(result.current.isSidebarOpen).toBe(true)
    // 重ねて開いても本文の幅は変えない
    expect(result.current.sidebarWidth).toBe(0)
    expect(localStorage.getItem(STORAGE_KEY)).toBe('false')
  })
})
