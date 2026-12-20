import { useEffect, useRef, useState } from 'react'

import { kazeEasing } from '@/themes/motion'
import { cssEasingFn } from '@/themes/spatialMath'
import { spatialMotion } from '@/themes/spatialTokens'

/** 入りの動きの上限（ms）。発地から届け先まで走り切ってもこれ以内 */
export const JOURNEY_INTRO_MAX_MS = spatialMotion.journeyIntro
/** 入りがどれだけ短くても、動いたと分かる長さ（ms） */
export const JOURNEY_INTRO_MIN_MS = 360
/** 更新 1 回ぶんの補間の上限（ms）。追従の 1 回（follow）と同じ */
export const JOURNEY_STEP_MAX_MS = spatialMotion.follow

const easeIntro = cssEasingFn(kazeEasing.enter)

/** 入りにかける時間。走る距離に比例し、上限を超えない */
export const journeyIntroMs = (distance: number): number =>
  Math.min(
    JOURNEY_INTRO_MAX_MS,
    Math.max(JOURNEY_INTRO_MIN_MS, Math.abs(distance) * JOURNEY_INTRO_MAX_MS)
  )

/** 更新 1 回の補間にかける時間。更新の間隔（stepMs）と上限の短い方 */
export const journeyStepMs = (stepMs: number | undefined): number =>
  Math.max(0, Math.min(stepMs ?? JOURNEY_STEP_MAX_MS, JOURNEY_STEP_MAX_MS))

export interface UseJourneyTravelOptions {
  /** 最初に発地から今の位置まで走らせるか */
  intro: boolean
  /** 位置の更新の間隔（ms）。この間を補間でつなぐ（上限 400ms） */
  stepMs?: number
  reducedMotion: boolean
}

/**
 * 表示する位置（0〜1）を、目標の位置へ送る。
 *
 * - 入り: 発地（0）から今の位置まで、距離に比例した時間（1200ms 以内）で走る
 * - 更新: いまの表示位置から次の位置へ、stepMs（400ms 以内）で線形につなぐ。
 *   毎回減速させると、進んでは止まる動きになる
 * - 動きを減らす設定では、入りも補間もせず今の位置に置く
 */
export const useJourneyTravel = (
  target: number,
  { intro, stepMs, reducedMotion }: UseJourneyTravelOptions
): number => {
  const animateIntro = intro && !reducedMotion
  const [shown, setShown] = useState(animateIntro ? 0 : target)
  const shownRef = useRef(shown)
  const introPending = useRef(animateIntro)

  useEffect(() => {
    const from = shownRef.current
    const isIntro = introPending.current
    introPending.current = false
    const duration = reducedMotion
      ? 0
      : isIntro
        ? journeyIntroMs(target - from)
        : journeyStepMs(stepMs)
    if (duration === 0 || from === target) {
      shownRef.current = target
      setShown(target)
      return
    }
    const startedAt = performance.now()
    let frame = requestAnimationFrame(function step(now: number) {
      const t = Math.min(1, Math.max(0, (now - startedAt) / duration))
      const value = from + (target - from) * (isIntro ? easeIntro(t) : t)
      shownRef.current = value
      setShown(value)
      if (t < 1) frame = requestAnimationFrame(step)
    })
    return () => {
      cancelAnimationFrame(frame)
      // 1 コマも進まずに外れた入り（StrictMode の仮の unmount など）はやり直す
      if (isIntro && shownRef.current === from) introPending.current = true
    }
  }, [target, stepMs, reducedMotion])

  return shown
}
