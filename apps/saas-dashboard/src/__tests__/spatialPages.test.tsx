import { ThemeProvider } from '@mui/material/styles'
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import type { ReactNode } from 'react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, describe, expect, it } from 'vitest'

import { SpatialSettingsProvider } from '@/components/spatial/core'
import {
  stubWebGL,
  unstubWebGL,
} from '@/components/spatial/core/__tests__/webgl'
import { resetDefaultSpatialSettingsStore } from '@/components/spatial/core/spatialSettings'
import { hookUseTheme } from '@/hooks/useTheme'
import { DsLocaleProvider } from '@/locale/DsLocaleProvider'
import { EN_MESSAGES } from '@/locale/messages'
import { SidebarProvider } from '@/layouts/sidebar'
import { CalendarSettingsProvider } from '@/providers/CalendarSettingsProvider'

import { offices } from '~/data/offices'
import { projects } from '~/data/projects'
import { teamMembers } from '~/data/team'
import { MapPage } from '~/pages/MapPage'
import { SettingsPage } from '~/pages/SettingsPage'
import { TeamPage } from '~/pages/TeamPage'
import { workloadMatrix } from '~/utils/workload'

/** アプリと同じ React Router の future フラグ（警告を出さず、本番と同じ挙動で描く） */
const ROUTER_FUTURE = { v7_startTransition: true, v7_relativeSplatPath: true }

const t = EN_MESSAGES.spatial
const WORKLOAD_TITLE = 'Open tasks per member and week'

/** アプリと同じく英語の DS 文言で描く。settings を渡すと立体の設定を固定する */
const renderPage = (
  page: ReactNode,
  settings?: { quality: 'auto' | 'saver' | 'off' }
) => {
  const Providers = ({ children }: { children: ReactNode }) => {
    const { theme } = hookUseTheme()
    return (
      <DsLocaleProvider locale='en'>
        <SpatialSettingsProvider defaultSettings={settings} persist={false}>
          <ThemeProvider theme={theme}>
            <CalendarSettingsProvider>
              <SidebarProvider>
                <MemoryRouter future={ROUTER_FUTURE}>{children}</MemoryRouter>
              </SidebarProvider>
            </CalendarSettingsProvider>
          </ThemeProvider>
        </SpatialSettingsProvider>
      </DsLocaleProvider>
    )
  }
  return render(
    <Providers>
      <Routes>
        <Route path='/' element={page} />
      </Routes>
    </Providers>
  )
}

afterEach(() => {
  unstubWebGL()
  resetDefaultSpatialSettingsStore()
  window.localStorage.clear()
})

describe('MapPage（拠点の柱）', () => {
  it('「Office Locations」は見出しの 1 か所だけ', () => {
    renderPage(<MapPage />)
    expect(
      screen.getByRole('heading', { level: 1, name: 'Office Locations' })
    ).toBeTruthy()
    expect(screen.getAllByText(/Office Locations/)).toHaveLength(1)
  })

  it('WebGL が無いときは代わりの図と、人数つきの一覧を出す', () => {
    const { container } = renderPage(<MapPage />)
    expect(
      container.querySelector('[data-map-fallback="unsupported"]')
    ).not.toBeNull()
    expect(screen.getByText(t.status.unsupported)).toBeTruthy()

    const list = within(
      screen.getByRole('table', { name: t.table.caption('Offices') })
    )
    for (const office of offices) {
      const row = list.getByRole('row', { name: new RegExp(office.name) })
      expect(
        within(row).getByText(`${office.employees} employees`)
      ).toBeTruthy()
      expect(within(row).getByText(office.address)).toBeTruthy()
    }
  })

  it('既定は平面（真上）で、一覧の行を選ぶと選択が付く', () => {
    renderPage(<MapPage />)
    expect(
      screen
        .getByRole('button', { name: t.viewMode.flat })
        .getAttribute('aria-pressed')
    ).toBe('true')
    const list = screen.getByRole('table', { name: t.table.caption('Offices') })
    const osaka = within(list).getByRole('row', { name: /Osaka Office/ })
    fireEvent.click(osaka)
    expect(osaka.getAttribute('aria-current')).toBe('true')
  })
})

describe('TeamPage（負荷の山）', () => {
  const matrix = workloadMatrix(
    projects,
    teamMembers.map((m) => ({ id: m.id, name: m.name }))
  )

  it('Workload 節は既定が平面のヒートマップで、全部の値を持つ', () => {
    renderPage(<TeamPage />)
    expect(
      screen.getByRole('heading', { level: 2, name: 'Workload' })
    ).toBeTruthy()
    const heatmap = within(screen.getByRole('table', { name: WORKLOAD_TITLE }))
    for (const member of teamMembers) {
      expect(heatmap.getByRole('rowheader', { name: member.name })).toBeTruthy()
    }
    for (const week of matrix.weeks) {
      expect(
        heatmap.getByRole('columnheader', { name: week.label })
      ).toBeTruthy()
    }
    // DOM の等価物（一覧）に人 × 週のすべてのセルがある
    const list = within(
      screen.getByRole('table', { name: t.table.caption(WORKLOAD_TITLE) })
    )
    expect(list.getAllByRole('row')).toHaveLength(
      1 + teamMembers.length * matrix.weeks.length
    )
  })

  it('WebGL が無いと「立体」は無効で、理由を出す', () => {
    renderPage(<TeamPage />)
    const spatial = screen.getByRole('button', { name: t.viewMode.spatial })
    expect(spatial.getAttribute('aria-disabled')).toBe('true')
    expect(screen.getByText(t.status.unsupported)).toBeTruthy()
  })

  it('利用者が立体を切ったときは、WebGL があっても「立体」を無効にして理由を出す', () => {
    stubWebGL()
    renderPage(<TeamPage />, { quality: 'off' })
    const spatial = screen.getByRole('button', { name: t.viewMode.spatial })
    expect(spatial.getAttribute('aria-disabled')).toBe('true')
    expect(screen.getByText(t.status.userOff)).toBeTruthy()
  })

  it('表モードでは一覧が本体になり、平面の図は出さない', () => {
    renderPage(<TeamPage />)
    fireEvent.click(screen.getByRole('button', { name: t.viewMode.table }))
    expect(screen.queryByRole('table', { name: WORKLOAD_TITLE })).toBeNull()
    expect(
      screen.getByRole('table', { name: t.table.caption(WORKLOAD_TITLE) })
    ).toBeTruthy()
  })

  it('セルを選ぶと、そのメンバーのその週のタスクへのリンクを出す', () => {
    const { container } = renderPage(<TeamPage />)
    const row = matrix.values.findIndex((r) => r.some((v) => v > 0))
    // デモデータは今日基準にずらしてあるので、6 週の中に必ずタスクがある
    expect(row).toBeGreaterThanOrEqual(0)
    const column = matrix.values[row].findIndex((v) => v > 0)
    const cell = container.querySelector(
      `[data-columns-flat] [data-cell-id="r${row}-c${column}"]`
    )
    expect(cell).not.toBeNull()
    fireEvent.click(cell as Element)

    const section = screen.getByRole('region', {
      name: `${teamMembers[row].name} · week of ${matrix.weeks[column].label}`,
    })
    const links = within(section).getAllByRole('link')
    expect(links).toHaveLength(matrix.values[row][column])
    const task = matrix.tasks[row][column][0]
    expect(
      within(section)
        .getByRole('link', { name: task.title })
        .getAttribute('href')
    ).toBe(`/projects/${task.projectId}`)
  })

  // 人数の分だけ確認の窓を開閉するので、混んだ環境では既定の 5 秒を超える
  it('メンバーが 0 人のときは絵つきの空の状態を出す', async () => {
    renderPage(<TeamPage />)
    // 全員を外す
    for (const member of teamMembers) {
      fireEvent.click(
        screen.getByRole('button', { name: `Actions for ${member.name}` })
      )
      fireEvent.click(screen.getByRole('menuitem', { name: 'Remove' }))
      fireEvent.click(
        within(screen.getByRole('dialog')).getByRole('button', {
          name: 'Remove',
        })
      )
      // 確認の窓が閉じるまで、背面は aria-hidden になっている
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    }
    expect(screen.getByText('No team members yet')).toBeTruthy()
    expect(
      document.querySelector('[data-decor-motion]')?.closest('[aria-hidden]')
    ).not.toBeNull()
    expect(screen.queryByRole('heading', { name: 'Workload' })).toBeNull()
  }, 20_000)
})

describe('SettingsPage（3D と動きの設定）', () => {
  it('Appearance に SpatialPreferences を置く', () => {
    renderPage(<SettingsPage />)
    fireEvent.click(screen.getByRole('tab', { name: 'Appearance' }))
    expect(
      screen.getByRole('heading', { name: t.preferences.title })
    ).toBeTruthy()
    expect(
      screen.getByRole('group', { name: t.preferences.title })
    ).toBeTruthy()
    fireEvent.click(
      screen.getByRole('button', { name: t.preferences.motionReduce })
    )
    expect(
      screen
        .getByRole('button', { name: t.preferences.motionReduce })
        .getAttribute('aria-pressed')
    ).toBe('true')
  })
})
