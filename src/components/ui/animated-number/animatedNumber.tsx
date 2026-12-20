import { Box, type SxProps, type Theme } from '@mui/material'
import { useEffect, useRef, useState } from 'react'

import { useReducedMotion } from '@/hooks/useReducedMotion'
import { kazeDuration } from '@/themes/motion'

export interface AnimatedNumberProps {
  /** 表示する数値。変わると、前の値から新しい値へ数字を送る */
  value: number
  /** 表示の整形。既定は四捨五入した整数 */
  format?: (value: number) => string
  /** 数字を送る時間。動く量が小さいので既定は macro（240ms） */
  duration?: keyof typeof kazeDuration
  sx?: SxProps<Theme>
}

const defaultFormat = (value: number) => String(Math.round(value))

/**
 * 値が変わったことを、数字の送りで伝える数値表示。
 *
 * 数字が瞬時に入れ替わると、どの数字が変わったのかを見落とす。
 * 前の値から新しい値へ短く送ることで「いま変わった」を目に入れる。
 *
 * 初回の表示では動かさない。0 から数え上げる演出は状態を表さず、
 * 読みたい数字を待たせるだけになる。動きを減らす設定では常に即時に替える。
 */
export const AnimatedNumber = ({
  value,
  format = defaultFormat,
  duration = 'macro',
  sx,
}: AnimatedNumberProps) => {
  const [shown, setShown] = useState(value)
  // 送りの途中で値が変わったら、いま見えている数字から続ける
  const shownRef = useRef(value)
  // OS の設定とアプリ内の設定（SpatialSettingsProvider）の OR
  const reducedMotion = useReducedMotion()

  useEffect(() => {
    const from = shownRef.current
    if (from === value) return
    if (reducedMotion) {
      shownRef.current = value
      setShown(value)
      return
    }
    const total = kazeDuration[duration]
    const startedAt = performance.now()
    let raf = 0
    const step = (now: number) => {
      const t = Math.min(1, (now - startedAt) / total)
      // 立ち上がりは鋭く、収まりは静かに（enter と同じ性格）
      const eased = 1 - (1 - t) ** 3
      const next = t < 1 ? from + (value - from) * eased : value
      shownRef.current = next
      setShown(next)
      if (t < 1) raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [value, duration, reducedMotion])

  return (
    <Box
      component='span'
      sx={[
        // 送りの途中で桁の幅が変わっても、まわりを揺らさない
        { fontVariantNumeric: 'tabular-nums' },
        ...(Array.isArray(sx) ? sx : sx ? [sx] : []),
      ]}>
      {format(shown)}
    </Box>
  )
}
