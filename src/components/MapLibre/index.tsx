import { Box } from '@mui/material'
import { useEffect, useMemo, useRef } from 'react'

import { MapFallback } from '@/components/map/MapFallback'
import { useKazeMap } from '@/components/map/useKazeMap'
import {
  SceneViewport,
  ViewControls,
  useSpatialReducedMotion,
} from '@/components/spatial/core'
import { useDsMessages } from '@/locale/DsLocaleProvider'
import type { CameraState } from '@/types/spatial'

export interface MapLibreProps {
  latitude?: number
  longitude?: number
  zoom?: number
  /**
   * ページに埋め込んでいるか。埋め込みでは、修飾キーの無いホイールと
   * 1 本指をページのスクロールに譲る（協調ジェスチャー）
   */
  embedded?: boolean
  /** 地図の名前（読み上げ）。省略時は「地図」 */
  label?: string
}

/** MapLibre のデモのベクタースタイル（外部のタイル） */
const DEMO_STYLE = 'https://demotiles.maplibre.org/style.json'
/** 地図の最小の高さ（px）。これより低いと操作ボタンが入らない */
const MIN_HEIGHT = 240

/**
 * 平面の地図（MapLibre）。傾きと回転は持たず、拡大・縮小・移動だけを
 * DS の操作語彙（ViewControls・キー操作・協調ジェスチャー）で扱う。
 * WebGL が無いときは MapFallback を出す。
 */
export const MapLibre = ({
  latitude = 35.6814,
  longitude = 139.767,
  zoom = 9,
  embedded = true,
  label,
}: MapLibreProps) => {
  const messages = useDsMessages()
  const title = label ?? messages.spatial.roleDescription.map
  const reducedMotion = useSpatialReducedMotion()
  const containerRef = useRef<HTMLDivElement>(null)
  const home: CameraState = useMemo(
    () => ({ center: [longitude, latitude], zoom, pitch: 0, bearing: 0 }),
    [longitude, latitude, zoom]
  )
  const map = useKazeMap(containerRef, {
    style: DEMO_STYLE,
    camera: home,
    embedded,
    pitchEnabled: false,
    reducedMotion,
  })
  const { api } = map
  const ready = map.status === 'ready'

  useEffect(() => {
    api?.setHome(home)
  }, [api, home])

  // 視点の props が変わったら、地図を作り直さずにカメラだけ動かす
  const lastHome = useRef<CameraState | null>(null)
  useEffect(() => {
    if (!api) return
    const previous = lastHome.current
    lastHome.current = home
    if (previous === null || previous === home) return
    api.setCamera(home, { reason: 'program' })
  }, [api, home])

  const coords = messages.map.coords({
    lng: map.camera.center[0],
    lat: map.camera.center[1],
    zoom: map.camera.zoom,
    pitch: 0,
    bearing: 0,
  })

  return (
    <SceneViewport
      label={title}
      kind='map'
      navigation='map'
      api={api}
      embedded={embedded}
      count={0}
      onFrame={() => api?.resetView({ reason: 'frame' })}
      sx={{
        height: '100%',
        minHeight: MIN_HEIGHT,
        overflow: 'hidden',
        borderRadius: 1,
        // 協調ジェスチャーの案内は DS の GestureHint が出す
        '& .maplibregl-cooperative-gesture-screen': { display: 'none' },
      }}>
      {/* maplibre-gl.css は後から読まれ、.maplibregl-map の position: relative が
          inset を打ち消す（高さ 0 になり、canvas が既定の 300px で何も見えない）。
          幅と高さも明示して、どちらの position でも親を埋める */}
      <Box
        ref={containerRef}
        sx={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}
      />
      {!ready && (
        <MapFallback
          title={title}
          status={map.status === 'ready' ? 'loading' : map.status}
          center={[longitude, latitude]}
          zoom={zoom}
          sx={{ position: 'absolute', inset: 0 }}
        />
      )}
      <Box
        sx={{
          position: 'absolute',
          top: 8,
          right: 64,
          // 狭い幅でも左の縁からはみ出さない
          maxWidth: 'calc(100% - 72px)',
          zIndex: 1,
          px: 1,
          py: 0.5,
          borderRadius: 1,
          bgcolor: 'background.paper',
          color: 'text.primary',
          typography: 'caption',
          fontVariantNumeric: 'tabular-nums',
        }}>
        {coords}
      </Box>
      <ViewControls
        api={ready ? api : null}
        home={home}
        showRotate={false}
        showTilt={false}
        showCompass={false}
        sx={{ position: 'absolute', top: 8, right: 8, zIndex: 1 }}
      />
    </SceneViewport>
  )
}
