import { describe, expect, it } from 'vitest'

import { clampPage, getPageRange } from '../pageRange'

const B = 'gap-before'
const A = 'gap-after'

describe('getPageRange', () => {
  it.each([
    [0, [1]],
    [1, [1]],
    [2, [1, 2]],
    [4, [1, 2, 3, 4]],
    [5, [1, 2, 3, 4, 5]],
  ])('全 %i ページなら省略せずに並べる', (total, expected) => {
    for (let page = 1; page <= Math.max(1, total); page++) {
      expect(getPageRange(page, total)).toEqual(expected)
    }
  })

  it.each([
    [1, [1, 2, 3, 4, A, 10]],
    [3, [1, 2, 3, 4, A, 10]],
    [4, [1, B, 3, 4, 5, A, 10]],
    [7, [1, B, 6, 7, 8, A, 10]],
    [8, [1, B, 7, 8, 9, 10]],
    [10, [1, B, 7, 8, 9, 10]],
  ])('全 10 ページの %i ページ目', (page, expected) => {
    expect(getPageRange(page, 10)).toEqual(expected)
  })

  it('6 ページでは片側だけ省略する', () => {
    expect(getPageRange(3, 6)).toEqual([1, 2, 3, 4, A, 6])
    expect(getPageRange(4, 6)).toEqual([1, B, 3, 4, 5, 6])
  })

  it('どのページでも、現在のページを含み、番号は重ならず昇順になる', () => {
    for (let total = 1; total <= 20; total++) {
      for (let page = 1; page <= total; page++) {
        const numbers = getPageRange(page, total).filter(
          (item): item is number => typeof item === 'number'
        )
        expect(numbers).toContain(page)
        expect(numbers).toEqual([...new Set(numbers)].sort((a, b) => a - b))
      }
    }
  })

  it('範囲の外のページは端のページとして扱う', () => {
    expect(getPageRange(99, 10)).toEqual(getPageRange(10, 10))
    expect(getPageRange(0, 10)).toEqual(getPageRange(1, 10))
    expect(clampPage(5, 0)).toBe(1)
  })
})
