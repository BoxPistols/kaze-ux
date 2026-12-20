import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'

import { JA_MESSAGES } from '@/locale/messages'

import { NotFoundView } from '../notFoundView'

const ROUTER_FUTURE = { v7_startTransition: true, v7_relativeSplatPath: true }

const FOCUSABLE =
  'a[href], button, input, select, textarea, [tabindex], [contenteditable]'

describe('NotFoundView', () => {
  it('既定で DepthStack の lost を出し、意匠はタブで止まらない', () => {
    const { container } = render(
      <MemoryRouter future={ROUTER_FUTURE}>
        <NotFoundView />
      </MemoryRouter>
    )
    const decor = container.querySelector('[data-decor-scene="lost"]')
    expect(decor).not.toBeNull()
    expect(decor?.getAttribute('aria-hidden')).toBe('true')
    expect(decor?.querySelectorAll(FOCUSABLE)).toHaveLength(0)
    // 操作できるのは「戻る」「ホーム」の 2 つだけ
    expect(screen.getAllByRole('button')).toHaveLength(2)
    expect(screen.getByText(JA_MESSAGES.notFound.title)).toBeTruthy()
  })

  it('decor={false} で意匠を外せる', () => {
    const { container } = render(
      <MemoryRouter future={ROUTER_FUTURE}>
        <NotFoundView decor={false} />
      </MemoryRouter>
    )
    expect(container.querySelector('[data-decor-scene]')).toBeNull()
  })
})
