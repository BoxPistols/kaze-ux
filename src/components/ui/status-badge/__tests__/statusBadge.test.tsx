import CheckCircleIcon from '@mui/icons-material/CheckCircle'
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { StatusBadge } from '../statusBadge'

describe('StatusBadge', () => {
  it('表示名を必ず出す', () => {
    render(<StatusBadge label='配達完了' tone='success' />)
    expect(screen.getByText('配達完了')).toBeInTheDocument()
  })

  it('アイコンを渡すと点の代わりに出し、読み上げからは隠す', () => {
    const { container } = render(
      <StatusBadge
        label='配達完了'
        tone='success'
        icon={<CheckCircleIcon data-testid='icon' />}
      />
    )
    const icon = screen.getByTestId('icon')
    expect(icon.closest('[aria-hidden="true"]')).not.toBeNull()
    // 点は出さない（装飾は 1 つだけ）
    expect(container.querySelectorAll('[aria-hidden="true"]')).toHaveLength(2)
  })

  it('plain では点もアイコンも出さない', () => {
    const { container } = render(
      <StatusBadge
        label='標準'
        tone='neutral'
        plain
        icon={<CheckCircleIcon />}
      />
    )
    expect(container.querySelector('[aria-hidden="true"]')).toBeNull()
  })
})
