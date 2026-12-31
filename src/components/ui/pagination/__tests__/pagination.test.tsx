import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { Pagination } from '../pagination'

const setup = (count: number, currentPage: number) => {
  const onPageChange = vi.fn()
  const element = (itemCount: number) => (
    <Pagination
      items={Array.from({ length: itemCount }, (_, index) => index + 1)}
      currentPage={currentPage}
      pageSize={20}
      onPageChange={onPageChange}
      onPageSizeChange={() => {}}>
      {({ pageItems }) => <output>{pageItems.join()}</output>}
    </Pagination>
  )
  const { rerender } = render(element(count))
  return { onPageChange, setCount: (n: number) => rerender(element(n)) }
}

const isDisabled = (name: string) =>
  screen.getByRole('button', { name }).hasAttribute('disabled')

describe('Pagination', () => {
  it('現在のページを示し、前後と番号で移動する', async () => {
    const { onPageChange } = setup(200, 5)
    expect(screen.getByRole('button', { current: 'page' }).textContent).toBe(
      '5'
    )
    for (const [name, page] of [
      ['前へ', 4],
      ['次へ', 6],
      ['10', 10],
    ] as const) {
      await userEvent.click(screen.getByRole('button', { name }))
      expect(onPageChange).toHaveBeenLastCalledWith(page)
    }
  })

  it('最後のページを超えた番号は、最後のページとして表示する', () => {
    setup(45, 9)
    expect(screen.getByText('41 - 45 / 45 件')).toBeInTheDocument()
    expect(isDisabled('次へ')).toBe(true)
  })

  it('0 件のときは前後とも押せない', () => {
    setup(0, 1)
    expect(screen.getByText('0 / 0 件')).toBeInTheDocument()
    expect(isDisabled('前へ')).toBe(true)
    expect(isDisabled('次へ')).toBe(true)
  })

  it('件数が変わったときだけ先頭へ戻す', () => {
    const { onPageChange, setCount } = setup(200, 5)
    setCount(200)
    expect(onPageChange).not.toHaveBeenCalled()
    setCount(100)
    expect(onPageChange).toHaveBeenCalledWith(1)
    expect(onPageChange).toHaveBeenCalledTimes(1)
  })

  it('表示件数の欄に名前が付く', () => {
    setup(200, 1)
    expect(
      screen.getByRole('combobox', { name: /表示件数/ })
    ).toBeInTheDocument()
  })
})
