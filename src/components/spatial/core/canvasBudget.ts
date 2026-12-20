/**
 * 同時に生かす WebGL canvas の枠（three を import しない）
 *
 * ブラウザは同時に持てる WebGL context の数に上限があり（多くは 16）、
 * 超えると古いものから黙って失われる。上限に届く前でも、canvas が増えるほど
 * GPU のメモリと電池を食う。そこで DS として同時に生かす数を
 * spatialTier.maxLiveContexts（2）に絞り、溢れた分は平面・静止画で描く。
 *
 * - 情報（data）は意匠（decor）より先に枠を取る。枠が埋まっていて
 *   decor が 1 つでも持っていれば、それを返させて data に渡す
 * - decor は 1 画面 1 つまで（spatialDecor.maxPerViewport）
 * - 同じ id で何度取っても 1 枠（SceneFrame と SceneCanvas が同じ id を使える）。
 *   取った回数を数え、同じ回数だけ返したときに枠が空く（片方が先に外れても
 *   もう片方の枠は残る）
 */

import { spatialDecor, spatialTier } from '@/themes/spatialTokens'
import type { SpatialIntent } from '@/types/spatial'

export interface CanvasBudget {
  /** 枠を取る。取れたら true。同じ id なら何度呼んでも 1 枠（回数は数える） */
  acquire: (id: string, intent: SpatialIntent) => boolean
  /** 枠を返す。取った回数と同じだけ返したら空く */
  release: (id: string) => void
  /** いま枠を持っているか */
  has: (id: string) => boolean
  /** 枠を持っている id（取った順） */
  holders: () => readonly string[]
  /**
   * 枠の出入りを購読する。data に譲るために枠を返させた decor も
   * ここで知る（has(id) が false になる）
   */
  subscribe: (listener: () => void) => () => void
  readonly max: number
}

export interface CanvasBudgetOptions {
  /** 同時に生かす数。既定は spatialTier.maxLiveContexts */
  max?: number
  /** decor が持てる数。既定は spatialDecor.maxPerViewport */
  maxDecor?: number
}

export const createCanvasBudget = (
  options: CanvasBudgetOptions = {}
): CanvasBudget => {
  const max = options.max ?? spatialTier.maxLiveContexts
  const maxDecor = options.maxDecor ?? spatialDecor.maxPerViewport
  // 取った順を保つ（譲らせるのは最も古い decor から）
  const slots = new Map<string, SpatialIntent>()
  // 同じ id を取った回数
  const counts = new Map<string, number>()
  const listeners = new Set<() => void>()

  const emit = () => {
    for (const listener of [...listeners]) listener()
  }

  const countOf = (intent: SpatialIntent) =>
    [...slots.values()].filter((i) => i === intent).length

  const acquire = (id: string, intent: SpatialIntent) => {
    if (slots.has(id)) {
      counts.set(id, (counts.get(id) ?? 0) + 1)
      return true
    }
    if (intent === 'decor' && countOf('decor') >= maxDecor) return false
    if (slots.size >= max) {
      if (intent === 'decor') return false
      // 情報を優先する。最も古い decor に枠を返させる
      const victim = [...slots.entries()].find(([, i]) => i === 'decor')
      if (!victim) return false
      slots.delete(victim[0])
      counts.delete(victim[0])
    }
    slots.set(id, intent)
    counts.set(id, 1)
    emit()
    return true
  }

  const release = (id: string) => {
    const count = counts.get(id) ?? 0
    if (count > 1) {
      counts.set(id, count - 1)
      return
    }
    counts.delete(id)
    if (slots.delete(id)) emit()
  }

  return {
    acquire,
    release,
    has: (id) => slots.has(id),
    holders: () => [...slots.keys()],
    subscribe: (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    max,
  }
}
