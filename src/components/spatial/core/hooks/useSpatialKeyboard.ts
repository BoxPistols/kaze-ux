import { useCallback, type KeyboardEvent } from 'react'

import { spatialKeymap } from '@/themes/spatialTokens'
import type { SpatialNavigation, SpatialViewApi } from '@/types/spatial'

/** Esc を押したときに 1 段ずつ戻す処理。処理したら true を返す */
export type SpatialEscapeHandlers = Partial<
  Record<(typeof spatialKeymap.escapeOrder)[number], () => boolean>
>

export interface UseSpatialKeyboardOptions {
  /** ] で次の対象 */
  onNext?: () => void
  /** [ で前の対象 */
  onPrev?: () => void
  /** Enter / Space で選ぶ */
  onSelect?: () => void
  /** f で寄せる。省略時は api.frame() */
  onFrame?: () => void
  /** Esc の段（ドラッグの取り消し → 選択の解除 → 全画面を閉じる） */
  escape?: SpatialEscapeHandlers
  enabled?: boolean
}

const includesKey = (keys: readonly string[], key: string) => keys.includes(key)

/**
 * 立体の視点をキーボードで動かす。返す onKeyDown を SceneViewport に付ける
 * （フォーカスがある間だけ効く。ページのスクロールとは取り合わない）。
 *
 * - map: 矢印で移動、Shift + ←→ で回転、Shift + ↑↓ で傾き（MapLibre と同じ）
 * - orbit: 矢印で回転と傾き、Shift + 矢印で移動
 * - + / - で拡大・縮小（Shift で 2 段）、Home / 0 で元の視点、f で寄せる
 * - ] / [ で対象を巡回、Enter / Space で選ぶ
 * - Esc はドラッグの取り消し → 選択の解除 → 全画面を閉じる の順に 1 段ずつ
 *
 * IME の変換中（isComposing）のキーは扱わない。
 */
export const useSpatialKeyboard = (
  api: SpatialViewApi | null | undefined,
  navigation: SpatialNavigation,
  options: UseSpatialKeyboardOptions = {}
) => {
  const { onNext, onPrev, onSelect, onFrame, escape, enabled = true } = options

  const onKeyDown = useCallback(
    (e: KeyboardEvent<HTMLElement>) => {
      if (!enabled) return
      // IME の変換確定の Enter などを操作と取り違えない
      if (
        spatialKeymap.ignoreWhileComposing &&
        (e.nativeEvent.isComposing || e.keyCode === 229)
      ) {
        return
      }

      if (e.key === 'Escape') {
        for (const stage of spatialKeymap.escapeOrder) {
          if (escape?.[stage]?.()) {
            e.preventDefault()
            e.stopPropagation()
            return
          }
        }
        return
      }

      // 中のボタンなどにフォーカスがあるときは、その部品のキー操作に任せる
      if (e.target !== e.currentTarget) return
      if (e.altKey || e.ctrlKey || e.metaKey) return

      const reason = { reason: 'keyboard' as const }
      const handled = (fn: () => void) => {
        e.preventDefault()
        fn()
      }

      if (includesKey(spatialKeymap.next, e.key) && onNext) {
        return handled(onNext)
      }
      if (includesKey(spatialKeymap.prev, e.key) && onPrev) {
        return handled(onPrev)
      }
      if (includesKey(spatialKeymap.select, e.key) && onSelect) {
        return handled(onSelect)
      }
      if (!api) return

      // + と _ は多くの配列で Shift を押して打つ。Shift で段数を増やすと
      // ボタン（1 段）とキーで寄る量が食い違うので、キーも常に 1 段にする
      const zoomSteps = spatialKeymap.zoom.step
      if (includesKey(spatialKeymap.zoom.in, e.key)) {
        return handled(() => api.zoomBy(zoomSteps, reason))
      }
      if (includesKey(spatialKeymap.zoom.out, e.key)) {
        return handled(() => api.zoomBy(-zoomSteps, reason))
      }
      if (includesKey(spatialKeymap.reset, e.key)) {
        return handled(() => api.resetView(reason))
      }
      if (includesKey(spatialKeymap.frame, e.key)) {
        return handled(() =>
          onFrame ? onFrame() : api.frame(undefined, reason)
        )
      }

      const arrow = ARROWS[e.key]
      if (!arrow) return
      const [x, y] = arrow
      // 地図は矢印で移動、物を回す流儀は矢印で回転。Shift で入れ替わる
      const pan = navigation === 'map' ? !e.shiftKey : e.shiftKey
      if (pan) {
        const step =
          navigation === 'map'
            ? spatialKeymap.map.panStep
            : spatialKeymap.orbit.panStep
        return handled(() => api.panBy(x * step, y * step, reason))
      }
      const rotateStep =
        navigation === 'map'
          ? spatialKeymap.map.bearingStep
          : spatialKeymap.orbit.rotateStep
      const pitchStep =
        navigation === 'map'
          ? spatialKeymap.map.pitchStep
          : spatialKeymap.orbit.pitchStep
      if (x !== 0) return handled(() => api.rotateBy(x * rotateStep, reason))
      // ↑ で寝かせる（MapLibre の Shift + ↑ と同じ向き）
      return handled(() => api.pitchBy(-y * pitchStep, reason))
    },
    [api, navigation, enabled, onNext, onPrev, onSelect, onFrame, escape]
  )

  return { onKeyDown }
}

/** 矢印キー → 画面上の向き [x, y]（y は下が正） */
const ARROWS: Record<string, readonly [number, number] | undefined> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
}
