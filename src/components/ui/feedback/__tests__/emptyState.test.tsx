import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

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
})
