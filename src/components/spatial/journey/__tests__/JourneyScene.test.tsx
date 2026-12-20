import { act, render, screen } from '@testing-library/react'
import { useEffect } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { DsLocaleProvider } from '@/locale/DsLocaleProvider'
import { JA_MESSAGES } from '@/locale/messages'

import { SpatialSettingsProvider } from '../../core/SpatialSettingsProvider'
import { resetDefaultSpatialSettingsStore } from '../../core/spatialSettings'
import { stubWebGL, unstubWebGL } from '../../core/__tests__/webgl'
import { JourneyFigure } from '../JourneyFigure'
import { JOURNEY_MESSAGES } from '../journeyMessages'
import { JourneyScene, type JourneySceneProps } from '../JourneyScene'
import {
  JOURNEY_INTRO_MAX_MS,
  JOURNEY_STEP_MAX_MS,
  journeyIntroMs,
  journeyStepMs,
} from '../useJourneyTravel'

import type { JourneyScene3DProps } from '../../three/scenes/JourneyScene3D'

// runtime（three）を読んだ回数と描いた回数を数える。jsdom では描けないので見せかけに替える
const spy = vi.hoisted(() => ({ loaded: vi.fn(), rendered: vi.fn() }))

vi.mock('../../three/scenes/JourneyScene3D', () => {
  spy.loaded()
  return {
    JourneyScene3D: (props: JourneyScene3DProps) => {
      spy.rendered(props)
      useEffect(() => {
        props.onReady?.()
      }, [props])
      return <div data-testid='journey-3d' data-progress={props.progress} />
    },
  }
})

const ja = JOURNEY_MESSAGES.ja
const en = JOURNEY_MESSAGES.en

const PROPS: JourneySceneProps = {
  progress: 0.5,
  stage: 'moving',
  originLabel: '品川センター',
  destinationLabel: '目黒区のお客様',
  carrier: 'truck',
  ariaLabel: '品川センターから目黒区のお客様までの道のり。配達中',
}

/** いまの位置の印が描かれている位置（道のりの割合） */
const markerAt = (container: HTMLElement) =>
  Number(
    container
      .querySelector('[data-journey-marker]')
      ?.getAttribute('data-journey-progress')
  )

/** requestAnimationFrame と performance.now も偽の時計で回す */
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
      'performance',
      'Date',
    ],
  })

/** 1 コマずつ時間を進める（requestAnimationFrame を偽の時計で回す） */
const advance = async (ms: number) => {
  await act(async () => {
    vi.advanceTimersByTime(ms)
  })
}

afterEach(() => {
  vi.useRealTimers()
  unstubWebGL()
  resetDefaultSpatialSettingsStore()
  window.localStorage.clear()
})

describe('JourneyFigure', () => {
  it('role=img と読み上げの 1 文を持つ', () => {
    render(<JourneyFigure {...PROPS} />)
    expect(
      screen.getByRole('img', { name: PROPS.ariaLabel })
    ).toBeInTheDocument()
  })

  it('発地と届け先の名前、見出しを出す（compact は見出しを省く）', () => {
    const { rerender } = render(<JourneyFigure {...PROPS} />)
    expect(screen.getByText(ja.originCaption.truck)).toBeInTheDocument()
    expect(screen.getByText(PROPS.destinationLabel)).toBeInTheDocument()
    rerender(<JourneyFigure {...PROPS} size='compact' />)
    expect(screen.queryByText(ja.originCaption.truck)).toBeNull()
    expect(screen.getByText(PROPS.originLabel)).toBeInTheDocument()
  })

  it('進んだ区間は実線、残りは破線で描く', () => {
    const { container } = render(<JourneyFigure {...PROPS} intro={false} />)
    const traveled = container.querySelector('[data-journey-route="traveled"]')
    const remaining = container.querySelector(
      '[data-journey-route="remaining"]'
    )
    expect(traveled).not.toBeNull()
    expect(remaining).not.toBeNull()
    expect(getComputedStyle(remaining as Element).strokeDasharray).not.toBe('')
    expect(getComputedStyle(traveled as Element).strokeDasharray).toBe('')
  })

  it('入り: 発地から走り出し、1200ms 以内に今の位置へ着く', async () => {
    useFakeClock()
    const { container } = render(<JourneyFigure {...PROPS} />)
    expect(markerAt(container)).toBeCloseTo(0, 4)
    await advance(JOURNEY_INTRO_MAX_MS + 50)
    expect(markerAt(container)).toBeCloseTo(PROPS.progress, 4)
  })

  it('動きを減らす設定では入りを出さず、最初から今の位置に置く', () => {
    useFakeClock()
    const raf = vi.spyOn(window, 'requestAnimationFrame')
    const { container } = render(
      <SpatialSettingsProvider motionOverride='reduce' persist={false}>
        <JourneyFigure {...PROPS} />
      </SpatialSettingsProvider>
    )
    expect(markerAt(container)).toBeCloseTo(PROPS.progress, 4)
    expect(raf).not.toHaveBeenCalled()
  })

  it('更新は stepMs（上限 400ms）の間に補間する', async () => {
    useFakeClock()
    const { container, rerender } = render(
      <JourneyFigure {...PROPS} intro={false} stepMs={3000} />
    )
    expect(markerAt(container)).toBeCloseTo(0.5, 4)
    rerender(
      <JourneyFigure {...PROPS} intro={false} stepMs={3000} progress={0.6} />
    )
    await advance(JOURNEY_STEP_MAX_MS / 2)
    expect(markerAt(container)).not.toBeCloseTo(0.6, 4)
    await advance(JOURNEY_STEP_MAX_MS)
    expect(markerAt(container)).toBeCloseTo(0.6, 4)
  })

  it('時間の決まり: 入りは 1200ms 以内、更新は 400ms 以内', () => {
    expect(journeyIntroMs(1)).toBe(JOURNEY_INTRO_MAX_MS)
    expect(journeyIntroMs(0.01)).toBeGreaterThan(0)
    expect(JOURNEY_INTRO_MAX_MS).toBeLessThanOrEqual(1200)
    expect(journeyStepMs(3000)).toBe(JOURNEY_STEP_MAX_MS)
    expect(journeyStepMs(200)).toBe(200)
    expect(JOURNEY_STEP_MAX_MS).toBeLessThanOrEqual(400)
  })

  it('走っている合図（輪の広がり）は繰り返し続けず、更新のたびに 2 回だけ', () => {
    const styles = () =>
      [...document.querySelectorAll('style')]
        .map((el) => el.textContent ?? '')
        .join('\n')
    const { rerender } = render(<JourneyFigure {...PROPS} intro={false} />)
    expect(styles()).toMatch(/journey-pulse-0 2s ease-out 2 both/)
    expect(styles()).not.toMatch(/journey-pulse[^;]*infinite/)
    // 位置が更新されたら、名前を替えて最初から再生し直す
    rerender(<JourneyFigure {...PROPS} intro={false} progress={0.6} />)
    expect(styles()).toMatch(/journey-pulse-1 2s ease-out 2 both/)
  })

  it('英語では文言が切り替わる', () => {
    render(
      <DsLocaleProvider locale='en'>
        <JourneyFigure {...PROPS} carrier='scooter' />
      </DsLocaleProvider>
    )
    expect(screen.getByText(en.originCaption.scooter)).toBeInTheDocument()
    expect(screen.getByText(en.destinationCaption)).toBeInTheDocument()
  })
})

describe('JourneyScene', () => {
  it('allowWebGL が false なら runtime を読まない（lazy の spy が 0 回）', async () => {
    useFakeClock()
    stubWebGL()
    const { container } = render(
      <SpatialSettingsProvider tierOverride='high' persist={false}>
        <JourneyScene {...PROPS} />
      </SpatialSettingsProvider>
    )
    await advance(3000)
    expect(spy.loaded).toHaveBeenCalledTimes(0)
    expect(spy.rendered).toHaveBeenCalledTimes(0)
    expect(
      screen.getByRole('img', { name: PROPS.ariaLabel })
    ).toBeInTheDocument()
    // SceneFrame で包まない（平面の図だけ）
    expect(container.querySelector('[data-scene-intent]')).toBeNull()
  })

  it('allowWebGL でも tier が low なら平面のまま読まない', async () => {
    useFakeClock()
    stubWebGL()
    const { container } = render(
      <SpatialSettingsProvider tierOverride='low' persist={false}>
        <JourneyScene {...PROPS} allowWebGL />
      </SpatialSettingsProvider>
    )
    await advance(3000)
    expect(spy.loaded).toHaveBeenCalledTimes(0)
    const root = container.querySelector('[data-scene-intent="data"]')
    expect(root?.getAttribute('data-scene-encoding')).toBe('progress')
    expect(root?.getAttribute('data-scene-state')).not.toBe('ready')
    // 要約と DOM の一覧は必ず出す。切り替えは出さない
    expect(
      screen.getByText(
        ja.summary({
          origin: PROPS.originLabel,
          destination: PROPS.destinationLabel,
          percent: 50,
          stage: 'moving',
        })
      )
    ).toBeInTheDocument()
    expect(
      screen.getByRole('table', {
        name: JA_MESSAGES.spatial.table.caption(ja.title),
      })
    ).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /立体|平面/ })).toBeNull()
  })

  it('allowWebGL で tier が medium 以上なら、idle の後に runtime を読んで描く', async () => {
    useFakeClock()
    stubWebGL()
    const { container } = render(
      <SpatialSettingsProvider tierOverride='medium' persist={false}>
        <JourneyScene {...PROPS} allowWebGL intro={false} />
      </SpatialSettingsProvider>
    )
    const root = () => container.querySelector('[data-scene-intent="data"]')
    expect(root()?.getAttribute('data-scene-state')).toBe('flat')
    expect(spy.rendered).toHaveBeenCalledTimes(0)
    await advance(1500)
    vi.useRealTimers()
    expect(await screen.findByTestId('journey-3d')).toBeInTheDocument()
    expect(spy.loaded).toHaveBeenCalledTimes(1)
    expect(root()?.getAttribute('data-scene-state')).toBe('ready')
    // 立体の層も role=img で同じ 1 文を名乗る（平面の層は aria-hidden になる）
    expect(
      screen.getByRole('img', { name: PROPS.ariaLabel })
    ).toBeInTheDocument()
    const props = spy.rendered.mock.calls.at(-1)?.[0] as JourneyScene3DProps
    expect(props.progress).toBe(PROPS.progress)
    expect(props.carrier).toBe('truck')
  })

  it('動きを減らす設定では入りを出さない', () => {
    const { container } = render(
      <SpatialSettingsProvider motionOverride='reduce' persist={false}>
        <JourneyScene {...PROPS} />
      </SpatialSettingsProvider>
    )
    expect(markerAt(container)).toBeCloseTo(PROPS.progress, 4)
  })
})
