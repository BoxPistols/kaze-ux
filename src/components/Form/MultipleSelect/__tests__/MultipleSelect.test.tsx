import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it, vi } from 'vitest'

import { MultipleSelect } from '..'

it('名前と補足が結ばれ、項目の選択と解除を配列で知らせる', async () => {
  const user = userEvent.setup()
  const onChange = vi.fn()
  render(
    <MultipleSelect
      label='色'
      items={['赤', '青']}
      selectedItems={['青']}
      onSelectedItemsChange={onChange}
      helperText='いくつでも選べます'
    />
  )

  const field = screen.getByRole('combobox', {
    name: /色/,
    description: 'いくつでも選べます',
  })

  await user.click(field)
  await user.click(screen.getByRole('option', { name: '赤' }))
  expect(onChange).toHaveBeenLastCalledWith(['青', '赤'])
  await user.click(screen.getByRole('option', { name: '青' }))
  expect(onChange).toHaveBeenLastCalledWith([])
})
