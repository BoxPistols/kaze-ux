import { useEffect, useState, type RefObject } from 'react'

import { spatialDecor } from '@/themes/spatialTokens'

import { FINE_POINTER_QUERY, useMediaQueryMatch } from './useMediaQueryMatch'

export interface PointerTilt {
  /** 上下の傾き（度）。ポインタが上にあると正 */
  rotateX: number
  /** 左右の傾き（度）。ポインタが右にあると正 */
  rotateY: number
}

export interface UsePointerTiltOptions {
  /** 傾きの上限（度）。文字を載せた面は tiltText（4°）、絵だけなら tiltArt（6°） */
  maxDeg?: number
  reducedMotion?: boolean
  enabled?: boolean
}

const ZERO: PointerTilt = { rotateX: 0, rotateY: 0 }

/** 要素の中のポインタ位置（-1〜1）から傾きを求める */
export const tiltFromPointer = (
  nx: number,
  ny: number,
  maxDeg: number
): PointerTilt => {
  const cx = Math.max(-1, Math.min(1, nx))
  const cy = Math.max(-1, Math.min(1, ny))
  // 0 と -0 を区別しない（スナップショットが揺れないように）
  return { rotateX: -cy * maxDeg || 0, rotateY: cx * maxDeg || 0 }
}

/**
 * 意匠のポインタ追従の傾き。マウス・ペン（pointer: fine）のときだけ動き、
 * 指の端末と reduced motion では常に 0。要素を離れたら元へ戻す。
 */
export const usePointerTilt = (
  ref: RefObject<HTMLElement | null>,
  {
    maxDeg = spatialDecor.tiltArt,
    reducedMotion = false,
    enabled = true,
  }: UsePointerTiltOptions = {}
): PointerTilt => {
  const fine = useMediaQueryMatch(FINE_POINTER_QUERY)
  const active = enabled && fine && !reducedMotion
  const [tilt, setTilt] = useState<PointerTilt>(ZERO)

  useEffect(() => {
    const el = ref.current
    if (!el || !active) {
      setTilt(ZERO)
      return
    }
    let frame = 0
    const onMove = (e: PointerEvent) => {
      if (e.pointerType && e.pointerType !== 'mouse' && e.pointerType !== 'pen')
        return
      const rect = el.getBoundingClientRect()
      if (rect.width === 0 || rect.height === 0) return
      const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1
      const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() =>
        setTilt(tiltFromPointer(nx, ny, maxDeg))
      )
    }
    const onLeave = () => {
      cancelAnimationFrame(frame)
      setTilt(ZERO)
    }
    el.addEventListener('pointermove', onMove)
    el.addEventListener('pointerleave', onLeave)
    return () => {
      cancelAnimationFrame(frame)
      el.removeEventListener('pointermove', onMove)
      el.removeEventListener('pointerleave', onLeave)
    }
  }, [ref, active, maxDeg])

  return active ? tilt : ZERO
}
