import { act, fireEvent, render } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { spatialDecor } from '@/themes/spatialTokens'

import { stubMatchMedia } from '../../core/__tests__/fakeApi'
import { SpatialSettingsProvider } from '../../core/SpatialSettingsProvider'
import { resetDefaultSpatialSettingsStore } from '../../core/spatialSettings'
import { DECOR_SCENE_IDS, DECOR_SCENES, maxDepthOf } from '../decorScenes'
import { DepthStack, depthStackIntroMs } from '../DepthStack'

const FOCUSABLE =
  'a[href], button, input, select, textarea, [tabindex], [contenteditable]'

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  resetDefaultSpatialSettingsStore()
})

const rootOf = (container: HTMLElement) =>
  container.querySelector('[data-decor-scene]') as HTMLElement

describe('DepthStack', () => {
  it.each(DECOR_SCENE_IDS)(
    '%s: aria-hidden・presentation で、タブで止まるものを持たない',
    (scene) => {
      const { container } = render(<DepthStack scene={scene} />)
      const root = rootOf(container)
      expect(root.getAttribute('aria-hidden')).toBe('true')
      expect(root.getAttribute('role')).toBe('presentation')
      expect(root.querySelectorAll(FOCUSABLE)).toHaveLength(0)
      // svg も focusable にしない（古い Edge / IE の既定）
      root
        .querySelectorAll('svg')
        .forEach((svg) => expect(svg.getAttribute('focusable')).toBe('false'))
    }
  )

  it('層は奥へ退くだけ（手前の層は Z=0、translateZ は 0 以下）', async () => {
    const { container } = render(<DepthStack scene='kaze' size='hero' />)
    await act(async () => {
      await new Promise((r) => requestAnimationFrame(() => r(null)))
    })
    const layers = [...container.querySelectorAll('svg[data-decor-depth]')]
    const depths = layers.map((l) => Number(l.getAttribute('data-decor-depth')))
    expect(Math.min(...depths)).toBe(0)
    for (const layer of layers as SVGElement[]) {
      const m = /\* (-?[\d.]+)\)\)$/.exec(layer.style.transform)
      expect(m).not.toBeNull()
      expect(Number(m?.[1])).toBeLessThanOrEqual(0)
    }
    // 手前の層（depth 0）は動かない
    const front = container.querySelector(
      'svg[data-decor-depth="0"]'
    ) as SVGElement
    expect(front.style.transform).toMatch(/\* 0\)\)$/)
  })

  it('入りは 1 回だけで、5 秒以内に止まる', async () => {
    vi.useFakeTimers()
    const { container } = render(<DepthStack scene='kaze' />)
    expect(rootOf(container).getAttribute('data-decor-motion')).toBe('intro')
    const intro = depthStackIntroMs(maxDepthOf(DECOR_SCENES.kaze), false)
    expect(intro).toBeLessThanOrEqual(spatialDecor.autoStopMs)
    await act(async () => {
      vi.advanceTimersByTime(spatialDecor.autoStopMs)
    })
    expect(rootOf(container).getAttribute('data-decor-motion')).toBe('still')
    // 止まった後は層に transition を残さない
    container
      .querySelectorAll<SVGElement>('svg[data-decor-depth]')
      .forEach((svg) => expect(svg.style.transition).toBe('none'))
  })

  it('reduced では最初から静止し、傾きの変数は 0', () => {
    const { container } = render(
      <SpatialSettingsProvider motionOverride='reduce' persist={false}>
        <DepthStack scene='eats' />
      </SpatialSettingsProvider>
    )
    const root = rootOf(container)
    expect(root.getAttribute('data-decor-motion')).toBe('still')
    expect(root.style.getPropertyValue('--kaze-3d-tilt-art')).toBe('0deg')
    expect(root.style.getPropertyValue('--kaze-3d-layer-gap')).not.toBe('')
  })

  it('指の端末ではポインタで傾かない', () => {
    stubMatchMedia(['(pointer: coarse)'])
    const { container } = render(<DepthStack scene='kaze' />)
    const root = rootOf(container)
    fireEvent.pointerMove(root, { clientX: 10, clientY: 10 })
    const group = root.firstElementChild as HTMLElement
    expect(getComputedStyle(group).transform).toMatch(/\* 0\.000\)\) rotateY/)
  })

  it('色は状態色・紅を使わない（基本立体はブランド色の面係数）', () => {
    const { container } = render(<DepthStack scene='lost' />)
    const html = container.innerHTML.toLowerCase()
    expect(html).not.toContain('#e34e3a')
    expect(
      container.querySelector('[data-decor-solid="sphere"]')
    ).not.toBeNull()
  })
})
