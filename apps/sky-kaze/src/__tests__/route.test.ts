import { describe, expect, it } from 'vitest'

import { splitRoute } from '~/utils/route'

const at = (lng: number, lat = 0) => ({ lng, lat })

describe('splitRoute', () => {
  const route = [at(0), at(10), at(20), at(30)]

  it('現在地の前後で、走った区間と残りの区間に分ける', () => {
    const { traveled, remaining } = splitRoute(route, at(14), 14 / 30)
    expect(traveled).toEqual([at(0), at(10), at(14)])
    expect(remaining).toEqual([at(14), at(20), at(30)])
  })

  it('出発点では、走った区間の長さが 0 になる', () => {
    const { traveled, remaining } = splitRoute(route, at(0), 0)
    expect(traveled).toEqual([at(0), at(0)])
    expect(remaining).toEqual([at(0), at(10), at(20), at(30)])
  })

  it('到着点では、残りの区間の長さが 0 になる', () => {
    const { traveled, remaining } = splitRoute(route, at(30), 1)
    expect(traveled).toEqual([at(0), at(10), at(20), at(30)])
    expect(remaining).toEqual([at(30), at(30)])
  })

  it('同じ道を往復する経路でも、行きと帰りを取り違えない', () => {
    // 0 → 10 → 0 と戻る経路の、帰り道の途中（位置だけでは行きと区別できない）
    const roundTrip = [at(0), at(10), at(0)]
    const { traveled, remaining } = splitRoute(roundTrip, at(4), 0.8)
    expect(traveled).toEqual([at(0), at(10), at(4)])
    expect(remaining).toEqual([at(4), at(0)])
  })

  it('範囲外の進み具合は 0〜1 に収める', () => {
    expect(splitRoute(route, at(0), -1).traveled).toEqual([at(0), at(0)])
    expect(splitRoute(route, at(30), 2).remaining).toEqual([at(30), at(30)])
  })

  it('点が 2 つ未満の経路は分けられない', () => {
    expect(splitRoute([at(0)], at(0), 0.5)).toEqual({
      traveled: [],
      remaining: [],
    })
  })
})
