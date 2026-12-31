import { ThemeProvider } from '@mui/material/styles'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'

import { lightTheme } from '@/themes/theme'

import { Sidebar, type SidebarProps } from '../sidebar'
import {
  groupMenuItemsByCategory,
  isCurrentPath,
  matchesAnyPath,
  toCssMaxWidth,
} from '../utils'

import type { MenuItem } from '../types'

const item = (id: string, extra: Partial<MenuItem> = {}): MenuItem => ({
  id,
  label: id,
  icon: <svg />,
  href: `/${id}`,
  ...extra,
})

const menuItems = [
  item('home', { category: 'MAIN' }),
  item('reports', {
    category: 'MAIN',
    children: [item('daily', { href: '/reports/daily' }), item('monthly')],
  }),
  item('settings', { category: 'SYSTEM' }),
]

const tree = (props: Partial<SidebarProps> = {}) => (
  <ThemeProvider theme={lightTheme}>
    <MemoryRouter
      future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <Sidebar
        isOpen
        onClose={vi.fn()}
        onToggle={vi.fn()}
        menuItems={menuItems}
        {...props}
      />
    </MemoryRouter>
  </ThemeProvider>
)

describe('Sidebar', () => {
  it('カテゴリの名前が付いた一覧に項目を分ける', () => {
    render(tree())
    const main = screen.getByRole('list', { name: 'MAIN' })
    expect(within(main).getByRole('link', { name: 'home' })).toBeTruthy()
    expect(within(main).queryByRole('link', { name: 'settings' })).toBeNull()
  })

  it('下の階層にいるときは親も選択中に見せ、現在のページとは伝えない', () => {
    render(
      tree({
        pathname: '/projects/new',
        menuItems: [item('projects'), item('new', { href: '/projects/new' })],
      })
    )
    const parent = screen.getByRole('link', { name: 'projects' })
    expect(parent.className).toContain('Mui-selected')
    expect(parent.getAttribute('aria-current')).toBeNull()
    expect(
      screen.getByRole('link', { name: 'new' }).getAttribute('aria-current')
    ).toBe('page')
  })

  it('下位を持つ項目はキーボードで開閉でき、状態が伝わる', async () => {
    const user = userEvent.setup()
    render(tree({ pathname: '/reports/daily' }))
    const parent = screen.getByRole('button', { name: 'reports' })
    expect(parent.getAttribute('aria-expanded')).toBe('false')

    parent.focus()
    await user.keyboard('{Enter}')
    expect(parent.getAttribute('aria-expanded')).toBe('true')
    const submenu = screen.getByRole('list', { name: 'reports' })
    expect(parent.getAttribute('aria-controls')).toBe(submenu.id)
    expect(
      within(submenu)
        .getByRole('link', { name: 'daily' })
        .getAttribute('aria-current')
    ).toBe('page')

    await user.keyboard(' ')
    expect(screen.queryByRole('link', { name: 'daily' })).toBeNull()
  })

  it('開閉ボタンも、リンクの項目と同じく列の幅いっぱいに広がる', () => {
    render(tree())
    for (const row of [
      screen.getByRole('button', { name: 'reports' }),
      screen.getByRole('link', { name: 'home' }),
    ]) {
      expect(getComputedStyle(row).width).toBe('100%')
    }
  })

  it('サイドバーを閉じると、開いていた下位を忘れる', async () => {
    const user = userEvent.setup()
    const { rerender } = render(tree())
    await user.click(screen.getByRole('button', { name: 'reports' }))
    rerender(tree({ isOpen: false }))
    expect(screen.queryByRole('link', { name: 'daily' })).toBeNull()
    // 細い列では、下位を持つ項目もリンクになる
    expect(screen.getByRole('link', { name: 'reports' })).toBeTruthy()

    rerender(tree())
    expect(screen.queryByRole('link', { name: 'daily' })).toBeNull()
  })

  it('開閉しても項目のフォーカスが外れない', () => {
    const { rerender } = render(tree())
    const home = screen.getByRole('link', { name: 'home' })
    home.focus()
    rerender(tree({ isOpen: false }))
    expect(document.activeElement).toBe(home)
  })

  it('アカウントのメニューは選ぶと閉じ、フォーカスがボタンへ戻る', async () => {
    const user = userEvent.setup()
    const onClick = vi.fn()
    render(
      tree({
        isOpen: false,
        accountMenu: {
          userName: 'Kaze',
          menuItems: [{ id: 'out', label: 'Sign out', icon: <svg />, onClick }],
        },
      })
    )
    const button = screen.getByRole('button', { name: 'Kaze' })
    await user.click(button)
    await user.click(screen.getByRole('menuitem', { name: 'Sign out' }))
    expect(onClick).toHaveBeenCalledOnce()
    await vi.waitFor(() => expect(document.activeElement).toBe(button))
    expect(button.getAttribute('aria-expanded')).toBe('false')
  })
})

describe('サイドバーの計算', () => {
  it('カテゴリは現れた順に並び、無い項目は DEFAULT に入る', () => {
    const groups = groupMenuItemsByCategory([
      item('a', { category: 'B' }),
      item('b'),
      item('c', { category: 'B' }),
    ])
    expect(Object.keys(groups)).toEqual(['B', 'DEFAULT'])
    expect(groups.B.map(({ id }) => id)).toEqual(['a', 'c'])
  })

  it.each([
    ['/projects', '/projects', true],
    ['/projects/12', '/projects', true],
    ['/projects', '/project', false],
    ['/projects', '/', false],
    ['/', '/', true],
  ])('%s のとき %s は現在地か: %s', (pathname, href, expected) => {
    expect(isCurrentPath(pathname, href)).toBe(expected)
  })

  it('g フラグ付きの正規表現でも、毎回同じ結果になる', () => {
    const patterns = [/^\/project\/\d+$/g]
    expect(matchesAnyPath(patterns, '/project/1')).toBe(true)
    expect(matchesAnyPath(patterns, '/project/1')).toBe(true)
    expect(matchesAnyPath(['/project'], '/project/1')).toBe(false)
  })

  it('本文の最大幅は、名前・数値・CSS の値を受ける', () => {
    const named = { narrow: 960, full: '100%' }
    expect(toCssMaxWidth('narrow', named)).toBe('960px')
    expect(toCssMaxWidth(720, named)).toBe('720px')
    expect(toCssMaxWidth('80ch', named)).toBe('80ch')
    expect(toCssMaxWidth('full', named)).toBeUndefined()
  })
})
