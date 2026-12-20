import { useEffect, useRef, useState, type RefObject } from 'react'

import { spatialInput } from '@/themes/spatialTokens'

import { hasZoomModifier, isMacLike } from '../platform'

/** 出す案内の種類（messages.spatial.hint のキー） */
export type GestureHintKind = 'windows' | 'mac' | 'touch'

/** deltaMode（行・ページ単位）を px にそろえる。MapLibre と同じ係数 */
export const LINE_HEIGHT_PX = 40
export const PAGE_HEIGHT_PX = 800

export const normalizeWheelDelta = (e: {
  deltaY: number
  deltaMode: number
}): number => {
  if (e.deltaMode === 1) return e.deltaY * LINE_HEIGHT_PX
  if (e.deltaMode === 2) return e.deltaY * PAGE_HEIGHT_PX
  return e.deltaY
}

/** ホイールの量を拡大の段数へ（正で寄る） */
export const wheelToZoomSteps = (e: { deltaY: number; deltaMode: number }) =>
  -normalizeWheelDelta(e) * spatialInput.wheelZoomRate

export interface UseCooperativeGesturesOptions {
  /**
   * ページに埋め込んでいるか。埋め込みでは修飾キーの無いホイールと
   * 1 本指をページのスクロールに譲る（全画面では外す）
   */
  embedded: boolean
  /**
   * 拡大・縮小を受け持つ。渡したときだけ preventDefault する
   * （camera-controls が自分で受けるなら渡さない）
   */
  onZoom?: (steps: number, point: { x: number; y: number }) => void
  enabled?: boolean
}

/**
 * 協調ジェスチャー。埋め込んだ立体・地図がページのスクロールを奪わないように、
 * 修飾キーの無いホイールと 1 本指はページへ流し、代わりに案内を出す。
 *
 * - Ctrl / ⌘ + ホイール（トラックパッドのピンチも ctrlKey 付きで来る）は拡大
 * - 修飾キーの無いホイールは preventDefault しない（ページがスクロールする）
 * - deltaMode（行・ページ単位）は px にそろえてから段数にする
 */
export const useCooperativeGestures = (
  ref: RefObject<HTMLElement | null>,
  { embedded, onZoom, enabled = true }: UseCooperativeGesturesOptions
): { hint: GestureHintKind | null } => {
  const [hint, setHint] = useState<GestureHintKind | null>(null)
  const timer = useRef<number | undefined>(undefined)
  // 最新の onZoom を listener の付け直し無しで使う
  const zoomRef = useRef(onZoom)
  zoomRef.current = onZoom

  useEffect(() => {
    const el = ref.current
    if (!el || !enabled) return

    const show = (kind: GestureHintKind) => {
      setHint(kind)
      window.clearTimeout(timer.current)
      timer.current = window.setTimeout(
        () => setHint(null),
        spatialInput.cooperative.hintMs
      )
    }

    const onWheel = (e: WheelEvent) => {
      const zoom = zoomRef.current
      const modified = hasZoomModifier(e)
      if (embedded && !modified) {
        // ページのスクロールに譲る（preventDefault しない）
        show(isMacLike() ? 'mac' : 'windows')
        return
      }
      if (!zoom) return
      // ブラウザ自体の拡大とページのスクロールを止めて、図だけを拡大する
      e.preventDefault()
      const rect = el.getBoundingClientRect()
      zoom(wheelToZoomSteps(e), {
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
      })
    }

    const onTouchMove = (e: TouchEvent) => {
      if (embedded && e.touches.length === 1) show('touch')
    }

    el.addEventListener('wheel', onWheel, { passive: false })
    el.addEventListener('touchmove', onTouchMove, { passive: true })
    return () => {
      el.removeEventListener('wheel', onWheel)
      el.removeEventListener('touchmove', onTouchMove)
      window.clearTimeout(timer.current)
    }
  }, [ref, embedded, enabled])

  return { hint }
}
