import { useCallback, useMemo, useState } from 'react'

import { traversalOrder } from '@/themes/spatialMath'
import type { SpatialItem } from '@/types/spatial'

export interface UseSceneSelectionOptions {
  items: readonly SpatialItem[]
  /** 制御するとき（省略時は内部で持つ） */
  selectedId?: string | null
  onSelect?: (id: string | null) => void
  /** 画面の向き。巡回の順（読む順）を合わせる */
  bearing?: number
}

export interface SceneSelection {
  selectedId: string | null
  /** 巡回の順（traversalOrder） */
  order: readonly SpatialItem[]
  select: (id: string | null) => void
  next: () => void
  prev: () => void
  /** 選択を外す。外したら true（Esc の段に使う） */
  clear: () => boolean
}

/**
 * 立体の中の対象の選択。] と [ で、画面の上から下・左から右の順に巡回する
 * （順序は traversalOrder。押せない対象は飛ばす）。
 */
export const useSceneSelection = ({
  items,
  selectedId: controlled,
  onSelect,
  bearing = 0,
}: UseSceneSelectionOptions): SceneSelection => {
  const [internal, setInternal] = useState<string | null>(null)
  const selectedId = controlled !== undefined ? controlled : internal
  const order = useMemo(() => traversalOrder(items, bearing), [items, bearing])

  const select = useCallback(
    (id: string | null) => {
      if (controlled === undefined) setInternal(id)
      onSelect?.(id)
    },
    [controlled, onSelect]
  )

  const step = useCallback(
    (dir: 1 | -1) => {
      if (order.length === 0) return
      const index = order.findIndex((item) => item.id === selectedId)
      const nextIndex =
        index < 0
          ? dir > 0
            ? 0
            : order.length - 1
          : (index + dir + order.length) % order.length
      select(order[nextIndex].id)
    },
    [order, selectedId, select]
  )

  const next = useCallback(() => step(1), [step])
  const prev = useCallback(() => step(-1), [step])
  const clear = useCallback(() => {
    if (selectedId === null) return false
    select(null)
    return true
  }, [selectedId, select])

  return { selectedId, order, select, next, prev, clear }
}
