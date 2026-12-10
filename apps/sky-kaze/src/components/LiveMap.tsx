/**
 * ライブマップ — 全ドライバーがリアルタイムで動く地図
 *
 * 修正: クロージャ問題(ref化)、flyTo、拠点popup、全6ドライバー表示
 */
import ViewInArIcon from '@mui/icons-material/ViewInAr'
import { Box, useMediaQuery, useTheme } from '@mui/material'
import maplibregl from 'maplibre-gl'
import { useEffect, useRef, useCallback, useState } from 'react'

import 'maplibre-gl/dist/maplibre-gl.css'

import { IconButton } from '@/components/ui/icon-button'
import { elevation } from '@/themes/elevation'
import { motionOf } from '@/themes/motion'

import { HUBS, HUB_TYPE_LABELS } from '~/data/logistics'
import { useShipments } from '~/data/shipmentStore'
import {
  useSimulation,
  DRIVER_STATUS_COLOR,
  type DriverPosition,
} from '~/data/simulation'
import {
  HUB_COLORS,
  LOGI_NAVY,
  MARKER_DIVIDER,
  MARKER_EDGE,
  MARKER_SHADOW,
} from '~/theme/colors'
import { hubColumnHeight, hubColumnRing, hubLoads } from '~/utils/hubColumns'
import { selectionChanged } from '~/utils/markerSelection'
import { MONITOR_LAYER, floatingPanelSx } from '~/utils/panelStyles'
import { splitRoute } from '~/utils/route'
import { isClosed } from '~/utils/shipment'

/** 車両の絵（24px 枠の横向きトラック）。一覧の VehicleTile と同じ形 */
const TRUCK_PATH =
  'M20 8h-3V4H3c-1.1 0-2 .9-2 2v11h2c0 1.66 1.34 3 3 3s3-1.34 3-3h6c0 1.66 1.34 3 3 3s3-1.34 3-3h2v-5l-3-4zM6 18.5c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5zm13.5-9l1.96 2.5H17V9.5h2.5zm-1.5 9c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5z'

/** 立体表示のときの見下ろす角度と向き。真上からより、手前と奥の差が出る */
const TILT = { pitch: 55, bearing: -12 } as const

/** 拠点の柱が立ち上がる（沈む）のにかける時間 */
const COLUMN_RISE_MS = 700

/** 同じ拠点に止まっている車両どうしの間隔（px）。マーカーの幅 44px より少し狭い */
const PARKED_GAP = 40

/** 選んだ車両へ寄る動きが終わるまで、追従を始めない */
const FOLLOW_DELAY_MS = 900

/**
 * 残りの経路の破線を、進む向きへ流すための並び。
 * 1 コマずつ破線の始まりをずらす（MapLibre は破線の位相を直接は動かせない）
 */
const DASH_FRAMES: number[][] = [
  [0, 4, 3],
  [0.5, 4, 2.5],
  [1, 4, 2],
  [1.5, 4, 1.5],
  [2, 4, 1],
  [2.5, 4, 0.5],
  [3, 4, 0],
  [0, 0.5, 3, 3.5],
  [0, 1, 3, 3],
  [0, 1.5, 3, 2.5],
  [0, 2, 3, 2],
  [0, 2.5, 3, 1.5],
  [0, 3, 3, 1],
  [0, 3.5, 3, 0.5],
]
const DASH_FRAME_MS = 60

const EMPTY_COLLECTION = { type: 'FeatureCollection' as const, features: [] }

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

  // 立体表示（見下ろす角度を付ける）。既定は真上から
  const [tilted, setTilted] = useState(false)
  const tiltedRef = useRef(tilted)
  tiltedRef.current = tilted
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)')
  // 選んだ車両をカメラが追うか。手で地図を動かしたら追うのをやめる
  const followRef = useRef(false)
  const selectedAtRef = useRef(0)

  // 拠点の柱がいまどこまで立ち上がっているか（0〜1）
  const columnScaleRef = useRef(0)
  // 拠点の名札に添える件数の表示先（拠点コード → 要素）
  const hubCountElsRef = useRef<Map<string, HTMLSpanElement>>(new Map())
  const shipments = useShipments((s) => s.shipments)

  const positions = useSimulation((s) => s.positions)
  const isPlaying = useSimulation((s) => s.isPlaying)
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
    followRef.current = true
    selectedAtRef.current = Date.now()
    map.flyTo({
      center: [dp.position.lng, dp.position.lat],
      zoom: 8,
      duration: 800,
    })
    // 地図を作り直したあと（別の画面から戻ったとき）も、選択中の車両へ寄り直す
  }, [selectedDriverId, mapEpoch])

  // 立体表示の切替: 角度と向きをなめらかに変える
  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    map.easeTo({
      pitch: tilted ? TILT.pitch : 0,
      bearing: tilted ? TILT.bearing : 0,
      duration: reducedMotion ? 0 : 900,
    })
  }, [tilted, reducedMotion, mapEpoch])

  // 立体表示のとき、拠点に保管中の荷物の数を柱の高さで示す。
  // 真上からでは高さが見えないので、角度を付けたときだけ立ち上げる
  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    const loads = hubLoads(shipments)
    // 高さだけに頼らず、名札にも件数を出す（真上からの表示でも読める）
    hubCountElsRef.current.forEach((el, code) => {
      const count = loads.get(code) ?? 0
      el.textContent = count > 0 ? `${count}件` : ''
      el.style.display = count > 0 ? 'inline' : 'none'
    })
    const draw = (scale: number) => {
      const source = map.getSource('hub-columns') as
        maplibregl.GeoJSONSource | undefined
      if (!source) return
      source.setData({
        type: 'FeatureCollection',
        features: HUBS.map((hub) => ({
          type: 'Feature' as const,
          properties: {
            color: HUB_COLORS[hub.type],
            height: hubColumnHeight(loads.get(hub.code) ?? 0) * scale,
          },
          geometry: {
            type: 'Polygon' as const,
            coordinates: [hubColumnRing(hub)],
          },
        })),
      })
    }

    const from = columnScaleRef.current
    const to = tilted ? 1 : 0
    let raf = 0
    const run = () => {
      if (from === to || reducedMotion) {
        columnScaleRef.current = to
        draw(to)
        return
      }
      const startedAt = performance.now()
      const step = (now: number) => {
        const t = Math.min(1, (now - startedAt) / COLUMN_RISE_MS)
        // 立ち上がりは鋭く、収まりは静かに
        const eased = 1 - (1 - t) ** 3
        const scale = from + (to - from) * eased
        columnScaleRef.current = scale
        draw(scale)
        if (t < 1) raf = requestAnimationFrame(step)
      }
      raf = requestAnimationFrame(step)
    }
    if (map.getSource('hub-columns')) run()
    else map.once('style.load', run)
    return () => cancelAnimationFrame(raf)
  }, [tilted, shipments, reducedMotion, mapEpoch])

  // 残りの経路を進む向きへ流す。止まっている間は流さない
  useEffect(() => {
    const map = mapRef.current
    if (!map || !isPlaying || reducedMotion) return
    let frame = 0
    const timer = window.setInterval(() => {
      if (!map.getLayer('routes-remaining-line')) return
      frame = (frame + 1) % DASH_FRAMES.length
      map.setPaintProperty(
        'routes-remaining-line',
        'line-dasharray',
        DASH_FRAMES[frame]
      )
    }, DASH_FRAME_MS)
    return () => window.clearInterval(timer)
  }, [isPlaying, reducedMotion, mapEpoch])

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
      for (const id of ['routes-traveled', 'routes-remaining']) {
        map.addSource(id, { type: 'geojson', data: EMPTY_COLLECTION })
      }
      // 拠点の柱。立体表示のときだけ高さを持つ
      map.addSource('hub-columns', {
        type: 'geojson',
        data: EMPTY_COLLECTION,
      })
      map.addLayer({
        id: 'hub-columns',
        type: 'fill-extrusion',
        source: 'hub-columns',
        paint: {
          'fill-extrusion-color': ['get', 'color'],
          'fill-extrusion-height': ['get', 'height'],
          'fill-extrusion-opacity': 0.82,
        },
      })
      // これから走る区間: 細い破線（進む向きへ流す）
      map.addLayer({
        id: 'routes-remaining-line',
        type: 'line',
        source: 'routes-remaining',
        layout: { 'line-cap': 'butt', 'line-join': 'round' },
        paint: {
          'line-color': ['get', 'color'],
          'line-width': 2.5,
          'line-opacity': 0.55,
          'line-dasharray': DASH_FRAMES[0],
        },
      })
      // 走った区間: にじみを下に敷いた実線。残りより手前に見える
      map.addLayer({
        id: 'routes-traveled-glow',
        type: 'line',
        source: 'routes-traveled',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': ['get', 'color'],
          'line-width': 10,
          'line-opacity': 0.22,
          'line-blur': 6,
        },
      })
      map.addLayer({
        id: 'routes-traveled-line',
        type: 'line',
        source: 'routes-traveled',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': ['get', 'color'],
          'line-width': 3.5,
          'line-opacity': 0.95,
        },
      })
    })

    // 手で地図を動かしたら、車両を追うのをやめる
    map.on('dragstart', () => {
      followRef.current = false
    })
    // 矢印キーでの移動も同じ。拡大縮小（ホイール）では追うのをやめない
    map.on('movestart', (e) => {
      if (e.originalEvent instanceof KeyboardEvent) followRef.current = false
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
        border:1px solid ${MARKER_EDGE};
        font-size:12px;font-weight:700;line-height:18px;white-space:nowrap;
      `
      const dot = document.createElement('span')
      dot.style.cssText = `
        width:8px;height:8px;border-radius:50%;background:${color};flex-shrink:0;
      `
      const count = document.createElement('span')
      count.style.cssText = `
        display:none;font-family:'JetBrains Mono',monospace;font-weight:400;
        padding-left:5px;border-left:1px solid ${MARKER_DIVIDER};
      `
      hubCountElsRef.current.set(hub.code, count)
      el.append(dot, hub.city, count)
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

      // 名札は地点の上に浮かせる。地点そのものには車両が重なるので、
      // 真上に置くと拠点名が車両の下に隠れる
      new maplibregl.Marker({ element: el, anchor: 'bottom', offset: [0, -24] })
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
      hubCountElsRef.current.clear()
    }
  }, [])

  // ドライバーマーカーDOM生成（一度だけ・クロージャをrefで回避）
  const createDriverEl = useCallback((dp: DriverPosition) => {
    const color = DRIVER_STATUS_COLOR[dp.status] ?? '#64748B'
    const el = document.createElement('div')
    // position は指定しない。MapLibre がマーカーを absolute で置くので、
    // relative で上書きすると後ろのマーカーが 1 つ分ずつ下へずれる
    el.style.cssText = `width:44px;height:44px;cursor:pointer;`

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
      <svg viewBox="0 0 44 44" width="44" height="44" class="driver-svg"
        style="filter:drop-shadow(0 3px 4px ${MARKER_SHADOW});">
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

    // 同じ拠点に止まっている車両は横に並べる。重ねると下の車両が見えない
    const parked = new Map<string, DriverPosition[]>()
    for (const dp of positions) {
      if (dp.status === 'moving') continue
      const key = `${dp.position.lat.toFixed(3)},${dp.position.lng.toFixed(3)}`
      parked.set(key, [...(parked.get(key) ?? []), dp])
    }
    for (const dp of positions) {
      existing.get(dp.driverId)?.setOffset([0, 0])
    }
    for (const group of parked.values()) {
      group.forEach((dp, i) => {
        existing
          .get(dp.driverId)
          ?.setOffset([(i - (group.length - 1) / 2) * PARKED_GAP, 0])
      })
    }

    // 次回比較用に現在の選択を保持
    prevSelectedIdRef.current = selectedDriverId

    // 次回比較用に現在の positions を保持
    const nextPrevMap = new Map<string, DriverPosition>()
    for (const dp of positions) {
      nextPrevMap.set(dp.driverId, dp)
    }
    prevPositionsRef.current = nextPrevMap

    // 経路の更新（走行中の車両だけ）。走った区間と残りを描き分ける
    const traveledSource = map.getSource('routes-traveled') as
      maplibregl.GeoJSONSource | undefined
    const remainingSource = map.getSource('routes-remaining') as
      maplibregl.GeoJSONSource | undefined
    if (traveledSource && remainingSource) {
      const moving = positions.filter(
        (dp) => dp.route.length > 1 && dp.status === 'moving'
      )
      const toFeatures = (part: 'traveled' | 'remaining') =>
        moving.map((dp) => ({
          type: 'Feature' as const,
          properties: { color: DRIVER_STATUS_COLOR[dp.status] ?? '#64748B' },
          geometry: {
            type: 'LineString' as const,
            coordinates: splitRoute(dp.route, dp.position, dp.routeProgress)[
              part
            ].map((p) => [p.lng, p.lat]),
          },
        }))
      traveledSource.setData({
        type: 'FeatureCollection',
        features: toFeatures('traveled'),
      })
      remainingSource.setData({
        type: 'FeatureCollection',
        features: toFeatures('remaining'),
      })
    }

    // 選んだ車両が走っている間、カメラが付いていく
    const followed = positions.find((dp) => dp.driverId === selectedDriverId)
    if (
      followed &&
      followRef.current &&
      followed.status === 'moving' &&
      Date.now() - selectedAtRef.current > FOLLOW_DELAY_MS
    ) {
      map.easeTo({
        center: [followed.position.lng, followed.position.lat],
        // 角度も一緒に指定する。省くと、立体表示へ切り替える途中の動きを
        // この更新が打ち切り、角度が中途半端なまま残る
        pitch: tiltedRef.current ? TILT.pitch : 0,
        bearing: tiltedRef.current ? TILT.bearing : 0,
        duration: 400,
        easing: (t) => t,
      })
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
      {/* 立体表示の切替。拡大縮小の下（狭い画面は再生バーの上）に置く */}
      <Box
        sx={{
          position: 'absolute',
          zIndex: MONITOR_LAYER.mapControl,
          top: { xs: 'auto', md: 108 },
          bottom: { xs: 136, md: 'auto' },
          right: { xs: 12, md: 344 },
          ...floatingPanelSx,
          borderRadius: 2,
        }}>
        <IconButton
          size='small'
          // 名前は変えず、押されているかどうかで状態を伝える
          tooltip='立体表示'
          aria-pressed={tilted}
          active={tilted}
          onClick={() => setTilted((v) => !v)}
          sx={{ color: tilted ? 'primary.main' : 'text.secondary' }}>
          <ViewInArIcon sx={{ fontSize: 20 }} />
        </IconButton>
      </Box>
    </Box>
  )
}
