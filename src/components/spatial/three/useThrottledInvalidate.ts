/**
 * 描き直しの要求を間引く
 *
 * frameloop='demand' では invalidate した回数だけ描く。意匠（decor）の動きは
 * 60fps も要らないので spatialDecor.fps（30）に間引き、動き始めてから
 * spatialDecor.autoStopMs（5 秒）で止める。電池と熱を食わないためと、
 * 動き続ける背景が読む人の注意を奪わないため。
 */

import { useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'

import { spatialDecor } from '@/themes/spatialTokens'

/** 時計と予約（テストで差し替える） */
export interface ThrottleClock {
  now: () => number
  setTimeout: (fn: () => void, ms: number) => unknown
  clearTimeout: (handle: unknown) => void
}

const defaultClock = (): ThrottleClock => ({
  now: () =>
    typeof performance !== 'undefined' ? performance.now() : Date.now(),
  setTimeout: (fn, ms) => globalThis.setTimeout(fn, ms),
  clearTimeout: (handle) =>
    globalThis.clearTimeout(handle as ReturnType<typeof setTimeout>),
})

export interface InvalidateThrottle {
  /** 描き直しを頼む。間隔より早ければ、次の枠に 1 回だけまとめる */
  request: () => void
  /** 予約を取り消す */
  cancel: () => void
}

/**
 * invalidate を fps に間引く。間隔の中で何度頼まれても、描くのは 1 回。
 * 最後の要求は捨てない（止まった絵が古いままにならないように）。
 */
export const createInvalidateThrottle = (
  invalidate: () => void,
  fps: number = spatialDecor.fps,
  clock: ThrottleClock = defaultClock()
): InvalidateThrottle => {
  const interval = 1000 / Math.max(1, fps)
  let last = -Infinity
  let pending: unknown = null

  const fire = () => {
    pending = null
    last = clock.now()
    invalidate()
  }

  return {
    request: () => {
      if (pending !== null) return
      const wait = last + interval - clock.now()
      if (wait <= 0) fire()
      else pending = clock.setTimeout(fire, wait)
    },
    cancel: () => {
      if (pending !== null) clock.clearTimeout(pending)
      pending = null
    },
  }
}

/** canvas の invalidate を fps に間引いた関数を返す */
export const useThrottledInvalidate = (
  fps: number = spatialDecor.fps
): (() => void) => {
  const invalidate = useThree((state) => state.invalidate)
  const throttle = useMemo(
    () => createInvalidateThrottle(invalidate, fps),
    [invalidate, fps]
  )
  useEffect(() => () => throttle.cancel(), [throttle])
  return throttle.request
}

export interface ThrottledFrameLoopOptions {
  /** false の間は描き直さない（画面外・非表示・動きを減らす設定） */
  running: boolean
  fps?: number
  /** 動き始めてから止めるまで（ms）。既定は spatialDecor.autoStopMs */
  autoStopMs?: number
  /** 自動で止まったとき */
  onStop?: () => void
}

/**
 * 意匠の動きを fps で描き続け、autoStopMs で止める。
 * running が false → true に戻ると、そこから数え直す。
 * 戻り値は「自動で止まったか」を持つ ref（useFrame で動きを止めるのに使う）。
 */
export const useThrottledFrameLoop = ({
  running,
  fps = spatialDecor.fps,
  autoStopMs = spatialDecor.autoStopMs,
  onStop,
}: ThrottledFrameLoopOptions) => {
  const invalidate = useThree((state) => state.invalidate)
  const stopped = useRef(false)
  const onStopRef = useRef(onStop)
  onStopRef.current = onStop

  useEffect(() => {
    if (!running) return
    stopped.current = false
    const interval = 1000 / Math.max(1, fps)
    const startedAt = Date.now()
    invalidate()
    const timer = globalThis.setInterval(() => {
      if (Date.now() - startedAt >= autoStopMs) {
        globalThis.clearInterval(timer)
        stopped.current = true
        // 止めた姿を 1 枚描いてから知らせる
        invalidate()
        onStopRef.current?.()
        return
      }
      invalidate()
    }, interval)
    return () => globalThis.clearInterval(timer)
  }, [running, fps, autoStopMs, invalidate])

  return stopped
}
