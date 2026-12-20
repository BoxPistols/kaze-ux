import {
  act,
  fireEvent,
  render,
  renderHook,
  screen,
} from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { useReducedMotion } from '@/hooks/useReducedMotion'
import { JA_MESSAGES } from '@/locale/messages'
import type { SpatialItem } from '@/types/spatial'

import { useFollowCamera } from '../hooks/useFollowCamera'
import { IDLE_FALLBACK_MS, useIdleReady } from '../hooks/useIdleReady'
import { tiltFromPointer, usePointerTilt } from '../hooks/usePointerTilt'
import { useRenderTier } from '../hooks/useRenderTier'
import { useSceneSelection } from '../hooks/useSceneSelection'
import {
  NARROW_VIEWPORT_QUERY,
  useViewModePreference,
  viewModeStorageKey,
} from '../hooks/useViewModePreference'
import { SpatialPreferences } from '../SpatialPreferences'
import { SpatialSettingsProvider } from '../SpatialSettingsProvider'
import {
  readSpatialSettings,
  resetDefaultSpatialSettingsStore,
  SPATIAL_SETTINGS_KEY,
  useSpatialSettings,
} from '../spatialSettings'

import { createFakeApi, stubMatchMedia } from './fakeApi'
import { stubWebGL, unstubWebGL } from './webgl'

afterEach(() => {
  vi.useRealTimers()
  unstubWebGL()
  resetDefaultSpatialSettingsStore()
})

describe('useViewModePreference', () => {
  it('既定は平面で、選んだ表示を画面ごとに保存する', () => {
    const { result } = renderHook(() => useViewModePreference('hub'))
    expect(result.current.mode).toBe('flat')
    act(() => result.current.setMode('table'))
    expect(result.current.mode).toBe('table')
    expect(window.localStorage.getItem('kaze:view-mode:hub')).toBe('table')
  })

  it('保存した値から始める', () => {
    window.localStorage.setItem(viewModeStorageKey('saved'), 'spatial')
    const { result } = renderHook(() => useViewModePreference('saved'))
    expect(result.current.mode).toBe('spatial')
  })

  it('幅 480 未満では立体を選んでいても平面で描く（選んだ値は残す）', () => {
    stubMatchMedia([NARROW_VIEWPORT_QUERY])
    window.localStorage.setItem(viewModeStorageKey('narrow'), 'spatial')
    const { result } = renderHook(() => useViewModePreference('narrow'))
    expect(result.current.mode).toBe('flat')
    expect(result.current.chosen).toBe('spatial')
    expect(result.current.narrow).toBe(true)
  })
})

describe('useReducedMotion', () => {
  it('OS の設定と Provider の設定の OR', () => {
    stubMatchMedia([])
    expect(renderHook(() => useReducedMotion()).result.current).toBe(false)

    const wrapper = ({ children }: { children: ReactNode }) => (
      <SpatialSettingsProvider
        defaultSettings={{ motion: 'reduce' }}
        persist={false}>
        {children}
      </SpatialSettingsProvider>
    )
    expect(
      renderHook(() => useReducedMotion(), { wrapper }).result.current
    ).toBe(true)

    stubMatchMedia(['(prefers-reduced-motion: reduce)'])
    expect(renderHook(() => useReducedMotion()).result.current).toBe(true)
  })
})

describe('空間表示の設定', () => {
  it('Provider が無くても読めて、変えると保存する', () => {
    const { result } = renderHook(() => useSpatialSettings())
    expect(result.current.motion).toBe('system')
    expect(result.current.quality).toBe('auto')
    act(() => result.current.setQuality('saver'))
    expect(result.current.quality).toBe('saver')
    expect(readSpatialSettings()).toEqual({
      motion: 'system',
      quality: 'saver',
    })
  })

  it('壊れた保存値は既定に戻す', () => {
    window.localStorage.setItem(SPATIAL_SETTINGS_KEY, '{"motion":"fast"}')
    expect(readSpatialSettings()).toEqual({ motion: 'system', quality: 'auto' })
    window.localStorage.setItem(SPATIAL_SETTINGS_KEY, 'not json')
    expect(readSpatialSettings().quality).toBe('auto')
  })

  it('SpatialPreferences で選ぶと設定が変わり、立体を切ると tier が off になる', () => {
    stubWebGL()
    const Tier = () => <span data-testid='tier'>{useRenderTier().tier}</span>
    render(
      <SpatialSettingsProvider>
        <SpatialPreferences />
        <Tier />
      </SpatialSettingsProvider>
    )
    const t = JA_MESSAGES.spatial.preferences
    expect(screen.getByRole('group', { name: t.title })).toBeInTheDocument()
    expect(screen.getByTestId('tier').textContent).not.toBe('off')
    fireEvent.click(screen.getByRole('button', { name: t.qualityOff }))
    expect(screen.getByTestId('tier').textContent).toBe('off')
    fireEvent.click(screen.getByRole('button', { name: t.motionReduce }))
    expect(
      JSON.parse(window.localStorage.getItem(SPATIAL_SETTINGS_KEY) ?? '{}')
    ).toEqual({ motion: 'reduce', quality: 'off' })
  })
})

describe('useFollowCamera', () => {
  const target = { id: 'v3', label: '3 号車', position: [10, 20] as const }

  it('付いていく移動は 400ms、reduced では即時', () => {
    const { api } = createFakeApi('map')
    renderHook(() => useFollowCamera({ api, target, initiallyFollowing: true }))
    expect(api.setCamera).toHaveBeenLastCalledWith(
      { center: [10, 20] },
      { durationMs: 400, reason: 'follow' }
    )
    const reduced = createFakeApi('map')
    renderHook(() =>
      useFollowCamera({
        api: reduced.api,
        target,
        initiallyFollowing: true,
        reducedMotion: true,
      })
    )
    expect(reduced.api.setCamera).toHaveBeenLastCalledWith(
      { center: [10, 20] },
      { durationMs: 0, reason: 'follow' }
    )
  })

  it('パンでやめ、拡大と回転では続ける', () => {
    const { api, emitMoveEnd } = createFakeApi('map')
    const { result } = renderHook(() =>
      useFollowCamera({ api, target, initiallyFollowing: true })
    )
    // 追従の移動が終わった（注視点 = 対象）
    act(() => emitMoveEnd({ center: [10, 20] }, 'follow'))
    // 回転
    act(() => emitMoveEnd({ bearing: 30 }, 'user'))
    expect(result.current.following).toBe(true)
    // カーソル位置への拡大（注視点も動く）
    act(() => emitMoveEnd({ zoom: 3, center: [11, 21] }, 'user'))
    expect(result.current.following).toBe(true)
    // パン
    act(() => emitMoveEnd({ center: [30, 40] }, 'user'))
    expect(result.current.following).toBe(false)
    act(() => result.current.start())
    expect(result.current.following).toBe(true)
  })
})

describe('useSceneSelection', () => {
  const items: SpatialItem[] = [
    { id: 'south', label: '南', position: [0, -1] },
    { id: 'north', label: '北', position: [0, 1] },
    { id: 'off', label: '押せない', position: [0, 2], disabled: true },
    { id: 'none', label: '位置なし' },
  ]

  it('] と [ で、画面の上から下へ巡回する（押せない対象は飛ばす）', () => {
    const { result } = renderHook(() => useSceneSelection({ items }))
    expect(result.current.order.map((i) => i.id)).toEqual([
      'north',
      'south',
      'none',
    ])
    act(() => result.current.next())
    expect(result.current.selectedId).toBe('north')
    act(() => result.current.next())
    act(() => result.current.next())
    act(() => result.current.next())
    expect(result.current.selectedId).toBe('north')
    act(() => result.current.prev())
    expect(result.current.selectedId).toBe('none')
    let cleared = false
    act(() => {
      cleared = result.current.clear()
    })
    expect(cleared).toBe(true)
    expect(result.current.clear()).toBe(false)
  })
})

describe('usePointerTilt', () => {
  it('ポインタの位置から上限までの傾き', () => {
    expect(tiltFromPointer(1, 0, 6)).toEqual({ rotateX: 0, rotateY: 6 })
    expect(tiltFromPointer(0, -2, 4)).toEqual({ rotateX: 4, rotateY: 0 })
  })

  it('指の端末と reduced では 0', () => {
    stubMatchMedia(['(pointer: fine)'])
    const el = document.createElement('div')
    const ref = { current: el }
    expect(
      renderHook(() => usePointerTilt(ref, { reducedMotion: true })).result
        .current
    ).toEqual({ rotateX: 0, rotateY: 0 })
    stubMatchMedia(['(pointer: coarse)'])
    expect(renderHook(() => usePointerTilt(ref)).result.current).toEqual({
      rotateX: 0,
      rotateY: 0,
    })
  })
})

describe('useIdleReady', () => {
  it('requestIdleCallback が無ければ 1500ms 後に true', () => {
    vi.useFakeTimers()
    const { result } = renderHook(() => useIdleReady())
    expect(result.current).toBe(false)
    act(() => {
      vi.advanceTimersByTime(IDLE_FALLBACK_MS)
    })
    expect(result.current).toBe(true)
  })
})
