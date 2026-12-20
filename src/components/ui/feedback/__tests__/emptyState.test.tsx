import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { DepthStack } from '@/components/spatial/decor/DepthStack'

import { EmptyState } from '../emptyState'

describe('EmptyState', () => {
  it('既定では題名を見出しにしない（一覧の中で見出しの階層を乱さない）', () => {
    render(<EmptyState title='まだ出品がありません' />)

    expect(screen.getByText('まだ出品がありません').tagName).toBe('P')
    expect(screen.queryByRole('heading')).toBeNull()
  })

  it('titleComponent を渡すと、その階層の見出しになる', () => {
    render(<EmptyState title='カートは空です' titleComponent='h1' />)

    expect(
      screen.getByRole('heading', { level: 1, name: 'カートは空です' })
    ).toBeTruthy()
  })

  it('art は page のときだけ出し、aria-hidden で隠す（icon とは排他）', () => {
    const { container, rerender } = render(
      <EmptyState title='カートは空です' art={<DepthStack scene='empty' />} />
    )
    const art = container.querySelector('[data-empty-state-art]')
    expect(art).not.toBeNull()
    expect(art?.getAttribute('aria-hidden')).toBe('true')
    expect(container.querySelector('[data-decor-scene="empty"]')).not.toBeNull()

    rerender(
      <EmptyState
        title='カートは空です'
        size='compact'
        art={<DepthStack scene='empty' />}
      />
    )
    expect(container.querySelector('[data-empty-state-art]')).toBeNull()
    expect(container.querySelector('[data-decor-scene]')).toBeNull()
    // 題名は変わらず読める
    expect(screen.getByText('カートは空です')).toBeTruthy()
  })
})
