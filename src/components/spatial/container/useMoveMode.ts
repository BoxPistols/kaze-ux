/**
 * useMoveMode — ドラッグの代わりにキーボードとボタンで荷物を動かす（WCAG 2.5.7）
 *
 * - Enter で移動モードに入る（選んでいる荷物）
 * - 矢印で 1 目（10cm）、Shift + 矢印で 10 目、PageUp / PageDown で上下
 * - Enter で確定、Esc で取り消し
 * - 入る・確定・取り消し・置けないことを読み上げる
 * - 動かしている間は、位置と重なり・端を読み上げる（連打は NUDGE_ANNOUNCE_MS
 *   待って 1 回にまとめる）
 * - タッチでは操作メニュー（MoveModePanel）の「動かす」から入り、同じ nudge を使う
 *
 * 動かしている間の位置（draft）は呼ぶ側が描く（平面・立体・一覧が同じ値を見る）。
 * 確定は resolveContainerMove を通し、重なるなら確定させずにモードに留まる。
 */

import { useCallback, useEffect, useRef, useState } from 'react'

import {
  CONTAINER_BIG_STEP,
  CONTAINER_GRID_CM,
  clampToBay,
  resolveContainerMove,
} from './containerModel'

import type { ContainerMessages } from './containerMessages'
import type {
  ContainerBay,
  ContainerItem,
  ContainerPosition,
} from './containerTypes'

/** 画面の向き（上下左右）と、上下（高さ） */
export type MoveDirection = 'left' | 'right' | 'back' | 'front' | 'up' | 'down'

export interface MoveModeMessages {
  container: ContainerMessages
  /** 確定の読み上げ（messages.spatial.announce.move） */
  moved: (label: string, detail: string) => string
  /** 置けないとき（messages.spatial.move.blocked） */
  blocked: string
}

export interface UseMoveModeOptions {
  bay: ContainerBay
  /** 確定済みの荷物（draft を含めない） */
  items: readonly ContainerItem[]
  /** Enter で動かし始める荷物 */
  selectedId: string | null
  enabled: boolean
  /** 確定した位置（吸着・荷台の中へ収めた値） */
  onCommit: (id: string, position: ContainerPosition) => void
  /** 動かしている間の位置。null で終わり */
  onDraft: (draft: { id: string; position: ContainerPosition } | null) => void
  announce: (message: string) => void
  messages: MoveModeMessages
  /** 視点の向き（度）。矢印を画面の向きに合わせる。省略時は真上・北が上 */
  getBearing?: () => number
  grid?: number
}

/** キーとして扱う最小限（React と DOM の KeyboardEvent の両方が満たす） */
export interface MoveModeKey {
  key: string
  shiftKey: boolean
  altKey?: boolean
  ctrlKey?: boolean
  metaKey?: boolean
  isComposing?: boolean
}

export interface MoveMode {
  movingId: string | null
  /** 移動モードに入る。入れたら true */
  enter: (id?: string | null) => boolean
  /** 向きへ steps 目動かす */
  nudge: (direction: MoveDirection, steps?: number) => void
  /** 確定する。重なって置けなければ false（モードに留まる） */
  commit: () => boolean
  /** 取り消す。取り消したら true（Esc の段に使う） */
  cancel: () => boolean
  /** キーを処理したら true（呼ぶ側で preventDefault する） */
  handleKey: (e: MoveModeKey) => boolean
}

/**
 * 画面の向き → 床の上の向き [dx, dz]（目の数）。
 * 向き（bearing）は 90° 単位に丸め、矢印がいつも格子に沿って動くようにする。
 */
export const screenToGround = (
  direction: 'left' | 'right' | 'back' | 'front',
  bearing = 0
): readonly [number, number] => {
  const b = (Math.round(bearing / 90) * 90 * Math.PI) / 180
  // -0 を 0 にそろえる
  const unit = (n: number) => Math.round(n) || 0
  // 画面の上は奥（-z）、右は +x（向き 0 のとき）
  const up: [number, number] = [unit(Math.sin(b)), unit(-Math.cos(b))]
  const right: [number, number] = [unit(Math.cos(b)), unit(Math.sin(b))]
  switch (direction) {
    case 'back':
      return up
    case 'front':
      return [unit(-up[0]), unit(-up[1])]
    case 'right':
      return right
    case 'left':
      return [unit(-right[0]), unit(-right[1])]
  }
}

/** 続けて動かしたときに読み上げをまとめる待ち時間（ms） */
export const NUDGE_ANNOUNCE_MS = 300

const ARROW_TO_DIRECTION: Record<string, MoveDirection | undefined> = {
  ArrowLeft: 'left',
  ArrowRight: 'right',
  ArrowUp: 'back',
  ArrowDown: 'front',
  PageUp: 'up',
  PageDown: 'down',
}

export const useMoveMode = ({
  bay,
  items,
  selectedId,
  enabled,
  onCommit,
  onDraft,
  announce,
  messages,
  getBearing,
  grid = CONTAINER_GRID_CM,
}: UseMoveModeOptions): MoveMode => {
  const [movingId, setMovingId] = useState<string | null>(null)
  const draftRef = useRef<ContainerPosition | null>(null)
  // 同じ tick の続けての操作（enter の直後の nudge など）でも最新の対象を見る
  const movingRef = useRef<string | null>(null)

  // 最新の値は ref で読む（キー操作の連打でも古い値を見ない）
  const latest = useRef({ items, bay, onCommit, onDraft, announce, messages })
  latest.current = { items, bay, onCommit, onDraft, announce, messages }
  const announceTimer = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined
  )
  const clearAnnounce = useCallback(() => {
    clearTimeout(announceTimer.current)
    announceTimer.current = undefined
  }, [])
  useEffect(() => clearAnnounce, [clearAnnounce])

  const itemOf = useCallback(
    (id: string | null) =>
      id ? (latest.current.items.find((item) => item.id === id) ?? null) : null,
    []
  )

  const end = useCallback(() => {
    clearAnnounce()
    draftRef.current = null
    movingRef.current = null
    setMovingId(null)
    latest.current.onDraft(null)
  }, [clearAnnounce])

  // 荷物が消えた・編集できなくなったらモードを抜ける
  useEffect(() => {
    if (!movingId) return
    if (!enabled || !items.some((item) => item.id === movingId)) end()
  }, [enabled, items, movingId, end])

  const enter = useCallback(
    (id: string | null = selectedId) => {
      if (!enabled) return false
      const item = itemOf(id)
      if (!item) return false
      draftRef.current = { ...item.position }
      movingRef.current = item.id
      setMovingId(item.id)
      latest.current.onDraft({ id: item.id, position: draftRef.current })
      latest.current.announce(
        latest.current.messages.container.move.entered(item.label)
      )
      return true
    },
    [enabled, selectedId, itemOf]
  )

  const nudge = useCallback(
    (direction: MoveDirection, steps = 1) => {
      const item = itemOf(movingRef.current)
      const draft = draftRef.current
      if (!item || !draft) return
      const amount = steps * grid
      let next: ContainerPosition
      if (direction === 'up' || direction === 'down') {
        next = {
          ...draft,
          y: draft.y + (direction === 'up' ? amount : -amount),
        }
      } else {
        const [dx, dz] = screenToGround(direction, getBearing?.() ?? 0)
        next = { ...draft, x: draft.x + dx * amount, z: draft.z + dz * amount }
      }
      const wanted = next
      next = clampToBay(next, item.size, latest.current.bay)
      const atEdge =
        next.x !== wanted.x || next.y !== wanted.y || next.z !== wanted.z
      draftRef.current = next
      latest.current.onDraft({ id: item.id, position: next })

      // 位置と、重なり・端を読み上げる（連打は最後の 1 回だけ）
      clearAnnounce()
      announceTimer.current = setTimeout(() => {
        announceTimer.current = undefined
        const current = draftRef.current
        if (!current || movingRef.current !== item.id) return
        const { bay: b, items: all, messages: m } = latest.current
        const result = resolveContainerMove(item, current, all, b, grid)
        const { x, y, z } = result.position
        const notes = [
          result.ok ? null : m.container.status.overlap,
          atEdge ? m.container.move.atEdge : null,
        ].filter((note): note is string => note !== null)
        latest.current.announce(
          m.container.move.nudged(m.container.position(x, y, z), notes)
        )
      }, NUDGE_ANNOUNCE_MS)
    },
    [grid, getBearing, itemOf, clearAnnounce]
  )

  const commit = useCallback(() => {
    const item = itemOf(movingRef.current)
    const draft = draftRef.current
    if (!item || !draft) return false
    const { bay: currentBay, items: currentItems, messages: m } = latest.current
    const result = resolveContainerMove(
      item,
      draft,
      currentItems,
      currentBay,
      grid
    )
    if (!result.ok) {
      latest.current.announce(m.blocked)
      return false
    }
    const { x, y, z } = result.position
    latest.current.onCommit(item.id, result.position)
    latest.current.announce(m.moved(item.label, m.container.position(x, y, z)))
    end()
    return true
  }, [grid, end, itemOf])

  const cancel = useCallback(() => {
    const item = itemOf(movingRef.current)
    if (!item) return false
    latest.current.announce(
      latest.current.messages.container.move.cancelled(item.label)
    )
    end()
    return true
  }, [end, itemOf])

  const handleKey = useCallback(
    (e: MoveModeKey) => {
      if (!enabled || e.isComposing) return false
      if (e.ctrlKey || e.metaKey || e.altKey) return false
      if (!movingRef.current) {
        return e.key === 'Enter' ? enter() : false
      }
      if (e.key === 'Enter') {
        commit()
        return true
      }
      if (e.key === 'Escape') return cancel()
      const direction = ARROW_TO_DIRECTION[e.key]
      if (!direction) return false
      nudge(direction, e.shiftKey ? CONTAINER_BIG_STEP : 1)
      return true
    },
    [enabled, enter, commit, cancel, nudge]
  )

  return { movingId, enter, nudge, commit, cancel, handleKey }
}
