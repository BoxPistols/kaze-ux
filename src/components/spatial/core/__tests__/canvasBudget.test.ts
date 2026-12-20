import { describe, expect, it, vi } from 'vitest'

import { createCanvasBudget } from '../canvasBudget'

describe('createCanvasBudget', () => {
  it('同時に生かすのは 2 つまで。同じ id は 1 枠', () => {
    const budget = createCanvasBudget()
    expect(budget.max).toBe(2)
    expect(budget.acquire('a', 'data')).toBe(true)
    expect(budget.acquire('a', 'data')).toBe(true)
    expect(budget.acquire('b', 'data')).toBe(true)
    expect(budget.acquire('c', 'data')).toBe(false)
    // 'a' は 2 回取ったので、1 回返しただけでは空かない
    budget.release('a')
    expect(budget.has('a')).toBe(true)
    expect(budget.acquire('c', 'data')).toBe(false)
    budget.release('a')
    expect(budget.acquire('c', 'data')).toBe(true)
    expect(budget.holders()).toEqual(['b', 'c'])
  })

  it('decor は 1 つまで', () => {
    const budget = createCanvasBudget()
    expect(budget.acquire('d1', 'decor')).toBe(true)
    expect(budget.acquire('d2', 'decor')).toBe(false)
  })

  it('枠が埋まっていたら、情報の立体のために decor に返させる', () => {
    const budget = createCanvasBudget()
    const listener = vi.fn()
    budget.acquire('decor', 'decor')
    budget.acquire('a', 'data')
    budget.subscribe(listener)
    expect(budget.acquire('b', 'data')).toBe(true)
    expect(budget.has('decor')).toBe(false)
    expect(listener).toHaveBeenCalled()
    // decor は data の枠を奪えない
    expect(budget.acquire('decor', 'decor')).toBe(false)
  })
})
