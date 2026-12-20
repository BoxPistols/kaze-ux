import { Box } from '@mui/material'
import { useEffect, useState } from 'react'

import { useDsMessages } from '@/locale/DsLocaleProvider'
import { compassPoint } from '@/themes/spatialMath'
import type {
  CameraChangeReason,
  CameraState,
  SpatialViewApi,
} from '@/types/spatial'

import { visuallyHiddenSx } from './visuallyHidden'

/** 動き終わってから読むまで待つ時間（ms）。連続した操作を 1 回にまとめる */
export const ANNOUNCE_DELAY_MS = 500

/** 読み上げる理由（追従と内部の移動は毎回読まない） */
const ANNOUNCED_REASONS: ReadonlySet<CameraChangeReason> = new Set([
  'user',
  'keyboard',
  'preset',
  'reset',
  'frame',
])

export interface SceneAnnouncerProps {
  api?: SpatialViewApi | null
  /** 表示している対象の数（要約に入れる） */
  count: number
  /**
   * すぐに読む文（選択・表示の切り替えなど）。
   * 同じ文を続けて読ませたいときは key を変える
   */
  message?: string | null
}

/**
 * 視点の要約を読み上げる live region（polite）。
 *
 * 視点を動かすたびに読むと、回している間じゅう読み上げが続いて
 * 何も聞き取れない。動き終わり（moveend）から 500ms 静かになったときに
 * 1 回だけ「傾き・向き・件数」を読む。
 */
export const SceneAnnouncer = ({
  api,
  count,
  message,
}: SceneAnnouncerProps) => {
  const t = useDsMessages().spatial
  const [text, setText] = useState('')

  useEffect(() => {
    if (!api) return
    let timer: ReturnType<typeof setTimeout> | undefined
    const unsubscribe = api.onMoveEnd(
      (camera: CameraState, reason: CameraChangeReason) => {
        if (!ANNOUNCED_REASONS.has(reason)) return
        clearTimeout(timer)
        timer = setTimeout(() => {
          setText(
            reason === 'reset'
              ? t.announce.viewReset
              : t.announce.viewSummary({
                  pitch: camera.pitch,
                  direction: t.compass[compassPoint(camera.bearing)],
                  count,
                })
          )
        }, ANNOUNCE_DELAY_MS)
      }
    )
    return () => {
      clearTimeout(timer)
      unsubscribe()
    }
  }, [api, count, t])

  useEffect(() => {
    if (message) setText(message)
  }, [message])

  return (
    <Box
      role='status'
      aria-live='polite'
      aria-atomic='true'
      sx={visuallyHiddenSx}>
      {text}
    </Box>
  )
}
