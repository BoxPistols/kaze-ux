import { ThemeProvider } from '@mui/material/styles'
import { act, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { KAZE_MCP_CURSOR_RULE, MCP_DIFFERENCES } from '@/constants/kazeMcp'
import { lightTheme } from '@/themes/theme'

import { LandingPage } from '../LandingPage'

/**
 * LP の描画テスト。
 *
 * three 系を import した瞬間に例外を投げるよう mock しておく。LP は意匠
 * （DecorStage）と機能（Columns3D）の両方を置くが、どちらも既定では
 * three を読まず、静止画（DepthStack）と平面（表）で成立することを確かめる。
 */

// vi.mock は import より前に巻き上げられるので、工場関数も vi.hoisted で先に作る
const { fail } = vi.hoisted(() => ({
  fail: (name: string) => () => {
    throw new Error(`${name} が LP の描画で読み込まれました`)
  },
}))

vi.mock('three', fail('three'))
vi.mock('@react-three/fiber', fail('@react-three/fiber'))
vi.mock('@react-three/drei', fail('@react-three/drei'))
vi.mock('camera-controls', fail('camera-controls'))
vi.mock('three-stdlib', fail('three-stdlib'))

// jsdom には無い API を最小限に補う
class FakeIntersectionObserver {
  observe = () => {}
  unobserve = () => {}
  disconnect = () => {}
  takeRecords = () => []
  root = null
  rootMargin = ''
  thresholds = []
}

class FakeResizeObserver {
  observe = () => {}
  unobserve = () => {}
  disconnect = () => {}
}

/** matchMedia の結果を query ごとに決める。既定はすべて不一致（広い幅・動きあり） */
const stubMatchMedia = (matches: (query: string) => boolean = () => false) => {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: matches(query),
    media: query,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  }))
}

const renderPage = () =>
  render(
    <ThemeProvider theme={lightTheme}>
      <LandingPage />
    </ThemeProvider>
  )

beforeEach(() => {
  vi.stubGlobal('IntersectionObserver', FakeIntersectionObserver)
  vi.stubGlobal('ResizeObserver', FakeResizeObserver)
  stubMatchMedia()
})

afterEach(() => {
  vi.unstubAllGlobals()
  window.localStorage.clear()
})

describe('LandingPage', () => {
  it('three を例外にした状態で描画でき、見出しを role で取得できる', async () => {
    renderPage()
    // lazy の境界や idle の待ちが走っても three を読まないことを確かめる
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 50))
    })
    expect(
      screen.getByRole('heading', { level: 1, name: /A design system/ })
    ).toBeInTheDocument()
    expect(
      screen.getByRole('heading', { level: 2, name: '立体で読む' })
    ).toBeInTheDocument()
    expect(
      screen.getByRole('heading', { level: 2, name: 'Built with Kaze' })
    ).toBeInTheDocument()
  })

  it('ヒーローの意匠は静止画（DepthStack）で、情報を持たない', () => {
    const { container } = renderPage()
    const decor = screen.getByTestId('hero-decor')
    // WebGL が無い環境では静止画に留まる
    const frame = decor.querySelector('[data-scene-intent="decor"]')
    expect(frame).not.toBeNull()
    expect(frame?.getAttribute('data-scene-state')).not.toBe('ready')
    expect(decor.querySelector('svg')).not.toBeNull()
    // 意匠の中にフォーカスできる要素を持たない
    expect(
      decor.querySelector(
        'a[href], button, input, select, textarea, [tabindex]:not([tabindex="-1"])'
      )
    ).toBeNull()
    // canvas を作らない
    expect(container.querySelector('canvas')).toBeNull()
  })

  it('md 未満では意匠を静止画のまま文字の背後に薄く敷く', () => {
    stubMatchMedia((query) => query.includes('max-width'))
    renderPage()
    const decor = screen.getByTestId('hero-decor')
    // 幅が狭いときは WebGL の器（DecorStage）を作らない
    expect(decor.querySelector('[data-scene-intent="decor"]')).toBeNull()
    expect(decor.querySelector('svg')).not.toBeNull()
    expect(Number(getComputedStyle(decor).opacity)).toBeLessThanOrEqual(0.24)
  })

  it('「立体で読む」は既定で平面の表を出し、見本データと明記する', () => {
    renderPage()
    const table = screen.getByRole('table', {
      name: '曜日と時間帯ごとの注文数（見本データ）',
    })
    expect(within(table).getAllByRole('row').length).toBeGreaterThan(1)
    expect(screen.getByText(/架空の見本データです/)).toBeInTheDocument()
    const guide = screen.getByRole('link', { name: /3D の操作ガイドを見る/ })
    expect(guide.getAttribute('href')).toContain(
      'guide-spatial-interaction--overview'
    )
  })

  it('MCP の節は、公式の MCP との違いと Cursor での使い方を出す', () => {
    renderPage()
    expect(
      screen.getByRole('heading', {
        name: 'MUI・Storybook の公式の MCP との違い',
      })
    ).toBeInTheDocument()
    for (const { desc } of MCP_DIFFERENCES) {
      expect(screen.getByText(desc)).toBeInTheDocument()
    }
    // Cursor が読むのは .mcp.json ではなく .cursor/mcp.json
    expect(screen.getByText('.cursor/mcp.json')).toBeInTheDocument()
    expect(screen.getByText(KAZE_MCP_CURSOR_RULE)).toBeInTheDocument()
  })

  it('製品カードの添え絵は aria-hidden で、カードの名前を汚さない', () => {
    renderPage()
    const card = screen.getByRole('link', { name: /KazeEats.*レストラン検索/ })
    expect(card.querySelector('[aria-hidden="true"] svg')).not.toBeNull()
    expect(card.textContent).not.toContain('3Dマップ')
  })

  it('Tech Stack と Features に 3D の採用を書く', () => {
    renderPage()
    expect(
      screen.getByRole('heading', { level: 3, name: 'three.js' })
    ).toBeInTheDocument()
    expect(
      screen.getByRole('heading', { level: 3, name: 'React Three Fiber' })
    ).toBeInTheDocument()
    expect(
      screen.getByRole('heading', { level: 3, name: 'Spatial (3D)' })
    ).toBeInTheDocument()
  })
})
