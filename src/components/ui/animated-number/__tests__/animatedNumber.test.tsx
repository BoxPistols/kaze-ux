import { act, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { AnimatedNumber } from '../animatedNumber'

const mockReducedMotion = (matches: boolean) => {
  vi.stubGlobal(
    'matchMedia',
    vi.fn().mockReturnValue({
      matches,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })
  )
}

describe('AnimatedNumber', () => {
  beforeEach(() => {
    vi.useFakeTimers({
      toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance'],
    })
    mockReducedMotion(false)
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('初回は数え上げず、そのままの値を出す', () => {
    render(<AnimatedNumber value={42} />)
    expect(screen.getByText('42')).toBeInTheDocument()
  })

  it('値が変わると途中の数字を経て、新しい値で止まる', () => {
    const { rerender, container } = render(<AnimatedNumber value={10} />)
    rerender(<AnimatedNumber value={20} />)

    act(() => {
      vi.advanceTimersByTime(60)
    })
    const midway = Number(container.textContent)
    expect(midway).toBeGreaterThan(10)
    expect(midway).toBeLessThan(20)

    act(() => {
      vi.advanceTimersByTime(400)
    })
    expect(container.textContent).toBe('20')
  })

  it('動きを減らす設定では即時に替える', () => {
    mockReducedMotion(true)
    const { rerender, container } = render(<AnimatedNumber value={10} />)
    rerender(<AnimatedNumber value={20} />)
    expect(container.textContent).toBe('20')
  })

  it('整形を渡せる', () => {
    render(
      <AnimatedNumber value={1200} format={(n) => `${n.toLocaleString()}kg`} />
    )
    expect(screen.getByText('1,200kg')).toBeInTheDocument()
  })
})
