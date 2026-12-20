import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { stubMatchMedia } from '../../core/__tests__/fakeApi'
import { SpatialSettingsProvider } from '../../core/SpatialSettingsProvider'
import { resetDefaultSpatialSettingsStore } from '../../core/spatialSettings'
import { DepthCard } from '../DepthCard'

afterEach(() => {
  vi.unstubAllGlobals()
  resetDefaultSpatialSettingsStore()
})

const cardOf = () =>
  screen.getByText('本文').closest('[data-depth-variant]') as HTMLElement

describe('DepthCard', () => {
  it('マウスで指したときだけ浮く（lift 8px・影は floating）', () => {
    stubMatchMedia(['(pointer: fine)'])
    render(
      <DepthCard>
        <p>本文</p>
      </DepthCard>
    )
    const card = cardOf()
    expect(card.dataset.depthState).toBe('rest')
    expect(card.style.transform).toBe('none')
    fireEvent.pointerEnter(card, { pointerType: 'mouse' })
    expect(card.dataset.depthState).toBe('raised')
    expect(card.style.transform).toContain('var(--kaze-3d-lift)')
    expect(card.style.getPropertyValue('--kaze-3d-lift')).toBe('8px')
    fireEvent.pointerLeave(card)
    expect(card.dataset.depthState).toBe('rest')
  })

  it('指の端末では動かない', () => {
    stubMatchMedia(['(pointer: coarse)'])
    render(
      <DepthCard variant='tilt'>
        <p>本文</p>
      </DepthCard>
    )
    const card = cardOf()
    fireEvent.pointerEnter(card, { pointerType: 'touch' })
    expect(card.dataset.depthState).toBe('rest')
    expect(card.style.transform).toBe('none')
  })

  it('tilt は文字の上限 4°（--kaze-3d-tilt-text）で、フォーカス中は傾けない', () => {
    stubMatchMedia(['(pointer: fine)'])
    render(
      <DepthCard variant='tilt'>
        <button type='button'>本文</button>
      </DepthCard>
    )
    const card = cardOf()
    expect(card.style.getPropertyValue('--kaze-3d-tilt-text')).toBe('4deg')
    fireEvent.pointerEnter(card, { pointerType: 'mouse' })
    expect(card.style.transform).toContain('var(--kaze-3d-tilt-text)')
    fireEvent.focus(screen.getByRole('button', { name: '本文' }))
    expect(card.style.transform).toMatch(
      /tilt-text\) \* 0\.000\)\) rotateY\(calc\(var\(--kaze-3d-tilt-text\) \* 0\.000\)\)/
    )
  })

  it('reduced では flat に落ちる', () => {
    stubMatchMedia(['(pointer: fine)'])
    render(
      <SpatialSettingsProvider motionOverride='reduce' persist={false}>
        <DepthCard variant='tilt'>
          <p>本文</p>
        </DepthCard>
      </SpatialSettingsProvider>
    )
    const card = cardOf()
    expect(card.dataset.depthVariant).toBe('flat')
    fireEvent.pointerEnter(card, { pointerType: 'mouse' })
    expect(card.style.transform).toBe('none')
  })
})
