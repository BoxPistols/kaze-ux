import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'

import { NotFoundView } from '@/components/ui/feedback'

import { DsLocaleProvider, EN_MESSAGES, JA_MESSAGES } from '..'

/** 関数は呼んだ結果で比べる（キーの形が揃っているかを見る） */
const shape = (value: unknown): unknown => {
  if (typeof value === 'function') return 'function'
  if (Array.isArray(value)) return value.length
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value)
        // DataGrid の文言は任意（無ければ MUI の既定の英語になる）
        .filter(([key]) => key !== 'gridLocaleText')
        .map(([key, inner]) => [key, shape(inner)])
    )
  }
  return typeof value
}

const JAPANESE = /[぀-ヿ一-鿿]/

/**
 * どの項目を読んでも値が返る引数（要約のように object を受ける文言関数用）。
 * 文字列にすると 1、数値の書式化にも 1 を返す
 */
const anyArg: unknown = new Proxy(() => anyArg, {
  get: (_target, prop) => {
    if (prop === Symbol.toPrimitive) return () => 1
    if (prop === 'toLocaleString' || prop === 'toString' || prop === 'toFixed')
      return () => '1'
    return anyArg
  },
})

const callMessage = (fn: (...args: unknown[]) => unknown) => {
  try {
    return String(fn('X', 'X', 'X'))
  } catch {
    // 文字列ではなく object・数値を受ける関数
    return String(fn(anyArg, anyArg, anyArg))
  }
}

const collectStrings = (value: unknown): string[] => {
  if (typeof value === 'string') return [value]
  if (typeof value === 'function') {
    return [callMessage(value as (...args: unknown[]) => unknown)]
  }
  if (value && typeof value === 'object') {
    return Object.values(value).flatMap(collectStrings)
  }
  return []
}

describe('DS の文言', () => {
  it('日本語と英語で、項目の形が揃っている', () => {
    expect(shape(EN_MESSAGES)).toEqual(shape(JA_MESSAGES))
  })

  it('英語の文言に日本語が混ざっていない', () => {
    const mixed = collectStrings(EN_MESSAGES).filter((text) =>
      JAPANESE.test(text)
    )
    expect(mixed).toEqual([])
  })

  it('Provider が無ければ日本語で出る', () => {
    render(
      <MemoryRouter>
        <NotFoundView />
      </MemoryRouter>
    )
    expect(screen.getByText(JA_MESSAGES.notFound.title)).toBeInTheDocument()
  })

  it('Provider で英語を選ぶと、部品の文言が英語になる', () => {
    render(
      <DsLocaleProvider locale='en'>
        <MemoryRouter>
          <NotFoundView />
        </MemoryRouter>
      </DsLocaleProvider>
    )
    expect(screen.getByText(EN_MESSAGES.notFound.title)).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: EN_MESSAGES.notFound.home })
    ).toBeInTheDocument()
  })
})
