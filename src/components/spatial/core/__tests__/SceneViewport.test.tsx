import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { JA_MESSAGES } from '@/locale/messages'
import { compassPoint } from '@/themes/spatialMath'
import type { SpatialNavigation } from '@/types/spatial'

import { normalizeWheelDelta } from '../hooks/useCooperativeGestures'
import { ANNOUNCE_DELAY_MS } from '../SceneAnnouncer'
import { SceneViewport } from '../SceneViewport'

import { createFakeApi } from './fakeApi'

const ja = JA_MESSAGES.spatial

const setup = (
  navigation: SpatialNavigation = 'map',
  extra: Partial<Parameters<typeof SceneViewport>[0]> = {}
) => {
  const fake = createFakeApi(navigation)
  render(
    <SceneViewport
      label='拠点の地図'
      kind={navigation === 'map' ? 'map' : 'scene'}
      navigation={navigation}
      api={fake.api}
      count={3}
      {...extra}>
      <button type='button'>中のボタン</button>
    </SceneViewport>
  )
  const region = screen.getByRole('group', { name: '拠点の地図' })
  return { ...fake, region }
}

describe('SceneViewport', () => {
  it('Tab で止まる 1 つの group で、役割とキー操作の説明を持つ', () => {
    const { region } = setup('map')
    expect(region.getAttribute('tabindex')).toBe('0')
    expect(region.getAttribute('aria-roledescription')).toBe(
      ja.roleDescription.map
    )
    const describedBy = region.getAttribute('aria-describedby') ?? ''
    const hint = document.getElementById(describedBy.split(' ')[0])
    // 視点のキー（F・Home・Esc）まで案内する。選べない領域では ] / [ を出さない
    expect(hint?.textContent).toBe(
      ja.hint.keyboardJoin([ja.hint.keyboardMap, ja.hint.keyboardView])
    )
  })

  it('対象を選べる領域では ] / [ と Enter も案内する', () => {
    const { region } = setup('orbit', { onNext: () => {}, onPrev: () => {} })
    const describedBy = region.getAttribute('aria-describedby') ?? ''
    const hint = document.getElementById(describedBy.split(' ')[0])
    expect(hint?.textContent).toBe(
      ja.hint.keyboardJoin([
        ja.hint.keyboardOrbit,
        ja.hint.keyboardSelect,
        ja.hint.keyboardView,
      ])
    )
  })

  describe('キー操作', () => {
    it('map: 矢印で移動、Shift + 矢印で回転と傾き、+ / - で拡大（Shift でも 1 段）', () => {
      const { api, region } = setup('map')
      const reason = { reason: 'keyboard' }
      fireEvent.keyDown(region, { key: 'ArrowLeft' })
      expect(api.panBy).toHaveBeenLastCalledWith(-100, 0, reason)
      fireEvent.keyDown(region, { key: 'ArrowDown' })
      expect(api.panBy).toHaveBeenLastCalledWith(0, 100, reason)
      fireEvent.keyDown(region, { key: 'ArrowLeft', shiftKey: true })
      expect(api.rotateBy).toHaveBeenLastCalledWith(-15, reason)
      fireEvent.keyDown(region, { key: 'ArrowUp', shiftKey: true })
      expect(api.pitchBy).toHaveBeenLastCalledWith(10, reason)
      fireEvent.keyDown(region, { key: '=' })
      expect(api.zoomBy).toHaveBeenLastCalledWith(1, reason)
      // + は Shift で打つ配列が多い。ボタン（1 段）と同じ量にする
      fireEvent.keyDown(region, { key: '+', shiftKey: true })
      expect(api.zoomBy).toHaveBeenLastCalledWith(1, reason)
      fireEvent.keyDown(region, { key: '-' })
      expect(api.zoomBy).toHaveBeenLastCalledWith(-1, reason)
      fireEvent.keyDown(region, { key: 'Home' })
      expect(api.resetView).toHaveBeenCalledWith(reason)
      fireEvent.keyDown(region, { key: 'f' })
      expect(api.frame).toHaveBeenCalledWith(undefined, reason)
    })

    it('orbit: 矢印で回転と傾き、Shift + 矢印で移動', () => {
      const { api, region } = setup('orbit')
      fireEvent.keyDown(region, { key: 'ArrowRight' })
      expect(api.rotateBy).toHaveBeenLastCalledWith(15, { reason: 'keyboard' })
      fireEvent.keyDown(region, { key: 'ArrowRight', shiftKey: true })
      expect(api.panBy).toHaveBeenLastCalledWith(100, 0, { reason: 'keyboard' })
    })

    it('扱ったキーはページのスクロールに渡さない', () => {
      const { region } = setup('map')
      const event = new KeyboardEvent('keydown', {
        key: 'ArrowDown',
        bubbles: true,
        cancelable: true,
      })
      region.dispatchEvent(event)
      expect(event.defaultPrevented).toBe(true)
    })

    it('IME の変換中のキーは扱わない', () => {
      const onSelect = vi.fn()
      const { api, region } = setup('map', { onSelect })
      fireEvent.keyDown(region, { key: 'Enter', isComposing: true })
      fireEvent.keyDown(region, { key: 'ArrowLeft', keyCode: 229 })
      expect(onSelect).not.toHaveBeenCalled()
      expect(api.panBy).not.toHaveBeenCalled()
    })

    it('中のボタンにフォーカスがあるときは、そのキー操作を奪わない', () => {
      const onSelect = vi.fn()
      const { api } = setup('map', { onSelect })
      const inner = screen.getByRole('button', { name: '中のボタン' })
      fireEvent.keyDown(inner, { key: 'Enter' })
      fireEvent.keyDown(inner, { key: 'ArrowLeft' })
      expect(onSelect).not.toHaveBeenCalled()
      expect(api.panBy).not.toHaveBeenCalled()
    })

    it('] / [ / Enter で対象を巡回して選ぶ', () => {
      const onNext = vi.fn()
      const onPrev = vi.fn()
      const onSelect = vi.fn()
      const { region } = setup('orbit', { onNext, onPrev, onSelect })
      fireEvent.keyDown(region, { key: ']' })
      fireEvent.keyDown(region, { key: '[' })
      fireEvent.keyDown(region, { key: 'Enter' })
      expect(onNext).toHaveBeenCalledTimes(1)
      expect(onPrev).toHaveBeenCalledTimes(1)
      expect(onSelect).toHaveBeenCalledTimes(1)
    })

    it('Esc はドラッグの取り消し → 選択の解除 → 全画面を閉じる の順に 1 段ずつ', () => {
      const calls: string[] = []
      let dragging = true
      let selected = true
      const escape = {
        cancelDrag: () => {
          calls.push('cancelDrag')
          if (!dragging) return false
          dragging = false
          return true
        },
        clearSelection: () => {
          calls.push('clearSelection')
          if (!selected) return false
          selected = false
          return true
        },
        exitFullscreen: () => {
          calls.push('exitFullscreen')
          return true
        },
      }
      const { region } = setup('orbit', { escape })
      fireEvent.keyDown(region, { key: 'Escape' })
      expect(calls).toEqual(['cancelDrag'])
      fireEvent.keyDown(region, { key: 'Escape' })
      expect(calls).toEqual(['cancelDrag', 'cancelDrag', 'clearSelection'])
      fireEvent.keyDown(region, { key: 'Escape' })
      expect(calls.slice(-1)).toEqual(['exitFullscreen'])
    })
  })

  describe('協調ジェスチャー', () => {
    beforeEach(() => vi.useFakeTimers())
    afterEach(() => vi.useRealTimers())

    it('埋め込みでは修飾キーの無いホイールを preventDefault せず、案内を出す', () => {
      const onZoom = vi.fn()
      const { region } = setup('map', { onZoom })
      const wheel = new WheelEvent('wheel', {
        deltaY: 100,
        bubbles: true,
        cancelable: true,
      })
      act(() => {
        region.dispatchEvent(wheel)
      })
      expect(wheel.defaultPrevented).toBe(false)
      expect(onZoom).not.toHaveBeenCalled()
      expect(document.querySelector('[data-gesture-hint]')).not.toBeNull()
      act(() => {
        vi.advanceTimersByTime(1500)
      })
      expect(document.querySelector('[data-gesture-hint]')).toBeNull()
    })

    it('Ctrl + ホイール（ピンチ）は図の拡大として扱う', () => {
      const onZoom = vi.fn()
      const { region } = setup('map', { onZoom })
      const wheel = new WheelEvent('wheel', {
        deltaY: 3,
        deltaMode: 1,
        ctrlKey: true,
        bubbles: true,
        cancelable: true,
      })
      region.dispatchEvent(wheel)
      expect(wheel.defaultPrevented).toBe(true)
      // 3 行 = 120px、1px あたり 1/450 段。下へ回すと引く
      expect(onZoom.mock.calls[0][0]).toBeCloseTo(-120 / 450)
    })

    it('onZoom が無ければ Ctrl + ホイールも preventDefault しない（runtime に任せる）', () => {
      const { region } = setup('map')
      const wheel = new WheelEvent('wheel', {
        deltaY: 10,
        ctrlKey: true,
        bubbles: true,
        cancelable: true,
      })
      region.dispatchEvent(wheel)
      expect(wheel.defaultPrevented).toBe(false)
    })

    it('deltaMode を px にそろえる', () => {
      expect(normalizeWheelDelta({ deltaY: 2, deltaMode: 0 })).toBe(2)
      expect(normalizeWheelDelta({ deltaY: 2, deltaMode: 1 })).toBe(80)
      expect(normalizeWheelDelta({ deltaY: 1, deltaMode: 2 })).toBe(800)
    })
  })

  describe('読み上げ', () => {
    beforeEach(() => vi.useFakeTimers())
    afterEach(() => vi.useRealTimers())

    it('連続した動きは、動き終わりから 500ms 後に 1 回だけ読む', () => {
      const { emitMoveEnd } = setup('orbit')
      const status = screen.getByRole('status')
      act(() => {
        emitMoveEnd({ pitch: 10, bearing: 0 }, 'keyboard')
        vi.advanceTimersByTime(200)
        emitMoveEnd({ pitch: 20, bearing: 45 }, 'keyboard')
        vi.advanceTimersByTime(200)
        emitMoveEnd({ pitch: 30, bearing: 90 }, 'user')
        vi.advanceTimersByTime(ANNOUNCE_DELAY_MS - 1)
      })
      expect(status.textContent).toBe('')
      act(() => {
        vi.advanceTimersByTime(1)
      })
      expect(status.textContent).toBe(
        ja.announce.viewSummary({
          pitch: 30,
          direction: ja.compass[compassPoint(90)],
          count: 3,
        })
      )
    })

    it('追従の移動は読まない', () => {
      const { emitMoveEnd } = setup('map')
      act(() => {
        emitMoveEnd({ center: [1, 1] }, 'follow')
        vi.advanceTimersByTime(ANNOUNCE_DELAY_MS * 2)
      })
      expect(screen.getByRole('status').textContent).toBe('')
    })
  })
})
