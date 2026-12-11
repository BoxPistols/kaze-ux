import { describe, expect, it } from 'vitest'

import { touchTargets } from '../breakpoints'
import {
  FIELD_CHIP_BLOCK_PADDING,
  FIELD_HEIGHT,
  FIELD_OPTICAL_NUDGE,
  FIELD_TEXT_GAP,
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

  it.each(['MuiOutlinedInput', 'MuiSelect'] as const)(
    '%s が field.ts の高さを使っている',
    (name) => {
      const overrides = serialize(lightTheme.components?.[name])
      expect(overrides).toContain(String(FIELD_HEIGHT.small))
    }
  )

  it('Autocomplete の small の input は、欄の余白を引いた高さになる', () => {
    const overrides = lightTheme.components?.MuiAutocomplete
      ?.styleOverrides as unknown as {
      root: Record<string, Record<string, Record<string, unknown>>>
    }
    const inputRoot =
      overrides.root['& .MuiOutlinedInput-root.MuiOutlinedInput-root']
    expect(
      inputRoot['&.MuiInputBase-sizeSmall .MuiAutocomplete-input'].height
    ).toBe(FIELD_HEIGHT.small - FIELD_CHIP_BLOCK_PADDING * 2)
  })

  it('日付ピッカーの入力欄も同じ高さに揃えている', () => {
    const components = lightTheme.components as unknown as Record<
      string,
      { styleOverrides: { root: Record<string, unknown> } }
    >
    const root = components.MuiPickersOutlinedInput.styleOverrides.root
    expect(root.minHeight).toBe(FIELD_HEIGHT.medium)
    // MUI X が small に付けるクラス名と一致していること
    expect(root['&.MuiPickersInputBase-inputSizeSmall']).toEqual({
      minHeight: FIELD_HEIGHT.small,
    })
  })

  it('補足文はラベルと同じ左端に揃い、枠との間隔はラベルと同じ', () => {
    const overrides = lightTheme.components?.MuiFormHelperText
      ?.styleOverrides as unknown as {
      root: (args: { theme: typeof lightTheme }) => Record<string, unknown>
      contained: Record<string, unknown>
    }
    const root = overrides.root({ theme: lightTheme })
    expect(root.marginLeft).toBe(0)
    expect(root.marginRight).toBe(0)
    expect(root.marginTop).toBe(FIELD_TEXT_GAP)
    expect(overrides.contained.marginLeft).toBe(0)
  })
})
