// ThemeProvider: テーマのモードを HTML 属性（Tailwind の .dark / data-theme）へ同期する

import { render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { ThemeProvider } from '../ThemeProvider'

import { createDarkTheme, createLightTheme } from '@/themes/theme'

const root = document.documentElement

afterEach(() => {
  root.classList.remove('dark')
  root.removeAttribute('data-theme')
})

describe('ThemeProvider', () => {
  it('単一モードのダークテーマは、OS 設定に関わらず dark に同期する', () => {
    render(
      <ThemeProvider theme={createDarkTheme()}>
        <span>content</span>
      </ThemeProvider>
    )
    expect(root.classList.contains('dark')).toBe(true)
    expect(root.getAttribute('data-theme')).toBe('dark')
  })

  it('単一モードのライトテーマは light に同期する', () => {
    root.classList.add('dark')
    render(
      <ThemeProvider theme={createLightTheme()}>
        <span>content</span>
      </ThemeProvider>
    )
    expect(root.classList.contains('dark')).toBe(false)
    expect(root.getAttribute('data-theme')).toBe('light')
  })

  it('既定テーマ（colorSchemes あり）は defaultMode に従う', () => {
    render(
      <ThemeProvider defaultMode='light'>
        <span>content</span>
      </ThemeProvider>
    )
    expect(root.getAttribute('data-theme')).toBe('light')
  })
})
