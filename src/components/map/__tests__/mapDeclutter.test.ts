import { describe, expect, it } from 'vitest'

import { declutter } from '../mapDeclutter'

import type { DeclutterBox } from '../mapDeclutter'

const box = (id: string, x: number, priority = 0, y = 0): DeclutterBox => ({
  id,
  x,
  y,
  width: 60,
  height: 24,
  priority,
})

describe('declutter', () => {
  it('離れていれば何も畳まない', () => {
    expect(declutter([box('a', 0), box('b', 200)]).size).toBe(0)
  })

  it('重なる組は、優先度の低い方を畳む', () => {
    const collapsed = declutter([box('low', 0, 1), box('high', 30, 5)])
    expect([...collapsed]).toEqual(['low'])
  })

  it('同じ優先度なら、先に渡した方を残す', () => {
    expect([...declutter([box('first', 0), box('second', 30)])]).toEqual([
      'second',
    ])
  })

  it('畳んだ名札は場所を取らない（その先の名札は残る）', () => {
    // a と b、b と c が重なる。b を畳めば c は a と重ならない
    const collapsed = declutter([
      box('a', 0, 3),
      box('b', 50, 1),
      box('c', 100, 2),
    ])
    expect([...collapsed]).toEqual(['b'])
  })

  it('縦に離れていれば重なりとしない', () => {
    expect(declutter([box('a', 0), box('b', 10, 0, 40)]).size).toBe(0)
  })

  it('すき間が足りないものも畳む', () => {
    // 幅 60 どうしで中心が 62 離れている: 触れてはいないが、すき間は 2px
    expect(declutter([box('a', 0), box('b', 62)], 4).size).toBe(1)
    expect(declutter([box('a', 0), box('b', 62)], 0).size).toBe(0)
  })

  it('どかせる相手に重なる名札は、優先度が高くても畳む', () => {
    const obstacle = { x: 10, y: 0, width: 44, height: 48 }
    const collapsed = declutter(
      [box('near', 0, 9), box('far', 300, 1)],
      undefined,
      [obstacle]
    )
    expect([...collapsed]).toEqual(['near'])
  })

  it('どかせる相手が無ければ、これまでと同じ結果になる', () => {
    const boxes = [box('low', 0, 1), box('high', 30, 5)]
    expect([...declutter(boxes, undefined, [])]).toEqual([...declutter(boxes)])
  })
})
