import { describe, expect, it } from 'vitest'

import { FIT_MIN_VIEW, fitPadding } from '../utils/mapFit'

const WIDE_FROM = 768

describe('fitPadding', () => {
  it('PC では右の一覧の分を空ける', () => {
    expect(
      fitPadding({ width: 1440, height: 844, wideFrom: WIDE_FROM })
    ).toEqual({ top: 72, bottom: 160, left: 48, right: 376 })
  })

  it('スマホの縦向きでは下の操作バーの分を空ける', () => {
    expect(
      fitPadding({ width: 390, height: 788, wideFrom: WIDE_FROM })
    ).toEqual({ top: 72, bottom: 264, left: 48, right: 48 })
  })

  it('短い画面でも、地図を映す場所を残す', () => {
    const height = 319
    const p = fitPadding({ width: 667, height, wideFrom: WIDE_FROM })
    expect(height - p.top - p.bottom).toBeGreaterThanOrEqual(FIT_MIN_VIEW)
    // 上下の比は保つ（下のほうが広い）
    expect(p.bottom).toBeGreaterThan(p.top)
  })

  it('地図が極端に小さいときは余白を 0 にする', () => {
    expect(
      fitPadding({ width: 100, height: 100, wideFrom: WIDE_FROM })
    ).toEqual({ top: 0, bottom: 0, left: 0, right: 0 })
  })

  it('横向きのスマホでは、1 段の操作バーの分だけ下を空ける', () => {
    expect(
      fitPadding({
        width: 667,
        height: 319,
        wideFrom: WIDE_FROM,
        shortLandscape: true,
      })
    ).toEqual({ top: 56, bottom: 92, left: 48, right: 48 })
  })
})
