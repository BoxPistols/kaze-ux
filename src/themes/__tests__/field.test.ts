import { describe, expect, it } from 'vitest'

import { touchTargets } from '../breakpoints'
import {
  FIELD_CHIP_BLOCK_PADDING,
  FIELD_HEIGHT,
  FIELD_OPTICAL_NUDGE,
} from '../field'
import { lightTheme } from '../theme'

const serialize = (value: unknown): string =>
  JSON.stringify(value, (_, v: unknown) =>
    typeof v === 'function' ? undefined : v
  )

describe('入力欄の寸法', () => {
  it('small は medium より低く、どちらも偶数（中央が半端な画素にならない）', () => {
    expect(FIELD_HEIGHT.small).toBeLessThan(FIELD_HEIGHT.medium)
    expect(FIELD_HEIGHT.small % 2).toBe(0)
    expect(FIELD_HEIGHT.medium % 2).toBe(0)
  })

  it('タッチ端末の最小サイズを超えない（超えるなら ::after の拡張が要らない）', () => {
    expect(FIELD_HEIGHT.medium).toBeLessThanOrEqual(touchTargets.minimum)
  })

  it('チップの欄は、余白を引いても input の高さが残る', () => {
    expect(FIELD_HEIGHT.small - FIELD_CHIP_BLOCK_PADDING * 2).toBeGreaterThan(
      FIELD_OPTICAL_NUDGE * 2
    )
  })

  it.each(['MuiOutlinedInput', 'MuiSelect', 'MuiAutocomplete'] as const)(
    '%s が field.ts の高さを使っている',
    (name) => {
      const overrides = serialize(lightTheme.components?.[name])
      expect(overrides).toContain(String(FIELD_HEIGHT.small))
    }
  )

  it('日付ピッカーの入力欄も同じ高さに揃えている', () => {
    const components = lightTheme.components as Record<string, unknown>
    expect(serialize(components.MuiPickersOutlinedInput)).toContain(
      String(FIELD_HEIGHT.medium)
    )
  })
})
