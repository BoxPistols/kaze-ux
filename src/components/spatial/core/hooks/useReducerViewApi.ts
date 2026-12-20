import { useEffect, useMemo, useReducer, useRef } from 'react'

import {
  cameraLimitsOf,
  cameraReducer,
  defaultViewOf,
  isAtHome,
  type CameraAction,
} from '@/themes/spatialMath'
import type {
  CameraChangeReason,
  CameraMoveOptions,
  CameraState,
  DataEncoding,
  SpatialViewApi,
  ViewMode,
} from '@/types/spatial'

export interface UseReducerViewApiOptions {
  encoding?: DataEncoding
  mode?: ViewMode
  /** 既定の視点を上書きする */
  home?: CameraState
}

export interface ReducerViewApi {
  api: SpatialViewApi
  camera: CameraState
  atHome: boolean
}

type Listener = (camera: CameraState, reason: CameraChangeReason) => void

/**
 * cameraReducer の上に SpatialViewApi を作る（three も地図も使わない）。
 * CSS 3D で描く図・Storybook の実演・テストで、ViewControls と
 * キー操作を runtime 無しで動かすために使う。移動は即時（補間しない）。
 */
export const useReducerViewApi = ({
  encoding = 'compare',
  mode = 'spatial',
  home,
}: UseReducerViewApiOptions = {}): ReducerViewApi => {
  const view = defaultViewOf(encoding, mode)
  const initialHome = home ?? view.camera
  const [state, dispatch] = useReducer(cameraReducer, {
    camera: initialHome,
    home: initialHome,
    limits: cameraLimitsOf(view.navigation, encoding),
  })
  const cameraRef = useRef(state.camera)
  const reasonRef = useRef<CameraChangeReason>('program')
  const listeners = useRef(new Set<Listener>())

  // 視点が変わったら動き終わりを知らせる（即時に動くので変化 = 動き終わり）
  useEffect(() => {
    if (cameraRef.current === state.camera) return
    cameraRef.current = state.camera
    for (const l of [...listeners.current]) l(state.camera, reasonRef.current)
  }, [state.camera])

  const api = useMemo<SpatialViewApi>(() => {
    const run = (action: CameraAction, options?: CameraMoveOptions) => {
      reasonRef.current = options?.reason ?? 'user'
      dispatch(action)
    }
    return {
      navigation: view.navigation,
      projection: view.projection,
      getCamera: () => cameraRef.current,
      setCamera: (camera, o) => run({ type: 'set', camera }, o),
      zoomBy: (steps, o) => run({ type: 'zoomBy', steps }, o),
      rotateBy: (deg, o) => run({ type: 'rotateBy', deg }, o),
      pitchBy: (deg, o) => run({ type: 'pitchBy', deg }, o),
      // 画面の px を地面の単位へ（1 段 = 100px を 1 単位として扱う）
      panBy: (dx, dy, o) =>
        run({ type: 'panBy', dx: dx / 100, dy: dy / 100 }, o),
      resetNorth: (o) => run({ type: 'resetNorth', topDown: o?.topDown }, o),
      resetView: (o) => run({ type: 'reset' }, { reason: 'reset', ...o }),
      frame: (_ids, o) =>
        run(
          { type: 'set', camera: { center: [0, 0], zoom: initialHome.zoom } },
          { reason: 'frame', ...o }
        ),
      onMoveEnd: (listener) => {
        listeners.current.add(listener)
        return () => {
          listeners.current.delete(listener)
        }
      },
    }
    // 既定の視点と流儀は最初の値で固定する
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return { api, camera: state.camera, atHome: isAtHome(state) }
}

/** CSS 3D で視点を表す transform（真上 = 回転なし） */
export const cameraCssTransform = (camera: CameraState): string =>
  `rotateX(${camera.pitch}deg) rotateZ(${-camera.bearing}deg)`
