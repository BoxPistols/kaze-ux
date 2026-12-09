import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { PageErrorBoundary } from '../pageErrorBoundary'

const Broken = (): never => {
  throw new Error('chunk load failed')
}

describe('PageErrorBoundary', () => {
  beforeEach(() => {
    // React が捕捉したエラーを console.error に出すので、テスト出力を汚さない
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('失敗が無ければ子をそのまま描画する', () => {
    render(
      <PageErrorBoundary>
        <p>本文</p>
      </PageErrorBoundary>
    )
    expect(screen.getByText('本文')).toBeInTheDocument()
  })

  it('子の失敗を受け止め、説明と再試行を出して通知する', () => {
    const onError = vi.fn()
    render(
      <PageErrorBoundary onError={onError}>
        <Broken />
      </PageErrorBoundary>
    )
    expect(screen.getByRole('alert').textContent).toContain(
      '画面を読み込めませんでした'
    )
    expect(
      screen.getByRole('button', { name: '再読み込み' })
    ).toBeInTheDocument()
    expect(onError).toHaveBeenCalledTimes(1)
  })

  it('resetKey が変わると復帰する', () => {
    const { rerender } = render(
      <PageErrorBoundary resetKey='/a'>
        <Broken />
      </PageErrorBoundary>
    )
    expect(screen.getByRole('alert')).toBeInTheDocument()

    rerender(
      <PageErrorBoundary resetKey='/b'>
        <p>別の画面</p>
      </PageErrorBoundary>
    )
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.getByText('別の画面')).toBeInTheDocument()
  })

  it('onRetry があれば再読み込みの代わりに呼び、描画し直す', () => {
    const onRetry = vi.fn()
    let shouldFail = true
    const Flaky = () => {
      if (shouldFail) throw new Error('once')
      return <p>復帰</p>
    }
    render(
      <PageErrorBoundary onRetry={onRetry}>
        <Flaky />
      </PageErrorBoundary>
    )
    shouldFail = false
    fireEvent.click(screen.getByRole('button', { name: '再読み込み' }))
    expect(onRetry).toHaveBeenCalledTimes(1)
    expect(screen.getByText('復帰')).toBeInTheDocument()
  })
})
