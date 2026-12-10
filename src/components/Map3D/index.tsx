import { useTheme } from '@mui/material/styles'
import useMediaQuery from '@mui/material/useMediaQuery'
import maplibregl from 'maplibre-gl'
import { useEffect, useRef, useState } from 'react'

import { hookUseTheme } from '@/hooks/useTheme'
import { mapCamera, mapDuration } from '@/themes/mapTokens'
import 'maplibre-gl/dist/maplibre-gl.css'

interface Map3DProps {
  latitude?: number
  longitude?: number
  zoom?: number
  /** 見下ろす角度。既定は地図トークンの立体表示（mapCamera.tilted） */
  pitch?: number
  /** 向き。既定は地図トークンの立体表示（mapCamera.tilted） */
  bearing?: number
}

export const Map3D = ({
  latitude = 35.6809591,
  longitude = 139.7673068,
  zoom = 9,
  pitch = mapCamera.tilted.pitch,
  bearing = mapCamera.tilted.bearing,
}: Map3DProps) => {
  const mapContainer = useRef<HTMLDivElement>(null)
  const mapInstance = useRef<maplibregl.Map | null>(null)
  const [mapInfo, setMapInfo] = useState({
    lng: longitude,
    lat: latitude,
    zoom: zoom,
    pitch,
    bearing,
  })
  const { mode } = hookUseTheme()
  const theme = useTheme()
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)')
  // 動きの設定は ref で読む。effect の依存に入れると、設定を変えただけで
  // 視点を動かし直してしまう（手で動かした視点や、止めた追従が戻る）
  const reducedMotionRef = useRef(reducedMotion)
  reducedMotionRef.current = reducedMotion

  useEffect(() => {
    if (mapContainer.current && !mapInstance.current) {
      const map = new maplibregl.Map({
        container: mapContainer.current,
        style: {
          version: 8,
          sources: {
            osm: {
              type: 'raster',
              tiles: ['https://a.tile.openstreetmap.org/{z}/{x}/{y}.png'],
              tileSize: 256,
              attribution: '&copy; OpenStreetMap Contributors',
              maxzoom: 19,
            },
            terrainSource: {
              type: 'raster-dem',
              url: 'https://demotiles.maplibre.org/terrain-tiles/tiles.json',
              tileSize: 256,
            },
            hillshadeSource: {
              type: 'raster-dem',
              url: 'https://demotiles.maplibre.org/terrain-tiles/tiles.json',
              tileSize: 256,
            },
          },
          layers: [
            {
              id: 'osm',
              type: 'raster',
              source: 'osm',
            },
            {
              id: 'hills',
              type: 'hillshade',
              source: 'hillshadeSource',
              layout: { visibility: 'visible' },
              paint: { 'hillshade-shadow-color': '#473B24' },
            },
          ],
          terrain: {
            source: 'terrainSource',
            exaggeration: 1.5,
          },
        },
        center: [longitude, latitude],
        zoom: zoom,
        pitch,
        bearing,
        antialias: true,
      })

      map.addControl(
        new maplibregl.NavigationControl({
          visualizePitch: true,
          showZoom: true,
          showCompass: true,
        })
      )

      map.addControl(
        new maplibregl.TerrainControl({
          source: 'terrainSource',
          exaggeration: 1.5,
        })
      )

      map.on('style.load', () => {
        map.setTerrain({
          source: 'terrainSource',
          exaggeration: 1.5,
        })
      })

      map.on('move', () => {
        const center = map.getCenter()
        setMapInfo({
          lng: Number(center.lng.toFixed(4)),
          lat: Number(center.lat.toFixed(4)),
          zoom: Number(map.getZoom().toFixed(2)),
          pitch: Number(map.getPitch().toFixed(2)),
          bearing: Number(map.getBearing().toFixed(2)),
        })
      })

      // マウスでの回転を有効にする
      map.dragRotate.enable()

      mapInstance.current = map
    }

    return () => {
      if (mapInstance.current) {
        mapInstance.current.remove()
        mapInstance.current = null
      }
    }
    // 地図は 1 度だけ作る。視点の変更は下の effect が動かす
    // （ここに視点を並べると、変えるたびに地図ごと作り直してタイルを読み直す）
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // 視点の変更は、地図を作り直さずにカメラだけ動かす
  useEffect(() => {
    const map = mapInstance.current
    if (!map) return
    map.easeTo({
      center: [longitude, latitude],
      zoom,
      pitch,
      bearing,
      duration: mapDuration('tilt', reducedMotionRef.current),
    })
  }, [latitude, longitude, zoom, pitch, bearing])

  // 視点が動いている途中で「動きを減らす」が有効になったら、その場で止める
  // （MapLibre は移動の開始時にしか設定を見ないため、進行中の移動は続いてしまう）
  useEffect(() => {
    if (reducedMotion) mapInstance.current?.stop()
  }, [reducedMotion])

  return (
    <div style={{ position: 'relative' }}>
      <div ref={mapContainer} className='absolute inset-0' />

      <div
        className={`
          absolute top-4 right-16 p-2 text-sm z-10
          ${
            mode === 'dark'
              ? 'dark:bg-gray-700 dark:text-white dark:bg-opacity-70'
              : 'bg-white text-gray-700 bg-opacity-70'
          }
          transition-colors duration-200 opacity-80 rounded-md
        `}
        style={{
          backgroundColor: theme.palette.background.paper,
          color: theme.palette.text.primary,
        }}>
        Longitude: {mapInfo.lng} | Latitude: {mapInfo.lat} | Zoom:{' '}
        {mapInfo.zoom} | Pitch: {mapInfo.pitch} | Bearing: {mapInfo.bearing}
      </div>
    </div>
  )
}
