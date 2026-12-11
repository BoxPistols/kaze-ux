/**
 * 名札の間引き。
 *
 * 地図を引くと、近い場所の名札が重なって読めなくなる。重なる組のうち
 * 優先度の低い方を畳む（点だけにする）対象として返す。消しはしない:
 * 場所があること自体は、どの拡大率でも見えているべきなので。
 */
import { mapMarker } from '@/themes/mapTokens'

export interface DeclutterBox {
  id: string
  /** 名札の中心（画面上の px） */
  x: number
  y: number
  width: number
  height: number
  /** 大きいほど残す */
  priority: number
}

const overlaps = (a: DeclutterBox, b: DeclutterBox, gap: number) =>
  Math.abs(a.x - b.x) < (a.width + b.width) / 2 + gap &&
  Math.abs(a.y - b.y) < (a.height + b.height) / 2 + gap

/**
 * 畳む名札の id を返す。
 * 優先度の高い順に置いていき、すでに置いた名札と重なるものを畳む。
 * 同じ優先度なら渡した順を保つ（地図を動かすたびに入れ替わらないように）
 */
export const declutter = (
  boxes: readonly DeclutterBox[],
  gap: number = mapMarker.declutterGap
): Set<string> => {
  const ordered = boxes
    .map((box, index) => ({ box, index }))
    .sort((a, b) => b.box.priority - a.box.priority || a.index - b.index)
  const kept: DeclutterBox[] = []
  const collapsed = new Set<string>()
  for (const { box } of ordered) {
    if (kept.some((other) => overlaps(box, other, gap))) collapsed.add(box.id)
    else kept.push(box)
  }
  return collapsed
}
