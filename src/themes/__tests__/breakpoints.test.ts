import { createTheme } from '@mui/material/styles'
import { describe, expect, it } from 'vitest'

import {
  breakpointValues,
  getContainerMaxWidth,
  mediaQueries,
  muiBreakpoints,
} from '../breakpoints'

import type { BreakpointKey } from '../breakpoints'

const KEYS = Object.keys(breakpointValues) as BreakpointKey[]
const normalize = (query: string) => query.replaceAll(': ', ':')

describe('breakpoints', () => {
  it('区切りは狭い順に並ぶ', () => {
    const values = Object.values(breakpointValues)
    expect(values).toEqual([...values].sort((a, b) => a - b))
  })

  it('範囲の数え方が MUI の theme.breakpoints と一致する', () => {
    const mui = createTheme({ breakpoints: muiBreakpoints }).breakpoints
    for (const key of KEYS) {
      expect(normalize(mediaQueries.up(key))).toBe(mui.up(key))
      if (key !== 'mobile') {
        expect(normalize(mediaQueries.down(key))).toBe(mui.down(key))
      }
    }
    expect(normalize(mediaQueries.between('tablet', 'desktop'))).toBe(
      mui.between('tablet', 'desktop')
    )
  })

  it('only は次の区切りの手前で止まり、最後の区分は上限を持たない', () => {
    expect(mediaQueries.only('tablet')).toBe(
      '@media (min-width: 768px) and (max-width: 1365.95px)'
    )
    expect(mediaQueries.only('desktop')).toBe('@media (min-width: 1920px)')
  })

  it('最小の区分より下は、どの幅にも当たらない', () => {
    expect(mediaQueries.down('mobile')).toBe('@media not all')
  })

  it('コンテナの最大幅は standard が既定', () => {
    expect(getContainerMaxWidth()).toBe(getContainerMaxWidth('standard'))
  })
})
