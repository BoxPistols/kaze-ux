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

const collectStrings = (value: unknown): string[] => {
  if (typeof value === 'string') return [value]
  if (typeof value === 'function') return [String(value('X'))]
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
