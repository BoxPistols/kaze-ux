import CssBaseline from '@mui/material/CssBaseline'
import { ThemeProvider } from '@mui/material/styles'
import { MotionConfig } from 'framer-motion'
import { useEffect, useState } from 'react'

import { LandingPage } from '@/pages/LandingPage'
import { COLOR_SCHEME_STORAGE_KEY } from '@/themes/colorToken'
import type { ColorScheme } from '@/themes/colorToken'
import { lightTheme, createDarkTheme } from '@/themes/theme'

const App = () => {
  const [isDark, _setIsDark] = useState(() => {
    const saved = localStorage.getItem('mui-mode')
    if (saved) return saved === 'dark'
    return window.matchMedia('(prefers-color-scheme: dark)').matches
  })

  const [scheme] = useState<ColorScheme>(() => {
    return (
      (localStorage.getItem(COLOR_SCHEME_STORAGE_KEY) as ColorScheme) || 'kaze'
    )
  })

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark)
  }, [isDark])

  const theme = isDark ? createDarkTheme(scheme) : lightTheme

  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      {/* 入場アニメーションの移動・拡縮を OS の「動きを減らす」設定に従わせる。
          CSS 側の reducedMotionOverrides は JS で駆動する動きには届かない */}
      <MotionConfig reducedMotion='user'>
        <LandingPage />
      </MotionConfig>
    </ThemeProvider>
  )
}

export default App
