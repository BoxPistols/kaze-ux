import { describe, expect, it } from 'vitest'

import { touchTargets } from '../breakpoints'
import { lightTheme } from '../theme'
import {
  COARSE_POINTER_QUERY,
  TOUCH_TARGET_CLASS,
  touchTargetAfterSx,
  touchTargetSx,
} from '../touchTarget'

describe('touchTarget', () => {
  it('sx は指で操作する端末でだけ、押せる範囲を最小サイズまで広げる', () => {
    const after = touchTargetSx[COARSE_POINTER_QUERY]['&::after']
    expect(after.height).toBe(`max(100%, ${touchTargets.minimum}px)`)
    expect(touchTargetSx.position).toBe('relative')
  })

  it('Tailwind のクラスに書き下した値が、トークンと食い違わない', () => {
    expect(TOUCH_TARGET_CLASS).toContain(
      `after:h-[max(100%,${touchTargets.minimum}px)]`
    )
  })

  it('Tailwind のクラスは、すべて指で操作する端末に限定している', () => {
    const scoped = TOUCH_TARGET_CLASS.split(' ').filter((c) => c !== 'relative')
    expect(scoped.every((c) => c.startsWith('[@media(pointer:coarse)]:'))).toBe(
      true
    )
  })

  it('テーマ用は position を上書きしない（absolute で置いたボタンを壊さない）', () => {
    expect('position' in touchTargetAfterSx).toBe(false)
  })

  it('MUI の Button はテーマで押せる範囲を広げている', () => {
    const root = lightTheme.components?.MuiButton?.styleOverrides?.root
    expect(root).toMatchObject(touchTargetAfterSx)
  })
})
