import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { CustomSelect } from '..'

const options = [
  { value: 'red', label: '赤' },
  { value: 'blue', label: '青' },
]

describe('CustomSelect の解除', () => {
  it('ボタンで解除すると、空の値を渡して欄へフォーカスを戻す', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(<CustomSelect label='色' options={options} onChange={onChange} />)

    await user.click(screen.getByRole('combobox', { name: '色' }))
    await user.click(screen.getByRole('option', { name: '青' }))
    await user.click(screen.getByRole('button', { name: '色の選択を解除' }))

    const [event, value] = onChange.mock.lastCall ?? []
    expect(value).toBe('')
    expect(event.target.value).toBe('')
    expect(screen.getByRole('combobox')).toHaveFocus()
    expect(screen.getByRole('combobox').textContent).toBe('選択してください')
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })

  it('一覧の「すべて解除」はキーボードで押せて、次の項目へフォーカスが移る', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(
      <CustomSelect label='色' multiple options={options} onChange={onChange} />
    )

    await user.click(screen.getByRole('combobox'))
    await user.click(screen.getByRole('option', { name: '赤' }))
    screen.getByRole('option', { name: 'すべての選択を解除' }).focus()
    await user.keyboard('{Enter}')

    expect(onChange.mock.lastCall?.[1]).toEqual([])
    expect(onChange.mock.lastCall?.[0].target.value).toEqual([])
    expect(
      screen.queryByRole('option', { name: 'すべての選択を解除' })
    ).not.toBeInTheDocument()
    expect(screen.getByRole('option', { name: '赤' })).toHaveFocus()
  })

  it('必須の複数選択は最後の 1 件を外せない', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(
      <CustomSelect
        label='色'
        multiple
        required
        options={options}
        value={['red']}
        onChange={onChange}
      />
    )
    expect(screen.queryByRole('button')).not.toBeInTheDocument()

    await user.click(screen.getByRole('combobox'))
    await user.click(screen.getByRole('option', { name: '赤' }))
    expect(onChange).not.toHaveBeenCalled()
  })

  it('無効な欄には解除ボタンを出さない', () => {
    render(<CustomSelect label='色' options={options} value='red' disabled />)
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })
})

describe('CustomSelect の読み上げ', () => {
  it('必須であることを名前に含め、補足と説明の両方を結ぶ', () => {
    render(
      <CustomSelect
        label='色'
        required
        options={options}
        helperText='1 つ選ぶ'
        tooltip='塗る色'
      />
    )
    const field = screen.getByRole('combobox', {
      name: '色（必須）',
      description: '1 つ選ぶ 塗る色',
    })
    expect(field.getAttribute('aria-required')).toBe('true')
  })

  it('inputProps の aria-label を優先する', () => {
    render(
      <CustomSelect
        label=''
        options={options}
        inputProps={{ 'aria-label': '並べ替え' }}
      />
    )
    expect(
      screen.getByRole('combobox', { name: '並べ替え' })
    ).toBeInTheDocument()
  })

  it('ラベルを押すと欄へフォーカスが移り、一覧にもラベルの名前が付く', async () => {
    const user = userEvent.setup()
    render(<CustomSelect label='色' options={options} />)

    await user.click(screen.getByText('色'))
    expect(screen.getByRole('combobox')).toHaveFocus()

    await user.keyboard('{Enter}')
    const list = screen.getByRole('listbox', { name: '色' })
    expect(within(list).getByRole('option', { name: '赤' })).toBeInTheDocument()
  })

  it('数値の 0 を選んだ値として表示する', () => {
    render(
      <CustomSelect
        label='階'
        options={[{ value: 0, label: '地上' }]}
        value={0}
      />
    )
    expect(screen.getByRole('combobox').textContent).toBe('地上')
  })
})
