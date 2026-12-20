import { act, renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { JA_MESSAGES } from '@/locale/messages'

import { CONTAINER_MESSAGES } from '../containerMessages'
import { NUDGE_ANNOUNCE_MS, screenToGround, useMoveMode } from '../useMoveMode'

import type { ContainerBay, ContainerItem } from '../containerTypes'

const bay: ContainerBay = { width: 300, depth: 200, height: 200 }
const size = { width: 50, depth: 50, height: 50 }
const ITEMS: ContainerItem[] = [
  { id: 'a', label: '箱A', size, position: { x: 0, y: 0, z: 0 } },
  { id: 'b', label: '箱B', size, position: { x: 200, y: 0, z: 0 } },
]
const sm = JA_MESSAGES.spatial
const cm = CONTAINER_MESSAGES.ja

const setup = (overrides: { getBearing?: () => number } = {}) => {
  const onCommit = vi.fn()
  const onDraft = vi.fn()
  const announce = vi.fn()
  const hook = renderHook(() =>
    useMoveMode({
      bay,
      items: ITEMS,
      selectedId: 'a',
      enabled: true,
      onCommit,
      onDraft,
      announce,
      messages: {
        container: cm,
        moved: sm.announce.move,
        blocked: sm.move.blocked,
      },
      ...overrides,
    })
  )
  const key = (key: string, shiftKey = false) => {
    let handled = false
    act(() => {
      handled = hook.result.current.handleKey({ key, shiftKey })
    })
    return handled
  }
  const lastDraft = () => onDraft.mock.calls.at(-1)?.[0]
  return { hook, key, onCommit, onDraft, announce, lastDraft }
}

describe('useMoveMode', () => {
  it('Enter で入り、矢印で 1 目（10cm）、Shift で 10 目動かして、Enter で確定する', () => {
    const { hook, key, onCommit, announce, lastDraft } = setup()
    expect(key('ArrowRight')).toBe(false) // モードの外では矢印を奪わない
    expect(key('Enter')).toBe(true)
    expect(hook.result.current.movingId).toBe('a')
    expect(announce).toHaveBeenLastCalledWith(cm.move.entered('箱A'))

    key('ArrowRight')
    expect(lastDraft()).toEqual({ id: 'a', position: { x: 10, y: 0, z: 0 } })
    key('ArrowDown', true)
    expect(lastDraft()).toEqual({ id: 'a', position: { x: 10, y: 0, z: 100 } })
    key('PageUp')
    expect(lastDraft()).toEqual({ id: 'a', position: { x: 10, y: 10, z: 100 } })
    key('PageDown')
    key('ArrowUp')
    expect(lastDraft()).toEqual({ id: 'a', position: { x: 10, y: 0, z: 90 } })

    key('Enter')
    expect(onCommit).toHaveBeenCalledWith('a', { x: 10, y: 0, z: 90 })
    expect(announce).toHaveBeenLastCalledWith(
      sm.announce.move('箱A', cm.position(10, 0, 90))
    )
    expect(hook.result.current.movingId).toBeNull()
    expect(lastDraft()).toBeNull()
  })

  it('Esc で取り消し、確定しない', () => {
    const { hook, key, onCommit, announce, lastDraft } = setup()
    key('Enter')
    key('ArrowRight', true)
    expect(key('Escape')).toBe(true)
    expect(onCommit).not.toHaveBeenCalled()
    expect(announce).toHaveBeenLastCalledWith(cm.move.cancelled('箱A'))
    expect(hook.result.current.movingId).toBeNull()
    expect(lastDraft()).toBeNull()
    // モードの外の Esc は次の段（選択の解除など）に任せる
    expect(key('Escape')).toBe(false)
  })

  it('荷台の外へは出さない', () => {
    const { key, lastDraft } = setup()
    key('Enter')
    key('ArrowLeft', true)
    key('ArrowUp')
    key('PageDown')
    expect(lastDraft()).toEqual({ id: 'a', position: { x: 0, y: 0, z: 0 } })
  })

  it('重なる位置では確定せず、置けないことを読み上げてモードに留まる', () => {
    const { hook, key, onCommit, announce } = setup()
    key('Enter')
    // 200cm 右の箱B に重なる位置へ
    key('ArrowRight', true)
    key('ArrowRight', true)
    key('Enter')
    expect(onCommit).not.toHaveBeenCalled()
    expect(announce).toHaveBeenLastCalledWith(sm.move.blocked)
    expect(hook.result.current.movingId).toBe('a')
  })

  it('動かしている間は位置を読み上げる（連打は 1 回にまとめる）', () => {
    vi.useFakeTimers()
    const { key, announce } = setup()
    key('Enter')
    announce.mockClear()
    key('ArrowRight')
    key('ArrowRight')
    key('ArrowRight')
    expect(announce).not.toHaveBeenCalled()
    act(() => {
      vi.advanceTimersByTime(NUDGE_ANNOUNCE_MS)
    })
    expect(announce).toHaveBeenCalledTimes(1)
    expect(announce).toHaveBeenLastCalledWith(
      cm.move.nudged(cm.position(30, 0, 0), [])
    )
    vi.useRealTimers()
  })

  it('端に当たった・重なっていることも添える。確定したら移動中の読み上げは出さない', () => {
    vi.useFakeTimers()
    const { key, announce } = setup()
    key('Enter')
    key('ArrowLeft')
    act(() => {
      vi.advanceTimersByTime(NUDGE_ANNOUNCE_MS)
    })
    expect(announce).toHaveBeenLastCalledWith(
      cm.move.nudged(cm.position(0, 0, 0), [cm.move.atEdge])
    )
    // 200cm 右の箱B に重なる位置へ
    key('ArrowRight', true)
    key('ArrowRight', true)
    act(() => {
      vi.advanceTimersByTime(NUDGE_ANNOUNCE_MS)
    })
    expect(announce).toHaveBeenLastCalledWith(
      cm.move.nudged(cm.position(200, 0, 0), [cm.status.overlap])
    )
    key('ArrowRight')
    key('Escape')
    act(() => {
      vi.advanceTimersByTime(NUDGE_ANNOUNCE_MS)
    })
    expect(announce).toHaveBeenLastCalledWith(cm.move.cancelled('箱A'))
    vi.useRealTimers()
  })

  it('矢印は視点の向き（90° 単位）に合わせる', () => {
    const { key, lastDraft } = setup({ getBearing: () => 90 })
    key('Enter')
    // 東を向いているとき、画面の上（↑）は +x
    key('ArrowUp')
    expect(lastDraft()).toEqual({ id: 'a', position: { x: 10, y: 0, z: 0 } })
  })

  it('操作メニュー用の nudge / commit / cancel も同じ規則', () => {
    const { hook, onCommit } = setup()
    act(() => {
      hook.result.current.enter('a')
    })
    act(() => {
      hook.result.current.nudge('front', 3)
    })
    act(() => {
      hook.result.current.commit()
    })
    expect(onCommit).toHaveBeenCalledWith('a', { x: 0, y: 0, z: 30 })
  })

  it('IME 変換中・修飾キー付きのキーは扱わない', () => {
    const { hook } = setup()
    let handled = true
    act(() => {
      handled = hook.result.current.handleKey({
        key: 'Enter',
        shiftKey: false,
        isComposing: true,
      })
    })
    expect(handled).toBe(false)
    act(() => {
      handled = hook.result.current.handleKey({
        key: 'Enter',
        shiftKey: false,
        ctrlKey: true,
      })
    })
    expect(handled).toBe(false)
  })
})

describe('screenToGround', () => {
  it('向き 0 では ↑ が奥（-z）、→ が +x', () => {
    expect(screenToGround('back', 0)).toEqual([0, -1])
    expect(screenToGround('right', 0)).toEqual([1, 0])
    expect(screenToGround('front', 0)).toEqual([0, 1])
    expect(screenToGround('left', 0)).toEqual([-1, 0])
  })

  it('向きは 90° 単位に丸める', () => {
    expect(screenToGround('back', -45)).toEqual([0, -1])
    expect(screenToGround('back', -50)).toEqual([-1, 0])
    expect(screenToGround('right', 180)).toEqual([-1, 0])
  })
})
