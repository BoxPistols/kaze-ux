import { describe, expect, it } from 'vitest'

import { isBlank, isClearable, labelsOf, valueAfterClear } from '../selection'

const options = [
  { value: 0, label: 'なし' },
  { value: 1, label: '赤' },
  { value: 2, label: '青' },
]

describe('isBlank', () => {
  it.each([
    ['空文字', '', true],
    ['空の配列', [], true],
    ['数値の 0', 0, false],
    ['文字列', 'a', false],
    ['1 件の配列', ['a'], false],
  ])('%s', (_name, value, expected) => {
    expect(isBlank(value)).toBe(expected)
  })
})

describe('解除', () => {
  it.each([
    ['単一・任意', 'a', false, true, ''],
    ['単一・任意・数値の 0', 0, false, true, ''],
    ['単一・必須', 'a', true, false, ''],
    ['複数・任意', ['a', 'b'], false, true, []],
    ['複数・必須・2 件', ['a', 'b'], true, true, ['a']],
    ['複数・必須・1 件', ['a'], true, false, ['a']],
  ])('%s', (_name, value, required, clearable, rest) => {
    expect(isClearable(value, required)).toBe(clearable)
    expect(valueAfterClear(value, required)).toEqual(rest)
  })
})

describe('labelsOf', () => {
  it('選んだ順にラベルをつなぐ', () => {
    expect(labelsOf([2, 1], options)).toBe('青, 赤')
    expect(labelsOf(0, options)).toBe('なし')
  })

  it('選択肢に無い値は飛ばす', () => {
    expect(labelsOf([1, 9, 2], options)).toBe('赤, 青')
    expect(labelsOf(9, options)).toBe('')
  })
})
