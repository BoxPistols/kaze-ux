import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { useEffect } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { DsLocaleProvider } from '@/locale/DsLocaleProvider'
import { EN_MESSAGES, JA_MESSAGES } from '@/locale/messages'

import { viewModeStorageKey } from '../../core/hooks/useViewModePreference'
import { SpatialSettingsProvider } from '../../core/SpatialSettingsProvider'
import { resetDefaultSpatialSettingsStore } from '../../core/spatialSettings'
import { stubWebGL, unstubWebGL } from '../../core/__tests__/webgl'
import { Columns3D, type Columns3DProps } from '../Columns3D'
import { COLUMNS_MESSAGES } from '../columnsMessages'

import type { ColumnsSceneProps } from '../../three/scenes/ColumnsScene'

// runtime（three）は jsdom で描けないので、描けたら onReady を呼ぶ見せかけに替える
vi.mock('../../three/scenes/ColumnsScene', () => ({
  ColumnsScene: (props: ColumnsSceneProps) => {
    useEffect(() => {
      props.onReady?.()
    }, [props])
    return (
      <div
        data-testid='columns-scene'
        data-selected={props.selectedId ?? ''}
        data-count={props.model.cells.length}
      />
    )
  },
}))

const ja = JA_MESSAGES.spatial
const cj = COLUMNS_MESSAGES.ja

const PROPS: Columns3DProps = {
  title: '担当者別の未完了',
  rows: ['佐藤', '鈴木'],
  columns: ['1週', '2週', '3週'],
  values: [
    [3, 0, 12],
    [null, -2, 7],
  ],
  unit: '件',
  viewId: 'test-columns',
}

const stateOf = (container: HTMLElement) =>
  container
    .querySelector('[data-scene-intent]')
    ?.getAttribute('data-scene-state')

const heatmap = () => screen.getByRole('table', { name: PROPS.title })

afterEach(() => {
  unstubWebGL()
  resetDefaultSpatialSettingsStore()
  window.localStorage.clear()
})

describe('Columns3D', () => {
  it('既定は平面のヒートマップで、立体の runtime は読まない', () => {
    const { container } = render(<Columns3D {...PROPS} />)
    expect(stateOf(container)).toBe('flat')
    expect(heatmap()).toBeInTheDocument()
    expect(
      screen
        .getByRole('button', { name: ja.viewMode.flat })
        .getAttribute('aria-pressed')
    ).toBe('true')
    expect(screen.queryByTestId('columns-scene')).toBeNull()
    // 要約は最大・最小から作る
    expect(
      screen.getByText(/最大は 佐藤 × 3週（12件）、最小は 鈴木 × 2週（-2件）/)
    ).toBeInTheDocument()
  })

  it('ヒートマップと一覧の両方に全部の値が出る', () => {
    render(<Columns3D {...PROPS} />)
    const flat = within(heatmap())
    for (const text of ['3件', '0件', '12件', '-2件', '7件']) {
      expect(flat.getByText(text)).toBeInTheDocument()
    }
    expect(flat.getByRole('rowheader', { name: '佐藤' })).toBeInTheDocument()
    expect(flat.getByRole('columnheader', { name: '3週' })).toBeInTheDocument()
    const list = within(
      screen.getByRole('table', { name: ja.table.caption(PROPS.title) })
    )
    expect(list.getByText('12件')).toBeInTheDocument()
    expect(list.getAllByRole('row')).toHaveLength(1 + 6)
  })

  it('null は値なし（破線）、負の値は注記を付けて表にだけ出す', () => {
    const { container } = render(<Columns3D {...PROPS} />)
    const missing = container.querySelector('[data-cell-kind="missing"]')
    expect(missing?.textContent).toContain(cj.missing)
    const negative = container.querySelector('[data-cell-kind="negative"]')
    expect(negative?.textContent).toContain(cj.negativeMark)
    expect(screen.getAllByText(cj.negativeNote).length).toBeGreaterThan(0)
  })

  it('WebGL が無いと「立体」は無効で、理由を出して平面のまま', () => {
    const { container } = render(<Columns3D {...PROPS} />)
    const spatial = screen.getByRole('button', { name: ja.viewMode.spatial })
    expect(spatial.getAttribute('aria-disabled')).toBe('true')
    expect(screen.getByText(ja.status.unsupported)).toBeInTheDocument()
    fireEvent.click(spatial)
    expect(stateOf(container)).toBe('flat')
    expect(screen.queryByTestId('columns-scene')).toBeNull()
  })

  it('立体を選ぶと保存し、runtime を読んで ready になる', async () => {
    stubWebGL()
    const { container } = render(
      <SpatialSettingsProvider tierOverride='high' persist={false}>
        <Columns3D {...PROPS} />
      </SpatialSettingsProvider>
    )
    fireEvent.click(screen.getByRole('button', { name: ja.viewMode.spatial }))
    expect(window.localStorage.getItem(viewModeStorageKey(PROPS.viewId))).toBe(
      'spatial'
    )
    const scene = await screen.findByTestId('columns-scene')
    expect(scene.getAttribute('data-count')).toBe('6')
    expect(stateOf(container)).toBe('ready')
    // 操作領域とキー表示つきの視点ボタン
    expect(screen.getByRole('group', { name: PROPS.title })).toBeInTheDocument()
    expect(
      screen.getByRole('toolbar', { name: ja.controls.label })
    ).toBeInTheDocument()
  })

  it('] で次のセルを選び、立体と一覧に同期する', async () => {
    stubWebGL()
    const onSelectCell = vi.fn()
    window.localStorage.setItem(viewModeStorageKey(PROPS.viewId), 'spatial')
    render(
      <SpatialSettingsProvider tierOverride='high' persist={false}>
        <Columns3D {...PROPS} onSelectCell={onSelectCell} />
      </SpatialSettingsProvider>
    )
    const scene = await screen.findByTestId('columns-scene')
    const viewport = screen.getByRole('group', { name: PROPS.title })
    act(() => viewport.focus())
    fireEvent.keyDown(viewport, { key: ']' })
    expect(onSelectCell).toHaveBeenCalledTimes(1)
    const cell = onSelectCell.mock.calls[0][0] as {
      row: number
      column: number
    }
    expect(cell).toEqual(
      expect.objectContaining({ row: expect.any(Number) as number })
    )
    expect(scene.getAttribute('data-selected')).toBe(
      `r${cell.row}-c${cell.column}`
    )
  })

  it('表モードでは一覧が本体になり、平面の図は出さない', () => {
    render(<Columns3D {...PROPS} />)
    fireEvent.click(screen.getByRole('button', { name: ja.viewMode.table }))
    expect(screen.queryByRole('table', { name: PROPS.title })).toBeNull()
    expect(
      screen.getByRole('table', { name: ja.table.caption(PROPS.title) })
    ).toBeInTheDocument()
    expect(window.localStorage.getItem(viewModeStorageKey(PROPS.viewId))).toBe(
      'table'
    )
  })

  it('平面のセルを押すと選択し、aria-current を付ける', () => {
    const onSelectCell = vi.fn()
    const { container } = render(
      <Columns3D {...PROPS} onSelectCell={onSelectCell} />
    )
    const cell = container.querySelector(
      '[data-cell-id="r0-c2"]'
    ) as HTMLElement
    fireEvent.click(cell)
    expect(onSelectCell).toHaveBeenCalledWith({ row: 0, column: 2 })
    expect(cell.getAttribute('aria-current')).toBe('true')
  })

  it('英語では EN の文言を出す', () => {
    render(
      <DsLocaleProvider locale='en'>
        <Columns3D {...PROPS} />
      </DsLocaleProvider>
    )
    expect(
      screen.getByRole('button', { name: EN_MESSAGES.spatial.viewMode.flat })
    ).toBeInTheDocument()
    expect(screen.getByText(/^Highest is 佐藤 × 3週/)).toBeInTheDocument()
  })
})
