import { act, render, screen } from '@testing-library/react'
import { useEffect } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { SpatialSettingsProvider } from '../../core/SpatialSettingsProvider'
import { resetDefaultSpatialSettingsStore } from '../../core/spatialSettings'
import { stubWebGL, unstubWebGL } from '../../core/__tests__/webgl'
import { DecorStage } from '../DecorStage'

import type { WindSceneProps } from '../../three/scenes/WindScene'

// runtime（three）を読んだ回数と描いた回数を数える。jsdom では描けないので見せかけに替える
const spy = vi.hoisted(() => ({ loaded: vi.fn(), rendered: vi.fn() }))

vi.mock('../../three/scenes/WindScene', () => {
  spy.loaded()
  return {
    WindScene: (props: WindSceneProps) => {
      spy.rendered(props)
      useEffect(() => {
        props.onReady?.()
      }, [props])
      return <div data-testid='wind-scene' />
    },
  }
})

const FOCUSABLE =
  'a[href], button, input, select, textarea, [tabindex], [contenteditable]'

const useFakeClock = () =>
  vi.useFakeTimers({
    toFake: [
      'setTimeout',
      'clearTimeout',
      'setInterval',
      'clearInterval',
      'requestAnimationFrame',
      'cancelAnimationFrame',
      'requestIdleCallback',
      'cancelIdleCallback',
      'Date',
    ],
  })

const advance = async (ms: number) => {
  await act(async () => {
    vi.advanceTimersByTime(ms)
  })
}

const decorRoot = (container: HTMLElement) =>
  container.querySelector('[data-scene-intent="decor"]') as HTMLElement

afterEach(() => {
  vi.useRealTimers()
  unstubWebGL()
  resetDefaultSpatialSettingsStore()
  spy.loaded.mockClear()
  spy.rendered.mockClear()
})

describe('DecorStage', () => {
  it('reduced のときは three を読まず、静止画（DepthStack）だけを出す', async () => {
    useFakeClock()
    stubWebGL()
    const { container } = render(
      <SpatialSettingsProvider
        tierOverride='high'
        motionOverride='reduce'
        persist={false}>
        <DecorStage scene='kaze' />
      </SpatialSettingsProvider>
    )
    await advance(5000)
    expect(spy.loaded).toHaveBeenCalledTimes(0)
    expect(spy.rendered).toHaveBeenCalledTimes(0)
    expect(decorRoot(container).getAttribute('data-scene-state')).toBe(
      'fallback'
    )
    expect(container.querySelector('[data-decor-scene="kaze"]')).not.toBeNull()
  })

  it('tier が low なら読まない', async () => {
    useFakeClock()
    stubWebGL()
    render(
      <SpatialSettingsProvider tierOverride='low' persist={false}>
        <DecorStage scene='kaze' />
      </SpatialSettingsProvider>
    )
    await advance(5000)
    expect(spy.loaded).toHaveBeenCalledTimes(0)
  })

  it('tier が medium 以上なら idle の後に WindScene を読み、ctx の値を渡す', async () => {
    useFakeClock()
    stubWebGL()
    const { container } = render(
      <SpatialSettingsProvider tierOverride='high' persist={false}>
        <DecorStage scene='eats' size='hero' />
      </SpatialSettingsProvider>
    )
    expect(decorRoot(container).getAttribute('data-scene-state')).toBe('flat')
    await advance(1500)
    vi.useRealTimers()
    expect(await screen.findByTestId('wind-scene')).toBeInTheDocument()
    expect(spy.loaded).toHaveBeenCalledTimes(1)
    expect(decorRoot(container).getAttribute('data-scene-state')).toBe('ready')
    const props = spy.rendered.mock.calls.at(-1)?.[0] as WindSceneProps
    expect(props.scene.id).toBe('eats')
    expect(props.tier).toBe('high')
    expect(props.reducedMotion).toBe(false)
  })

  it('aria-hidden・presentation で、タブで止まらない', async () => {
    useFakeClock()
    stubWebGL()
    const { container } = render(
      <SpatialSettingsProvider tierOverride='high' persist={false}>
        <DecorStage scene='kaze' />
      </SpatialSettingsProvider>
    )
    await advance(1500)
    const root = decorRoot(container)
    expect(root.getAttribute('aria-hidden')).toBe('true')
    expect(root.getAttribute('role')).toBe('presentation')
    expect(container.querySelectorAll(FOCUSABLE)).toHaveLength(0)
  })

  it('同時に置いても WebGL の意匠は 1 つだけ（canvasBudget の decor 枠）', async () => {
    useFakeClock()
    stubWebGL()
    const { container } = render(
      <SpatialSettingsProvider tierOverride='high' persist={false}>
        <DecorStage scene='kaze' />
        <DecorStage scene='eats' />
      </SpatialSettingsProvider>
    )
    await advance(1500)
    vi.useRealTimers()
    await screen.findByTestId('wind-scene')
    expect(screen.getAllByTestId('wind-scene')).toHaveLength(1)
    const states = [
      ...container.querySelectorAll('[data-scene-intent="decor"]'),
    ].map((el) => el.getAttribute('data-scene-state'))
    expect(states).toContain('fallback')
  })
})
