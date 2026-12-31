import { ThemeProvider } from '@mui/material/styles'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import { lightTheme } from '@/themes/theme'

import { CustomTooltip } from '../customTooltip'

import type { TooltipProps } from '@mui/material/Tooltip'

const renderTooltip = (props: Partial<TooltipProps> = {}) =>
  render(
    <ThemeProvider theme={lightTheme}>
      <CustomTooltip title='補足' {...props}>
        <button type='button'>対象</button>
      </CustomTooltip>
    </ThemeProvider>
  )

describe('CustomTooltip', () => {
  it('Tab で対象に移ると出て、Esc で閉じる', async () => {
    const user = userEvent.setup()
    renderTooltip()
    await user.tab()
    expect((await screen.findByRole('tooltip')).textContent).toBe('補足')
    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('tooltip')).toBeNull())
  })

  it('矢印は既定で付き、arrow={false} で外せる', () => {
    const { unmount } = renderTooltip({ open: true })
    expect(document.querySelector('.MuiTooltip-arrow')).toBeInTheDocument()
    unmount()
    renderTooltip({ open: true, arrow: false })
    expect(document.querySelector('.MuiTooltip-arrow')).not.toBeInTheDocument()
  })

  it('面の色はテーマより部品の指定が勝ち、slotProps で上書きできる', () => {
    const { unmount } = renderTooltip({ open: true })
    const surface = () => {
      const style = getComputedStyle(
        document.querySelector('.MuiTooltip-tooltip')!
      )
      return [style.backgroundColor, style.padding]
    }
    expect(surface()).toEqual(['rgb(78, 78, 78)', '8px'])
    unmount()
    renderTooltip({
      open: true,
      slotProps: { tooltip: { sx: { p: '12px' } } },
    })
    expect(surface()).toEqual(['rgb(78, 78, 78)', '12px'])
  })

  it('PopperProps と componentsProps の指定も効く', () => {
    const { unmount } = renderTooltip({
      open: true,
      PopperProps: { sx: { zIndex: 2000 } },
    })
    expect(getComputedStyle(screen.getByRole('tooltip')).zIndex).toBe('2000')
    unmount()
    const { container } = renderTooltip({
      open: true,
      componentsProps: {
        popper: { disablePortal: true },
        tooltip: { className: 'custom-surface' },
      },
    })
    expect(container.contains(screen.getByRole('tooltip'))).toBe(true)
    expect(document.querySelector('.custom-surface')).toBeInTheDocument()
  })

  it('className は対象ではなく吹き出し側に付く', () => {
    renderTooltip({ open: true, className: 'custom' })
    expect(screen.getByRole('tooltip').className).toContain('custom')
    expect(screen.getByRole('button').className).toBe('')
  })
})
