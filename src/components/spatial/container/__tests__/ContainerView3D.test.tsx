import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { useEffect } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { DsLocaleProvider } from '@/locale/DsLocaleProvider'
import { JA_MESSAGES } from '@/locale/messages'

import { viewModeStorageKey } from '../../core/hooks/useViewModePreference'
import { resetDefaultSpatialSettingsStore } from '../../core/spatialSettings'
import { stubWebGL, unstubWebGL } from '../../core/__tests__/webgl'
import { CONTAINER_MESSAGES } from '../containerMessages'
import { ContainerView3D, type ContainerView3DProps } from '../ContainerView3D'

import type { ContainerSceneProps } from '../../three/scenes/ContainerScene'

// runtime（three）は jsdom で描けないので、描けたら onReady を呼ぶ見せかけに替える
vi.mock('../../three/scenes/ContainerScene', () => ({
  ContainerScene: (props: ContainerSceneProps) => {
    useEffect(() => {
      props.onReady?.()
    }, [props])
    return (
      <div
        data-testid='container-scene'
        data-count={props.model.items.length}
        data-moving={props.movingId ?? ''}
      />
    )
  },
}))

const sm = JA_MESSAGES.spatial
const cm = CONTAINER_MESSAGES.ja
const size = { width: 50, depth: 50, height: 50 }

const PROPS: ContainerView3DProps = {
  title: '2t 車の積み付け',
  bay: { width: 300, depth: 200, height: 200 },
  items: [
    { id: 'a', label: '箱A', size, position: { x: 0, y: 0, z: 0 } },
    { id: 'b', label: '箱B', size, position: { x: 200, y: 0, z: 0 } },
    { id: 'c', label: '箱C', size, position: { x: 280, y: 0, z: 100 } },
  ],
  viewId: 'test-container',
  estimateNote: '寸法は申告値による見積もりです',
}

const stateOf = (container: HTMLElement) =>
  container
    .querySelector('[data-scene-intent]')
    ?.getAttribute('data-scene-state')

const surface = () =>
  screen.getByRole('group', { name: cm.plan.label(PROPS.title) })

const status = () =>
  screen
    .getAllByRole('status')
    .find((el) => el.getAttribute('aria-live') === 'polite') as HTMLElement

afterEach(() => {
  unstubWebGL()
  resetDefaultSpatialSettingsStore()
  window.localStorage.clear()
})

describe('ContainerView3D', () => {
  it('既定は平面（上から・横からの 2 面図）で、立体の runtime は読まない', () => {
    const { container } = render(<ContainerView3D {...PROPS} />)
    expect(stateOf(container)).toBe('flat')
    expect(
      screen
        .getByRole('button', { name: sm.viewMode.flat })
        .getAttribute('aria-pressed')
    ).toBe('true')
    expect(container.querySelector('[data-plan-view="top"]')).not.toBeNull()
    expect(container.querySelector('[data-plan-view="side"]')).not.toBeNull()
    expect(screen.queryByTestId('container-scene')).toBeNull()
  })

  it('要約・見積もりの注記・一覧を出し、はみ出しを色だけでなく斜線と文言で示す', () => {
    const { container } = render(<ContainerView3D {...PROPS} />)
    expect(screen.getByText(/積載率 \d+%（容積）。3 個/)).toBeInTheDocument()
    expect(screen.getByText(PROPS.estimateNote as string)).toBeInTheDocument()
    expect(
      screen.getByRole('table', { name: sm.table.caption(PROPS.title) })
    ).toBeInTheDocument()
    const overflow = container.querySelector(
      '[data-plan-view="top"] [data-item-id="c"]'
    )
    expect(overflow?.getAttribute('data-status')).toBe('overflow')
    expect(overflow?.getAttribute('fill')).toMatch(/^url\(#/)
    expect(screen.getByText(cm.plan.issueOverflow('箱C'))).toBeInTheDocument()
  })

  it('見積もりの注記は表モードでも出す', () => {
    window.localStorage.setItem(viewModeStorageKey(PROPS.viewId), 'table')
    render(<ContainerView3D {...PROPS} />)
    expect(screen.getByText(PROPS.estimateNote as string)).toBeInTheDocument()
  })

  it('平面の操作面で ] で選び、Enter で移動モード、矢印で動かして Enter で確定する', () => {
    const onMove = vi.fn()
    render(<ContainerView3D {...PROPS} editable onMove={onMove} />)
    const el = surface()
    el.focus()
    fireEvent.keyDown(el, { key: ']' })
    fireEvent.keyDown(el, { key: 'Enter' })
    expect(status().textContent).toBe(cm.move.entered('箱A'))
    // 操作メニューも移動モードに切り替わる
    expect(
      screen.getByRole('button', { name: cm.move.confirm })
    ).toBeInTheDocument()
    fireEvent.keyDown(el, { key: 'ArrowRight', shiftKey: true })
    fireEvent.keyDown(el, { key: 'ArrowDown' })
    fireEvent.keyDown(el, { key: 'Enter' })
    expect(onMove).toHaveBeenCalledWith('a', { x: 100, y: 0, z: 10 })
    expect(status().textContent).toBe(
      sm.announce.move('箱A', cm.position(100, 0, 10))
    )
  })

  it('平面の操作面で ] / [ で選んだ荷物を読み上げる', () => {
    render(<ContainerView3D {...PROPS} editable />)
    const el = surface()
    fireEvent.keyDown(el, { key: ']' })
    expect(status().textContent).toBe(sm.announce.selected('箱A'))
    fireEvent.keyDown(el, { key: '[' })
    expect(status().textContent).toBe(sm.announce.selected('箱C'))
  })

  it('操作メニューで出入りしても、フォーカスを body へ落とさない', () => {
    render(<ContainerView3D {...PROPS} editable />)
    fireEvent.click(screen.getByRole('row', { name: /箱A/ }))
    const enter = screen.getByRole('button', { name: cm.move.enter('箱A') })
    enter.focus()
    fireEvent.click(enter)
    // 入ったら最初の向きのボタンへ
    expect(screen.getByRole('button', { name: cm.move.left })).toHaveFocus()
    fireEvent.click(screen.getByRole('button', { name: cm.move.front }))
    // 動かしている間は、数値欄に動かし中の位置を出す
    expect(
      (
        screen.getByRole('spinbutton', {
          name: cm.field('箱A', cm.axis.z),
        }) as HTMLInputElement
      ).value
    ).toBe('10')
    fireEvent.click(screen.getByRole('button', { name: cm.move.cancel }))
    // 出たら「動かす」へ
    expect(
      screen.getByRole('button', { name: cm.move.enter('箱A') })
    ).toHaveFocus()
  })

  it('Esc で取り消すと元の位置のまま', () => {
    const onMove = vi.fn()
    render(<ContainerView3D {...PROPS} editable onMove={onMove} />)
    const el = surface()
    fireEvent.keyDown(el, { key: ']' })
    fireEvent.keyDown(el, { key: 'Enter' })
    fireEvent.keyDown(el, { key: 'ArrowRight' })
    fireEvent.keyDown(el, { key: 'Escape' })
    expect(onMove).not.toHaveBeenCalled()
    expect(status().textContent).toBe(cm.move.cancelled('箱A'))
  })

  it('操作メニューのボタンだけで動かせる（タッチ・ドラッグの代替）', () => {
    const onMove = vi.fn()
    render(<ContainerView3D {...PROPS} editable onMove={onMove} />)
    // 一覧の行で選ぶ
    fireEvent.click(screen.getByRole('row', { name: /箱A/ }))
    fireEvent.click(screen.getByRole('button', { name: cm.move.enter('箱A') }))
    fireEvent.click(screen.getByRole('button', { name: cm.move.front }))
    fireEvent.click(screen.getByRole('button', { name: cm.move.up }))
    fireEvent.click(screen.getByRole('button', { name: cm.move.confirm }))
    expect(onMove).toHaveBeenCalledWith('a', { x: 0, y: 10, z: 10 })
  })

  it('一覧の数値入力で onMove が呼ばれる（格子へ吸着する）', () => {
    const onMove = vi.fn()
    render(<ContainerView3D {...PROPS} editable onMove={onMove} />)
    const x = screen.getByRole('spinbutton', {
      name: cm.field('箱A', cm.axis.x),
    })
    fireEvent.change(x, { target: { value: '93' } })
    fireEvent.keyDown(x, { key: 'Enter' })
    expect(onMove).toHaveBeenCalledWith('a', { x: 90, y: 0, z: 0 })
    // 呼ぶ側が items を更新しなくても、確定した位置を保つ
    expect(
      (
        screen.getByRole('spinbutton', {
          name: cm.field('箱A', cm.axis.x),
        }) as HTMLInputElement
      ).value
    ).toBe('90')
  })

  it('数値入力で重なる位置は確定せず、読み上げて元に戻す', () => {
    const onMove = vi.fn()
    render(<ContainerView3D {...PROPS} editable onMove={onMove} />)
    const x = screen.getByRole('spinbutton', {
      name: cm.field('箱A', cm.axis.x),
    }) as HTMLInputElement
    fireEvent.change(x, { target: { value: '190' } })
    fireEvent.blur(x)
    expect(onMove).not.toHaveBeenCalled()
    expect(status().textContent).toBe(sm.move.blocked)
    expect(x.value).toBe('0')
  })

  it('入力欄の矢印キーは一覧の行の移動に奪われない', () => {
    render(<ContainerView3D {...PROPS} editable />)
    const x = screen.getByRole('spinbutton', {
      name: cm.field('箱A', cm.axis.x),
    })
    x.focus()
    fireEvent.keyDown(x, { key: 'ArrowDown' })
    expect(document.activeElement).toBe(x)
  })

  it('editable でなければ数値入力も操作メニューも出さない', () => {
    render(<ContainerView3D {...PROPS} />)
    expect(screen.queryByRole('spinbutton')).toBeNull()
    expect(
      screen.queryByRole('group', { name: JA_MESSAGES.common.actionMenu })
    ).toBeNull()
  })

  it('立体を選ぶと runtime を読み、移動モードの位置を立体にも渡す', async () => {
    stubWebGL()
    window.localStorage.setItem(viewModeStorageKey(PROPS.viewId), 'spatial')
    const { container } = render(
      <ContainerView3D {...PROPS} editable selectedId='b' />
    )
    const scene = await screen.findByTestId('container-scene')
    await waitFor(() => expect(stateOf(container)).toBe('ready'))
    expect(scene.getAttribute('data-count')).toBe('3')
    const viewport = screen.getByRole('group', { name: PROPS.title })
    viewport.focus()
    act(() => {
      fireEvent.keyDown(viewport, { key: 'Enter' })
    })
    expect(
      screen.getByTestId('container-scene').getAttribute('data-moving')
    ).toBe('b')
  })

  it('英語', () => {
    render(
      <DsLocaleProvider locale='en'>
        <ContainerView3D {...PROPS} editable />
      </DsLocaleProvider>
    )
    expect(
      screen.getByRole('group', {
        name: CONTAINER_MESSAGES.en.plan.label(PROPS.title),
      })
    ).toBeInTheDocument()
    expect(screen.getByText(/Load \d+% \(volume\)/)).toBeInTheDocument()
    expect(
      within(screen.getByRole('table')).getByRole('spinbutton', {
        name: CONTAINER_MESSAGES.en.field('箱A', CONTAINER_MESSAGES.en.axis.x),
      })
    ).toBeInTheDocument()
  })
})
