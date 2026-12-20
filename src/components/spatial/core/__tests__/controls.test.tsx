import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { DsLocaleProvider } from '@/locale/DsLocaleProvider'
import { EN_MESSAGES, JA_MESSAGES } from '@/locale/messages'
import type { SpatialItem } from '@/types/spatial'

import { FollowChip } from '../FollowChip'
import { offscreenPlacement, OffscreenIndicator } from '../OffscreenIndicator'
import { SceneObjectList } from '../SceneObjectList'
import { ViewControls } from '../ViewControls'

import { createFakeApi } from './fakeApi'

const ja = JA_MESSAGES.spatial

afterEach(() => {
  vi.useRealTimers()
})

describe('ViewControls', () => {
  it('toolbar の名前と、ボタンの名前（キーは Tooltip）を持つ', () => {
    const { api } = createFakeApi('orbit')
    render(<ViewControls api={api} />)
    const toolbar = screen.getByRole('toolbar', { name: ja.controls.label })
    expect(toolbar).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: ja.controls.zoomIn }))
    expect(api.zoomBy).toHaveBeenCalledWith(1, { reason: 'user' })
    fireEvent.click(
      screen.getByRole('button', { name: ja.controls.rotateLeft })
    )
    expect(api.rotateBy).toHaveBeenCalledWith(-15, { reason: 'user' })
  })

  it('「元の視点に戻す」は既定の視点にいないときだけ押せる', () => {
    const { api, emitMoveEnd } = createFakeApi('orbit')
    render(<ViewControls api={api} />)
    const reset = () => screen.getByRole('button', { name: ja.controls.reset })
    // disabled ではなく aria-disabled（押した後もフォーカスを留める）
    expect(reset().getAttribute('aria-disabled')).toBe('true')
    expect((reset() as HTMLButtonElement).disabled).toBe(false)
    fireEvent.click(reset())
    expect(api.resetView).not.toHaveBeenCalled()
    act(() => emitMoveEnd({ bearing: 30 }, 'user'))
    expect(reset().getAttribute('aria-disabled')).toBeNull()
    reset().focus()
    fireEvent.click(reset())
    expect(api.resetView).toHaveBeenCalled()
    // 戻り終えて押せなくなっても、フォーカスはボタンに残る
    act(() => emitMoveEnd({ bearing: 0 }, 'user'))
    expect(reset().getAttribute('aria-disabled')).toBe('true')
    expect(document.activeElement).toBe(reset())
  })

  it('方位磁針: 押すと北、長押しで真上から', () => {
    vi.useFakeTimers()
    const { api } = createFakeApi('map')
    render(<ViewControls api={api} />)
    const compass = screen.getByRole('button', { name: ja.controls.north })
    fireEvent.click(compass)
    expect(api.resetNorth).toHaveBeenLastCalledWith({
      topDown: false,
      reason: 'user',
    })
    fireEvent.pointerDown(compass)
    act(() => {
      vi.advanceTimersByTime(500)
    })
    expect(api.resetNorth).toHaveBeenLastCalledWith({
      topDown: true,
      reason: 'user',
    })
    // 長押しの後の click では北に戻し直さない
    fireEvent.pointerUp(compass)
    fireEvent.click(compass)
    expect(api.resetNorth).toHaveBeenCalledTimes(2)
  })

  it('名前付きの視点と、足した操作', () => {
    const { api } = createFakeApi('orbit')
    const fitAll = vi.fn()
    render(
      <ViewControls
        api={api}
        presets={['top', 'iso']}
        extraActions={[
          {
            id: 'fit',
            label: ja.controls.fitAll,
            icon: <span />,
            onClick: fitAll,
          },
        ]}
      />
    )
    fireEvent.click(
      screen.getByRole('button', { name: ja.controls.presets.iso })
    )
    expect(api.setCamera).toHaveBeenCalledWith(
      { pitch: 55, bearing: -45 },
      { reason: 'preset' }
    )
    fireEvent.click(screen.getByRole('button', { name: ja.controls.fitAll }))
    expect(fitAll).toHaveBeenCalled()
  })

  it('英語の文言', () => {
    const { api } = createFakeApi('map')
    render(
      <DsLocaleProvider locale='en'>
        <ViewControls api={api} />
      </DsLocaleProvider>
    )
    expect(
      screen.getByRole('button', { name: EN_MESSAGES.spatial.controls.north })
    ).toBeInTheDocument()
  })
})

const ITEMS: SpatialItem[] = [
  { id: 'a', label: '札幌', value: 1200, unit: 'kg' },
  { id: 'b', label: '仙台', value: 800, unit: 'kg', description: '遅延あり' },
  { id: 'c', label: '那覇', value: 300, unit: 'kg' },
]

describe('SceneObjectList', () => {
  it('caption と th scope で表の構造を持つ', () => {
    render(<SceneObjectList title='倉庫の在庫' items={ITEMS} />)
    expect(
      screen.getByRole('table', { name: ja.table.caption('倉庫の在庫') })
    ).toBeInTheDocument()
    expect(
      screen.getByRole('columnheader', { name: ja.table.name })
    ).toBeInTheDocument()
    expect(screen.getByRole('rowheader', { name: '仙台' })).toBeInTheDocument()
    expect(screen.getByText('1,200kg')).toBeInTheDocument()
  })

  it('↑↓ で行を移り、Enter で選んで視点を寄せる', () => {
    const { api } = createFakeApi('orbit')
    const onSelect = vi.fn()
    render(
      <SceneObjectList
        title='倉庫'
        items={ITEMS}
        api={api}
        onSelect={onSelect}
      />
    )
    const rows = screen.getAllByRole('row').slice(1)
    expect(rows[0].getAttribute('tabindex')).toBe('0')
    rows[0].focus()
    fireEvent.keyDown(rows[0], { key: 'ArrowDown' })
    expect(rows[1]).toHaveFocus()
    fireEvent.keyDown(rows[1], { key: 'Enter' })
    expect(onSelect).toHaveBeenCalledWith('b')
    expect(api.frame).toHaveBeenCalledWith(['b'], { reason: 'frame' })
  })

  it('選ばれている行は aria-current', () => {
    render(<SceneObjectList title='倉庫' items={ITEMS} selectedId='c' />)
    const row = screen.getByRole('row', { name: /那覇/ })
    expect(row.getAttribute('aria-current')).toBe('true')
  })

  it('onSelect が無ければ読むだけの表（行に Tab で止まらない）', () => {
    render(<SceneObjectList title='倉庫' items={ITEMS} />)
    const rows = screen.getAllByRole('row').slice(1)
    for (const row of rows) expect(row.getAttribute('tabindex')).toBeNull()
  })

  it('行が減っても、どれか 1 行は Tab で止まる', () => {
    const onSelect = vi.fn()
    const { rerender } = render(
      <SceneObjectList title='倉庫' items={ITEMS} onSelect={onSelect} />
    )
    const rows = screen.getAllByRole('row').slice(1)
    rows[0].focus()
    fireEvent.keyDown(rows[0], { key: 'End' })
    expect(rows[2]).toHaveFocus()
    rerender(
      <SceneObjectList
        title='倉庫'
        items={ITEMS.slice(0, 1)}
        onSelect={onSelect}
      />
    )
    const [only] = screen.getAllByRole('row').slice(1)
    expect(only.getAttribute('tabindex')).toBe('0')
  })

  it('空のときは空であることを出す', () => {
    render(<SceneObjectList title='倉庫' items={[]} />)
    expect(screen.getByText(ja.table.empty)).toBeInTheDocument()
  })
})

describe('FollowChip', () => {
  it('追従の状態を aria-pressed で伝え、押すたびに切り替える', () => {
    const onStart = vi.fn()
    const onStop = vi.fn()
    const { rerender } = render(
      <FollowChip
        label='3 号車'
        following={false}
        onStart={onStart}
        onStop={onStop}
      />
    )
    const chip = screen.getByRole('button', { name: ja.follow.start('3 号車') })
    expect(chip.getAttribute('aria-pressed')).toBe('false')
    fireEvent.click(chip)
    expect(onStart).toHaveBeenCalled()
    rerender(
      <FollowChip label='3 号車' following onStart={onStart} onStop={onStop} />
    )
    fireEvent.click(
      screen.getByRole('button', { name: ja.follow.following('3 号車') })
    )
    expect(onStop).toHaveBeenCalled()
  })
})

describe('OffscreenIndicator', () => {
  it('画面内なら出さず、外なら中心から見た向きで縁へ寄せる', () => {
    const size = { width: 200, height: 100 }
    expect(offscreenPlacement({ x: 50, y: 50 }, size)).toBeNull()
    const right = offscreenPlacement({ x: 400, y: 50 }, size)
    expect(right).toEqual({ left: 184, top: 50, angleDeg: 0 })
    const up = offscreenPlacement({ x: 100, y: -100 }, size)
    expect(up?.top).toBe(16)
    expect(up?.angleDeg).toBe(-90)
  })

  it('印を押すとその対象へ寄る', () => {
    const onActivate = vi.fn()
    render(
      <OffscreenIndicator
        width={200}
        height={100}
        targets={[
          { id: 'in', label: '中', x: 10, y: 10 },
          { id: 'out', label: '2 号車', x: 500, y: 10 },
        ]}
        onActivate={onActivate}
      />
    )
    expect(screen.queryByRole('button', { name: '中' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: '2 号車' }))
    expect(onActivate).toHaveBeenCalledWith('out')
  })
})
