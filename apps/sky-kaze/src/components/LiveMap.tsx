/**
 * ライブマップ — 全ドライバーがリアルタイムで動く地図
 *
 * 修正: クロージャ問題(ref化)、flyTo、拠点popup、全6ドライバー表示
 */
import { Box, useTheme } from '@mui/material'
import maplibregl from 'maplibre-gl'
import { useEffect, useRef, useCallback, useState } from 'react'

import 'maplibre-gl/dist/maplibre-gl.css'

import { elevation } from '@/themes/elevation'
import { motionOf } from '@/themes/motion'

import { HUBS, HUB_TYPE_LABELS } from '~/data/logistics'
import { useShipments } from '~/data/shipmentStore'
import {
  useSimulation,
  DRIVER_STATUS_COLOR,
  type DriverPosition,
} from '~/data/simulation'
import { HUB_COLORS, LOGI_NAVY } from '~/theme/colors'
import { selectionChanged } from '~/utils/markerSelection'
import { isClosed } from '~/utils/shipment'

/** 車両の絵（24px 枠の横向きトラック）。一覧の VehicleTile と同じ形 */
const TRUCK_PATH =
  'M20 8h-3V4H3c-1.1 0-2 .9-2 2v11h2c0 1.66 1.34 3 3 3s3-1.34 3-3h6c0 1.66 1.34 3 3 3s3-1.34 3-3h2v-5l-3-4zM6 18.5c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5zm13.5-9l1.96 2.5H17V9.5h2.5zm-1.5 9c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5z'

type MapMode = 'light' | 'dark'

/** タイルの下に敷く地の色（それぞれのタイルの陸地に近い色） */
const MAP_GROUND: Record<MapMode, string> = {
  light: '#EEF1F4',
  dark: '#1A1F2B',
}

const rasterSource = (path: string) => ({
  type: 'raster' as const,
  tiles: ['a', 'b', 'c'].map(
    (sub) => `https://${sub}.basemaps.cartocdn.com/${path}/{z}/{x}/{y}@2x.png`
  ),
  tileSize: 256,
  attribution:
    '&copy; <a href="https://carto.com/">CARTO</a> &copy; <a href="https://www.openstreetmap.org/copyright">OSM</a>',
  maxzoom: 20,
})

export const LiveMap = () => {
  const mapContainer = useRef<HTMLDivElement>(null)
  const mapRef = useRef<maplibregl.Map | null>(null)
  const driverMarkersRef = useRef<Map<string, maplibregl.Marker>>(new Map())
  // 前回の positions を保持して差分検出に使う
  const prevPositionsRef = useRef<Map<string, DriverPosition>>(new Map())

  // refで最新値を参照（クロージャ問題修正）
  const selectedRef = useRef<string | null>(null)
  // 前回の選択。selectedRef は描画時に最新へ同期するので「前回」にはならない
  const prevSelectedIdRef = useRef<string | null>(null)
  const selectDriverRef = useRef(useSimulation.getState().selectDriver)
  // 画面の明暗に地図を合わせる。暗い画面に明るい地図は眩しい
  const mode: MapMode = useTheme().palette.mode
  const modeRef = useRef<MapMode>(mode)
  modeRef.current = mode
  // 地図を作り直した回数。マーカーは地図に属するので、作り直したら描き直す
  const [mapEpoch, setMapEpoch] = useState(0)

  const positions = useSimulation((s) => s.positions)
  const selectedDriverId = useSimulation((s) => s.selectedDriverId)
  const selectDriver = useSimulation((s) => s.selectDriver)

  // refを最新値に同期
  selectedRef.current = selectedDriverId
  selectDriverRef.current = selectDriver

  // ドライバー選択時のみflyTo（positions変更では発火しない）
  useEffect(() => {
    const map = mapRef.current
    if (!map || !selectedDriverId) return
    const dp = useSimulation
      .getState()
      .positions.find((p) => p.driverId === selectedDriverId)
    if (!dp) return
    map.flyTo({
      center: [dp.position.lng, dp.position.lat],
      zoom: 8,
      duration: 800,
    })
  }, [selectedDriverId])

  // 明暗の切替: 地の色とタイルの層を入れ替える
  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    const apply = () => {
      map.setPaintProperty('ground', 'background-color', MAP_GROUND[mode])
      for (const m of ['light', 'dark'] as const) {
        map.setLayoutProperty(
          `tiles-${m}`,
          'visibility',
          m === mode ? 'visible' : 'none'
        )
      }
    }
    // isStyleLoaded はタイルの読み込み中も false を返すので、層の有無で見る
    if (map.getLayer('ground')) apply()
    else map.once('style.load', apply)
  }, [mode, mapEpoch])

  // マップ初期化
  useEffect(() => {
    if (!mapContainer.current || mapRef.current) return

    const map = new maplibregl.Map({
      container: mapContainer.current,
      style: {
        version: 8,
        sources: {
          light: rasterSource('rastertiles/voyager'),
          dark: rasterSource('dark_all'),
        },
        layers: [
          // タイルが届かないときも、白一色ではなく地の色の上に路線と車両を出す
          {
            id: 'ground',
            type: 'background',
            paint: { 'background-color': MAP_GROUND[modeRef.current] },
          },
          // 使わない側は隠しておく（隠した層のタイルは取りに行かない）
          ...(['light', 'dark'] as const).map((mode) => ({
            id: `tiles-${mode}`,
            type: 'raster' as const,
            source: mode,
            layout: {
              visibility:
                mode === modeRef.current
                  ? ('visible' as const)
                  : ('none' as const),
            },
          })),
        ],
      },
      center: [136.9, 35.5],
      zoom: 7,
      pitch: 0,
      bearing: 0,
      antialias: true,
    })

    map.addControl(
      new maplibregl.NavigationControl({
        visualizePitch: true,
        showZoom: true,
        showCompass: true,
      }),
      'top-right'
    )

    map.on('style.load', () => {
      map.addSource('driver-routes', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      })
      map.addLayer({
        id: 'driver-routes-line',
        type: 'line',
        source: 'driver-routes',
        paint: {
          'line-color': ['get', 'color'],
          'line-width': 2.5,
          'line-opacity': 0.5,
          'line-dasharray': [4, 3],
        },
      })
    })

    // 拠点マーカー（固定 + クリックでpopup）
    HUBS.forEach((hub) => {
      // 拠点は「点 + 都市名」。丸の中に略号を詰めると読めない
      const color = HUB_COLORS[hub.type]
      const el = document.createElement('div')
      el.style.cssText = `
        display:flex;align-items:center;gap:5px;cursor:pointer;
        padding:2px 8px 2px 5px;border-radius:9999px;
        background:${LOGI_NAVY};color:#fff;
        border:1px solid rgba(255,255,255,0.24);
        font-size:12px;font-weight:700;line-height:18px;white-space:nowrap;
      `
      const dot = document.createElement('span')
      dot.style.cssText = `
        width:8px;height:8px;border-radius:50%;background:${color};flex-shrink:0;
      `
      el.append(dot, hub.city)
      el.setAttribute('role', 'button')
      el.setAttribute(
        'aria-label',
        `${hub.name}（${HUB_TYPE_LABELS[hub.type]}）`
      )

      // 拠点popup: 名前・タイプ・荷物数
      // 地図を開いた時点の台帳で数える（追加した荷物も含む）
      const shipmentsHere = useShipments
        .getState()
        .shipments.filter(
          (s) => s.currentHub === hub.code && !isClosed(s)
        ).length
      const popup = new maplibregl.Popup({
        offset: 16,
        closeButton: false,
        maxWidth: '220px',
      }).setHTML(`
        <div style="font-family:inherit;font-size:14px;line-height:1.5;color:#0F172A;">
          <div style="font-weight:700;margin-bottom:2px;">${hub.name}</div>
          <div style="color:#475569;font-size:13px;">${HUB_TYPE_LABELS[hub.type]}・${hub.city}</div>
          <div style="margin-top:4px;font-size:14px;">
            処理能力 <strong>${hub.capacity.toLocaleString()}</strong> t/日<br/>
            保管中の荷物 <strong>${shipmentsHere}</strong> 件
          </div>
        </div>
      `)

      new maplibregl.Marker({ element: el })
        .setLngLat([hub.longitude, hub.latitude])
        .setPopup(popup)
        .addTo(map)
    })

    // マップ空白クリックでドライバー選択解除
    map.on('click', () => {
      selectDriverRef.current(null)
    })

    mapRef.current = map
    setMapEpoch((n) => n + 1)
    return () => {
      map.remove()
      mapRef.current = null
      // 消えた地図のマーカーを覚えたままにすると、次の地図に車両が出ない
      driverMarkersRef.current.clear()
      prevPositionsRef.current.clear()
    }
  }, [])

  // ドライバーマーカーDOM生成（一度だけ・クロージャをrefで回避）
  const createDriverEl = useCallback((dp: DriverPosition) => {
    const color = DRIVER_STATUS_COLOR[dp.status] ?? '#64748B'
    const el = document.createElement('div')
    el.style.cssText = `width:44px;height:44px;cursor:pointer;position:relative;`

    // パルスリングのCSSアニメーション（インシデント用）
    const pulseStyle = document.createElement('style')
    pulseStyle.textContent = `
      @keyframes incident-pulse-ring {
        0% { r: 16; opacity: 0.6; }
        100% { r: 22; opacity: 0; }
      }
    `
    el.appendChild(pulseStyle)

    // 車両は横向きの絵のまま回さない（逆さのトラックは読めない）。
    // 進む向きは縁の外の矢じりだけを回して示す
    el.innerHTML += `
      <svg viewBox="0 0 44 44" width="44" height="44" class="driver-svg">
        <!-- インシデント時のパルスリング -->
        <circle class="pulse-ring" cx="22" cy="22" r="16"
          fill="none" stroke="#EF4444" stroke-width="2"
          style="display:none;animation:incident-pulse-ring 1.2s ease-out infinite;" />
        <g class="driver-heading" style="display:none;transform-origin:22px 22px;
          transition:${motionOf(['transform'], 'macro', 'enter')};">
          <path class="driver-heading-tip" d="M22 1 L27 8 L17 8 Z" fill="${color}"/>
        </g>
        <circle class="driver-circle" cx="22" cy="22" r="14"
          fill="${LOGI_NAVY}" stroke="${color}" stroke-width="2.5" opacity="0.95"/>
        <g class="driver-icon" transform="translate(13, 13) scale(0.75)">
          <path fill="${color}" d="${TRUCK_PATH}"/>
        </g>
      </svg>
      <div class="driver-label" style="
        position:absolute;bottom:-12px;left:50%;transform:translateX(-50%);
        background:${LOGI_NAVY};color:#fff;font-size:12px;font-weight:700;
        font-family:'JetBrains Mono',monospace;padding:1px 5px;border-radius:3px;
        white-space:nowrap;border:1px solid ${color};pointer-events:none;
      ">${dp.name.split(' ')[0]}</div>
    `
    el.addEventListener('click', (e) => {
      e.stopPropagation()
      const cur = selectedRef.current
      selectDriverRef.current(cur === dp.driverId ? null : dp.driverId)
    })
    return el
  }, [])

  // マーカー・ルート更新（差分検出で変更があったドライバーのみDOM操作）
  useEffect(() => {
    const map = mapRef.current
    if (!map) return

    const existing = driverMarkersRef.current
    const prevMap = prevPositionsRef.current

    positions.forEach((dp) => {
      const prev = prevMap.get(dp.driverId)
      let marker = existing.get(dp.driverId)
      const isSelected = dp.driverId === selectedDriverId

      if (!marker) {
        // 新規マーカー作成
        const el = createDriverEl(dp)
        marker = new maplibregl.Marker({ element: el })
          .setLngLat([dp.position.lng, dp.position.lat])
          .addTo(map)
        existing.set(dp.driverId, marker)
      } else {
        // 位置が変わったドライバーだけ setLngLat
        const posChanged =
          !prev ||
          prev.position.lat !== dp.position.lat ||
          prev.position.lng !== dp.position.lng
        if (posChanged) {
          marker.setLngLat([dp.position.lng, dp.position.lat])
        }

        // ステータス/選択が変わった場合だけ SVG 色更新
        const statusChanged = !prev || prev.status !== dp.status
        const selChanged = selectionChanged(
          dp.driverId,
          selectedDriverId,
          prevSelectedIdRef.current
        )

        if (statusChanged || selChanged) {
          const color = DRIVER_STATUS_COLOR[dp.status] ?? '#64748B'
          const el = marker.getElement()
          const circle = el.querySelector('.driver-circle')
          const paths = el.querySelectorAll('.driver-icon path')
          const label = el.querySelector('.driver-label')
          const pulseRing = el.querySelector('.pulse-ring')
          if (circle) {
            circle.setAttribute('stroke', color)
            circle.setAttribute('stroke-width', isSelected ? '3.5' : '2.5')
            circle.setAttribute(
              'fill',
              dp.status === 'incident' ? '#1a0000' : LOGI_NAVY
            )
          }
          paths.forEach((p) => p.setAttribute('fill', color))
          el.querySelector('.driver-heading-tip')?.setAttribute('fill', color)
          if (label) {
            ;(label as HTMLElement).style.borderColor = color
          }
          // インシデント中: パルスリング表示
          if (pulseRing) {
            ;(pulseRing as HTMLElement).style.display =
              dp.status === 'incident' ? 'block' : 'none'
          }
        }

        // 走行中だけ、進む向きの矢じりを出して回す
        const heading = marker
          .getElement()
          .querySelector('.driver-heading') as SVGGElement | null
        if (heading) {
          const moving = dp.status === 'moving'
          heading.style.display = moving ? 'block' : 'none'
          if (moving && (!prev || prev.bearing !== dp.bearing)) {
            heading.style.transform = `rotate(${Math.round(dp.bearing)}deg)`
          }
        }
      }
    })

    // 次回比較用に現在の選択を保持
    prevSelectedIdRef.current = selectedDriverId

    // 次回比較用に現在の positions を保持
    const nextPrevMap = new Map<string, DriverPosition>()
    for (const dp of positions) {
      nextPrevMap.set(dp.driverId, dp)
    }
    prevPositionsRef.current = nextPrevMap

    // ルートライン更新（走行中のドライバーのみ）
    const source = map.getSource('driver-routes') as maplibregl.GeoJSONSource
    if (source) {
      const features = positions
        .filter((dp) => dp.route.length > 1 && dp.status === 'moving')
        .map((dp) => ({
          type: 'Feature' as const,
          properties: { color: DRIVER_STATUS_COLOR[dp.status] ?? '#64748B' },
          geometry: {
            type: 'LineString' as const,
            coordinates: dp.route.map((p) => [p.lng, p.lat]),
          },
        }))
      source.setData({ type: 'FeatureCollection', features })
    }
  }, [positions, selectedDriverId, createDriverEl, mapEpoch])

  return (
    <Box
      sx={{
        position: 'absolute',
        top: 0,
        left: 0,
        width: '100%',
        height: '100%',
        // タイルが届くまで（または届かないとき）も真っ白な面にしない
        bgcolor: 'background.default',
        // 拡大縮小はドライバーパネルの左へ逃がす（重ねると押せない）
        // 狭い画面はピンチで拡大縮小できる。ボタンは要対応リストと重なるので出さない
        '& .maplibregl-ctrl-top-right': {
          display: { xs: 'none', md: 'block' },
          top: 12,
          right: { xs: 12, md: 344 },
          margin: 0,
        },
        '& .maplibregl-ctrl-top-right .maplibregl-ctrl': { margin: 0 },
        // 地図の部品も画面の明暗に合わせる（既定は白地に黒の絵）
        '& .maplibregl-ctrl-group, & .maplibregl-ctrl.maplibregl-ctrl-attrib': {
          bgcolor: 'background.paper',
          color: 'text.secondary',
        },
        '& .maplibregl-ctrl-attrib a': { color: 'inherit' },
        '& .maplibregl-ctrl-group button + button': {
          borderTopColor: 'divider',
        },
        '& .maplibregl-ctrl-icon, & .maplibregl-ctrl-attrib-button': {
          filter: mode === 'dark' ? 'invert(1)' : 'none',
        },
        '& .maplibregl-popup-content': {
          borderRadius: '8px',
          padding: '10px 12px',
          boxShadow: (theme) => theme.shadows[elevation.overlay],
        },
      }}>
      <Box
        ref={mapContainer}
        aria-label='配送リアルタイムマップ'
        sx={{
          position: 'absolute',
          top: 0,
          left: 0,
          width: '100%',
          height: '100%',
        }}
      />
    </Box>
  )
}
