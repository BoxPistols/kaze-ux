/**
 * three の中の値を時間で補間する
 *
 * frameloop='demand' の canvas は、invalidate しない限り描き直さない。
 * そこで補間は framer-motion の animate で進め、値が変わるたびに invalidate する。
 * React の state を通さないので、補間の途中で再レンダーは起きない
 * （値は ref に入れ、useFrame で読む）。
 *
 * 時間とイージングは DS のトークンから取る。動きを減らす設定のときは
 * 補間せず、結果へ直接切り替える。
 */

import { useThree } from '@react-three/fiber'
import { animate } from 'framer-motion'
import { useEffect, useRef, type MutableRefObject } from 'react'

import { kazeTokens } from '@/themes/kazeTokens'
import { cssEasingFn } from '@/themes/spatialMath'

/** 既定のイージング（kazeTokens.motion.ease.kaze） */
export const sceneEase = cssEasingFn(kazeTokens.motion.ease.kaze)

export interface SceneTweenOptions {
  from: number
  to: number
  durationMs: number
  /** 0〜1 の進み具合を 0〜1 に写す。既定は sceneEase */
  ease?: (t: number) => number
  delayMs?: number
  onUpdate: (value: number) => void
  onComplete?: () => void
}

/**
 * 1 本の補間を走らせる。戻り値で止める（止めたときは onComplete を呼ばない）。
 * durationMs が 0 以下なら、その場で to を渡して終える。
 */
export const runSceneTween = (options: SceneTweenOptions): (() => void) => {
  const { from, to, durationMs, delayMs = 0, onUpdate, onComplete } = options
  if (durationMs <= 0 && delayMs <= 0) {
    onUpdate(to)
    onComplete?.()
    return () => {}
  }
  const controls = animate(from, to, {
    duration: Math.max(0, durationMs) / 1000,
    delay: delayMs / 1000,
    ease: options.ease ?? sceneEase,
    onUpdate,
    onComplete: () => onComplete?.(),
  })
  return () => controls.stop()
}

export interface UseSceneTweenOptions {
  durationMs: number
  reducedMotion: boolean
  ease?: (t: number) => number
  delayMs?: number
  /** 最初の値。省略時は target（出現時に補間しない） */
  initial?: number
}

/**
 * target が変わるたびに、今の値から target へ補間する。
 * 戻り値の ref を useFrame で読む。補間の各段で invalidate する。
 */
export const useSceneTween = (
  target: number,
  options: UseSceneTweenOptions
): MutableRefObject<number> => {
  const invalidate = useThree((state) => state.invalidate)
  const value = useRef(options.initial ?? target)
  const { durationMs, reducedMotion, ease, delayMs } = options

  useEffect(() => {
    const stop = runSceneTween({
      from: value.current,
      to: target,
      durationMs: reducedMotion ? 0 : durationMs,
      delayMs: reducedMotion ? 0 : delayMs,
      ease,
      onUpdate: (v) => {
        value.current = v
        invalidate()
      },
    })
    return stop
  }, [target, durationMs, reducedMotion, ease, delayMs, invalidate])

  return value
}
