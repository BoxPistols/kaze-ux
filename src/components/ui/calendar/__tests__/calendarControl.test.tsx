import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it, vi } from 'vitest'

import { CalendarControl } from '../calendarControl'

it('今の表示を押された状態で示し、選んだ表示を知らせる', async () => {
  const onViewModeChange = vi.fn()
  render(
    <CalendarControl
      viewMode='week'
      onViewModeChange={onViewModeChange}
      dateHeaderText='2026年1月'
      onPrev={() => {}}
      onNext={() => {}}
      onTodayClick={() => {}}
    />
  )

  expect(screen.getByRole('button', { pressed: true }).textContent).toBe('週')
  await userEvent.click(screen.getByRole('button', { name: '日' }))
  expect(onViewModeChange).toHaveBeenCalledWith('day')
})
