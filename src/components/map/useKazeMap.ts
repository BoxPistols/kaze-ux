/**
 * MapLibre の地図を DS の操作語彙で作る hook
 *
 * - maplibre-gl は動的 import（地図を開くまで初期チャンクに入れない）
 * - maxPitch 60、MapLibre 自身のキー操作は切る（SceneViewport が受け持つ）
 * - 埋め込みでは協調ジェスチャー（文言は messages.map.cooperative）
 * - 動きを減らす設定では移動を省く（createMapLibreViewApi が jumpTo にする）
 * - WebGL が無い・作れない・失われたときは status で知らせる（呼ぶ側は MapFallback を出す）
 */
import { useEffect, useRef, useState, type RefObject } from 'react'

import { useDsMessages } from '@/locale/DsLocaleProvider'
import { cssEasingFn } from '@/themes/spatialMath'
import { spatialCamera, spatialInertia } from '@/themes/spatialTokens'
import type { CameraState, SpatialItem } from '@/types/spatial'

import {
  createMapLibreViewApi,
  readMapCamera,
  type MapLibreViewApi,
} from './mapCameraApi'

import type * as MapLibre from 'maplibre-gl'

export type MapLibreModule = typeof MapLibre

/**
 * 地図の状態。
 * - loading: maplibre-gl を読み込み中
 * - ready: 描けている
 * - unsupported: WebGL の API が無い
 * - error: 地図を作れなかった（WebGL を作れないなど）
 * - lost: 描画の途中で WebGL が失われた
 */
export type KazeMapStatus =
  'loading' | 'ready' | 'unsupported' | 'error' | 'lost'

export interface UseKazeMapOptions {
  /** MapLibre の style（URL か style の値） */
  style: MapLibre.StyleSpecification | string
  /** 作るときの視点 */
  camera: CameraState
  /** ページに埋め込んでいるか。true なら協調ジェスチャーにする */
  embedded?: boolean
  /** 傾きと回転を許すか。平面だけの地図は false */
  pitchEnabled?: boolean
  /** 動きを減らすか */
  reducedMotion?: boolean
  /** frame で寄せる対象 */
  items?: readonly Pick<SpatialItem, 'id' | 'position'>[]
  /** 遠回りの回転を溶かして切り替えるとき */
  onCrossfade?: (durationMs: number) => void
  /** style を読み終えたとき（層を足す） */
  onStyleLoad?: (map: MapLibre.Map, lib: MapLibreModule) => void
}

export interface KazeMap {
  status: KazeMapStatus
  map: MapLibre.Map | null
  lib: MapLibreModule | null
  api: MapLibreViewApi | null
  /** いまの視点（座標の表示に使う） */
  camera: CameraState
}

/** WebGL の API があるか。context は作らない（作るのは MapLibre に任せる） */
export const hasWebGLApi = (): boolean =>
  typeof window !== 'undefined' &&
  (typeof window.WebGL2RenderingContext === 'function' ||
    typeof window.WebGLRenderingContext === 'function')

/** maplibre-gl を読み込む。CJS の default と ESM の名前付きの両方に対応する */
export const loadMapLibre = async (): Promise<MapLibreModule> => {
  const [mod] = await Promise.all([
    import('maplibre-gl'),
    import('maplibre-gl/dist/maplibre-gl.css'),
  ])
  const withDefault = mod as unknown as { default?: MapLibreModule }
  return withDefault.default ?? mod
}

/** 表示に使う桁へ丸める */
const roundCamera = (camera: CameraState): CameraState => ({
  pitch: Number(camera.pitch.toFixed(2)),
  bearing: Number(camera.bearing.toFixed(2)),
  zoom: Number(camera.zoom.toFixed(2)),
  center: [
    Number(camera.center[0].toFixed(4)),
    Number(camera.center[1].toFixed(4)),
  ],
})

export const useKazeMap = (
  containerRef: RefObject<HTMLElement | null>,
  options: UseKazeMapOptions
): KazeMap => {
  const messages = useDsMessages()
  const [status, setStatus] = useState<KazeMapStatus>(() =>
    hasWebGLApi() ? 'loading' : 'unsupported'
  )
  const [handle, setHandle] = useState<{
    map: MapLibre.Map
    lib: MapLibreModule
    api: MapLibreViewApi
  } | null>(null)
  const [camera, setCamera] = useState<CameraState>(() =>
    roundCamera(options.camera)
  )
  // 作った後に変わる値は ref で読む（effect の依存に入れると地図を作り直す）
  const optionsRef = useRef(options)
  optionsRef.current = options
  const messagesRef = useRef(messages)
  messagesRef.current = messages

  useEffect(() => {
    if (!hasWebGLApi()) return
    let alive = true
    let cleanup = () => {}
    loadMapLibre()
      .then((lib) => {
        const container = containerRef.current
        if (!alive || !container) return
        const o = optionsRef.current
        const m = messagesRef.current.map.cooperative
        const pitchEnabled = o.pitchEnabled ?? true
        let map: MapLibre.Map
        try {
          map = new lib.Map({
            container: container as HTMLElement,
            style: o.style,
            center: [o.camera.center[0], o.camera.center[1]],
            zoom: o.camera.zoom,
            pitch: pitchEnabled ? o.camera.pitch : 0,
            bearing: pitchEnabled ? o.camera.bearing : 0,
            minZoom: spatialCamera.zoom.min,
            maxZoom: spatialCamera.zoom.max,
            maxPitch: pitchEnabled ? spatialCamera.pitch.max : 0,
            // キー操作は SceneViewport が DS の割り当てで受ける
            keyboard: false,
            cooperativeGestures: o.embedded ?? true,
            pitchWithRotate: pitchEnabled,
            dragRotate: pitchEnabled,
            // パンの慣性は spatialInertia.pan を単一ソースにする（MapLibre の既定に頼らない）
            dragPan: {
              linearity: spatialInertia.pan.linearity,
              easing: cssEasingFn(spatialInertia.pan.easing),
              deceleration: spatialInertia.pan.deceleration,
              maxSpeed: spatialInertia.pan.maxSpeed,
            },
            locale: {
              'CooperativeGesturesHandler.WindowsHelpText': m.windows,
              'CooperativeGesturesHandler.MacHelpText': m.mac,
              'CooperativeGesturesHandler.MobileHelpText': m.mobile,
            },
          })
        } catch {
          setStatus('error')
          return
        }
        if (!pitchEnabled) map.touchZoomRotate?.disableRotation()
        // Tab の止まり先は SceneViewport の 1 つだけにする
        map.getCanvas?.()?.setAttribute('tabindex', '-1')

        const api = createMapLibreViewApi(map, {
          home: o.camera,
          pitchEnabled,
          reducedMotion: () => optionsRef.current.reducedMotion ?? false,
          items: () => optionsRef.current.items ?? [],
          onCrossfade: (ms) => optionsRef.current.onCrossfade?.(ms),
        })
        const onMove = () => setCamera(roundCamera(readMapCamera(map)))
        const onLost = () => setStatus('lost')
        const onRestored = () => setStatus('ready')
        const onStyle = () => optionsRef.current.onStyleLoad?.(map, lib)
        map.on('move', onMove)
        map.on('webglcontextlost', onLost)
        map.on('webglcontextrestored', onRestored)
        map.on('style.load', onStyle)

        setHandle({ map, lib, api })
        setStatus('ready')
        cleanup = () => {
          api.destroy()
          map.remove()
        }
      })
      .catch(() => {
        if (alive) setStatus('error')
      })
    return () => {
      alive = false
      cleanup()
      setHandle(null)
    }
    // 地図は 1 度だけ作る。視点や設定の変更は api で動かす
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // 視点が動いている途中で「動きを減らす」が有効になったら、その場で止める
  // （MapLibre は移動の開始時にしか設定を見ないため、進行中の移動は続いてしまう）
  const reduced = options.reducedMotion ?? false
  useEffect(() => {
    if (reduced) handle?.map.stop()
  }, [reduced, handle])

  return {
    status,
    map: handle?.map ?? null,
    lib: handle?.lib ?? null,
    api: handle?.api ?? null,
    camera,
  }
}
