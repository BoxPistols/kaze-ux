import { useCallback, useEffect, useRef, useState } from 'react'

import { spatialDuration } from '@/themes/spatialTokens'
import type { CameraState, SpatialViewApi } from '@/types/spatial'

export interface FollowTarget {
  id: string
  label: string
  /** 対象の位置（map は [経度, 緯度]、orbit は [x, z]） */
  position: readonly [number, number]
}

export interface UseFollowCameraOptions {
  api: SpatialViewApi | null | undefined
  /** 追う対象。null なら追わない */
  target: FollowTarget | null
  /** 最初から追うか */
  initiallyFollowing?: boolean
  reducedMotion?: boolean
}

export interface FollowCameraState {
  following: boolean
  /** 追従を始める（再開する） */
  start: () => void
  /** 追従をやめる */
  stop: () => void
  /** パンしたときに呼ぶ（追従をやめる）。onMoveEnd からも自動で判断する */
  notifyPan: () => void
}

/** 追従の移動と利用者の移動を見分ける許容差（注視点の差） */
const CENTER_EPS = 1e-6

const sameCenter = (
  a: readonly [number, number],
  b: readonly [number, number]
) => Math.abs(a[0] - b[0]) < CENTER_EPS && Math.abs(a[1] - b[1]) < CENTER_EPS

/**
 * 動く対象に視点を付けていく。
 *
 * - 利用者がパンしたら追従をやめる（見たい場所へ動かした意思を上書きしない）
 * - 拡大と回転では追従を続ける（注視点は対象のまま）
 * - 1 回の移動は spatialMotion.follow（400ms）。reduced motion では即時
 */
export const useFollowCamera = ({
  api,
  target,
  initiallyFollowing = false,
  reducedMotion = false,
}: UseFollowCameraOptions): FollowCameraState => {
  const [following, setFollowing] = useState(initiallyFollowing)
  // 最後に追従で動かした注視点
  const lastCenter = useRef<readonly [number, number] | null>(null)
  const lastZoom = useRef<number | null>(null)

  const moveTo = useCallback(
    (position: readonly [number, number]) => {
      if (!api) return
      lastCenter.current = position
      lastZoom.current = api.getCamera().zoom
      api.setCamera(
        { center: position },
        {
          durationMs: spatialDuration('follow', reducedMotion),
          reason: 'follow',
        }
      )
    },
    [api, reducedMotion]
  )

  // 対象が動いたら付いていく
  const x = target?.position[0]
  const y = target?.position[1]
  useEffect(() => {
    if (!following || x === undefined || y === undefined) return
    moveTo([x, y])
  }, [following, x, y, moveTo])

  // 利用者の移動で注視点がずれたら、パンとみなして追従をやめる
  useEffect(() => {
    if (!api || !following) return
    return api.onMoveEnd((camera: CameraState, reason) => {
      if (reason !== 'user' && reason !== 'keyboard') return
      const last = lastCenter.current
      if (!last) return
      // 拡大（カーソル位置への拡大で注視点が動く）は追従を続ける
      const zoomed =
        lastZoom.current !== null &&
        Math.abs(camera.zoom - lastZoom.current) > CENTER_EPS
      lastZoom.current = camera.zoom
      if (zoomed) return
      if (!sameCenter(camera.center, last)) setFollowing(false)
    })
  }, [api, following])

  const start = useCallback(() => {
    setFollowing(true)
    if (target) moveTo(target.position)
  }, [target, moveTo])
  const stop = useCallback(() => setFollowing(false), [])

  return { following, start, stop, notifyPan: stop }
}
