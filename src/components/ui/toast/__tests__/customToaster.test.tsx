import { createTheme, ThemeProvider } from '@mui/material'
import { act, render, waitFor } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { CustomToaster, toast } from '../customToaster'

const toasterTheme = () =>
  document
    .querySelector('[data-sonner-toaster]')
    ?.getAttribute('data-sonner-theme')

describe('CustomToaster', () => {
  it('MUI テーマが dark なら、トーストも dark で出す', async () => {
    render(
      <ThemeProvider theme={createTheme({ palette: { mode: 'dark' } })}>
        <CustomToaster />
      </ThemeProvider>
    )
    act(() => {
      toast.success('保存しました')
    })
    await waitFor(() => expect(toasterTheme()).toBe('dark'))
  })

  it('theme を渡せば、テーマより優先する', async () => {
    render(
      <ThemeProvider theme={createTheme({ palette: { mode: 'dark' } })}>
        <CustomToaster theme='light' />
      </ThemeProvider>
    )
    act(() => {
      toast.success('保存しました')
    })
    await waitFor(() => expect(toasterTheme()).toBe('light'))
  })

  it('offset を渡すと、モバイルでも同じ位置から出す（固定ヘッダーを避ける）', async () => {
    render(
      <ThemeProvider theme={createTheme()}>
        <CustomToaster position='top-center' offset={{ top: 64 }} />
      </ThemeProvider>
    )
    act(() => {
      toast.success('保存しました')
    })
    await waitFor(() =>
      expect(document.querySelector('[data-sonner-toaster]')).not.toBeNull()
    )
    const style = (
      document.querySelector('[data-sonner-toaster]') as HTMLElement
    ).style
    expect(style.getPropertyValue('--offset-top')).toBe('64px')
    expect(style.getPropertyValue('--mobile-offset-top')).toBe('64px')
  })
})
