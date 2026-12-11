/**
 * ライブマップ — 全ドライバーがリアルタイムで動く地図
 *
 * 修正: クロージャ問題(ref化)、flyTo、拠点popup、全6ドライバー表示
 */
import ViewInArIcon from '@mui/icons-material/ViewInAr'
import ZoomOutMapIcon from '@mui/icons-material/ZoomOutMap'
import { Box, useMediaQuery, useTheme } from '@mui/material'
import maplibregl from 'maplibre-gl'
import { useEffect, useRef, useCallback, useState } from 'react'

import 'maplibre-gl/dist/maplibre-gl.css'

import {
  PLACE_MARKER_INSET,
  VEHICLE_LABEL_BOX,
  VEHICLE_MARKER_FOOTPRINT,
  addColumnLayer,
  addRouteLayers,
  createPlaceMarker,
  createVehicleMarker,
  declutter,
  routeLayerIds,
  startRouteFlow,
  type DeclutterBox,
  type PlaceMarker,
  type VehicleMarker,
  type VehicleMarkerState,
} from '@/components/map'
import { IconButton } from '@/components/ui/icon-button'
import { elevation } from '@/themes/elevation'
import {
  mapCamera,
  mapCameraOf,
  mapDuration,
  mapGround,
  mapMarker,
  mapMotion,
  mapZoom,
  type MapMode,
} from '@/themes/mapTokens'

import { HUBS, HUB_TYPE_LABELS, type Hub } from '~/data/logistics'
import { useShipments } from '~/data/shipmentStore'
import {
  useSimulation,
  DRIVER_STATUS_COLOR,
  type DriverPosition,
} from '~/data/simulation'
import {
  HUB_COLORS,
  MAP_MARKER_PALETTE,
  MARKER_NEUTRAL,
  POPUP_MUTED,
  POPUP_TEXT,
} from '~/theme/colors'
import { hubColumnHeight, hubColumnRing, hubLoads } from '~/utils/hubColumns'
import { fitPadding } from '~/utils/mapFit'
import { selectionChanged } from '~/utils/markerSelection'
import {
  MONITOR_LAYER,
  SHORT_LANDSCAPE_QUERY,
  floatingPanelSx,
} from '~/utils/panelStyles'
import { splitRoute } from '~/utils/route'
import { isClosed } from '~/utils/shipment'

/** 車両の絵（24px 枠の横向きトラック）。一覧の VehicleTile と同じ形 */
const TRUCK_PATH =
  'M20 8h-3V4H3c-1.1 0-2 .9-2 2v11h2c0 1.66 1.34 3 3 3s3-1.34 3-3h6c0 1.66 1.34 3 3 3s3-1.34 3-3h2v-5l-3-4zM6 18.5c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5zm13.5-9l1.96 2.5H17V9.5h2.5zm-1.5 9c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5z'

/** 選んだ車両へ寄る動きが終わるまで、追従を始めない */
const FOLLOW_DELAY_MS = mapMotion.focus + 100

/** 拠点の柱の層とデータ源の名前 */
const HUB_COLUMNS_ID = 'hub-columns'
/** 拠点 popup の文言 */
const POPUP_TEXTS = {
  capacity: '処理能力',
  capacityUnit: 't/日',
  stored: '保管中の荷物',
} as const
const ROUTE_IDS = routeLayerIds()
/** 拠点の名札を地点から浮かせる高さ */
const HUB_LABEL_LIFT = 24
/** 重なったときに残す順（大きいほど残す）。基幹の拠点ほど見失わせない */
const HUB_TYPE_RANK: Record<Hub['type'], number> = {
  center: 3,
  port: 2,
  warehouse: 1,
  depot: 0,
}
/** 種類の順を荷物の数より常に優先させるための重み */
const HUB_RANK_WEIGHT = 1_000_000
const FIT_ALL_LABEL = '全体を表示'
/** 全拠点が入る範囲（[西, 南], [東, 北]） */
const ALL_HUBS_BOUNDS: [[number, number], [number, number]] = [
  [
    Math.min(...HUBS.map((h) => h.longitude)),
    Math.min(...HUBS.map((h) => h.latitude)),
  ],
  [
    Math.max(...HUBS.map((h) => h.longitude)),
    Math.max(...HUBS.map((h) => h.latitude)),
  ],
]
/** 車両の名前が重なったときに残す順（大きいほど残す） */
const VEHICLE_RANK = { selected: 3, alert: 2, moving: 1, other: 0 }
/** 拠点の popup の重なり順。どの車両（順 + 1）よりも手前 */
const POPUP_Z = VEHICLE_RANK.selected + 2
/** 止まっている車両の位置と、横に並べたときのずれ（px） */
interface ParkedVehicle {
  lng: number
  lat: number
  offsetX: number
}
/** 名札と popup のすき間 */
const POPUP_GAP = 4
/** 件数の単位と、車両の読み上げ名の後ろに付ける語 */
const COUNT_UNIT = '件'
const VEHICLE_LABEL_SUFFIX = 'の車両'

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
  // マーカーの見た目を書き換える口（車両 ID → DS のマーカー）
  const driverViewsRef = useRef<Map<string, VehicleMarker>>(new Map())
  // 前回の positions を保持して差分検出に使う
  const prevPositionsRef = useRef<Map<string, DriverPosition>>(new Map())

  // refで最新値を参照（クロージャ問題修正）
  const selectedRef = useRef<string | null>(null)
  // 前回の選択。selectedRef は描画時に最新へ同期するので「前回」にはならない
  const prevSelectedIdRef = useRef<string | null>(null)
  const selectDriverRef = useRef(useSimulation.getState().selectDriver)
  // 画面の明暗に地図を合わせる。暗い画面に明るい地図は眩しい
  const theme = useTheme()
  const mode: MapMode = theme.palette.mode
  const modeRef = useRef<MapMode>(mode)
  modeRef.current = mode
  // 地図を作り直した回数。マーカーは地図に属するので、作り直したら描き直す
  const [mapEpoch, setMapEpoch] = useState(0)

  // 立体表示（見下ろす角度を付ける）。既定は真上から
  const [tilted, setTilted] = useState(false)
  const tiltedRef = useRef(tilted)
  tiltedRef.current = tilted
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)')
  // 動きの設定は ref で読む。effect の依存に入れると、設定を変えただけで
  // 視点を動かし直してしまう（手で動かした視点や、止めた追従が戻る）
  const reducedMotionRef = useRef(reducedMotion)
  reducedMotionRef.current = reducedMotion
  // 選んだ車両をカメラが追うか。手で地図を動かしたら追うのをやめる
  const followRef = useRef(false)
  const selectedAtRef = useRef(0)

  // 拠点の柱がいまどこまで立ち上がっているか（0〜1）
  const columnScaleRef = useRef(0)
  // 拠点の名札に添える件数の表示先（拠点コード → 要素）
  const hubMarkersRef = useRef<Map<string, PlaceMarker>>(new Map())
  // 重なる名札を畳むときに、荷物の多い拠点を残すための件数
  const hubLoadsRef = useRef<Map<string, number>>(new Map())
  // 止まっている車両の位置。名札はこれを避けて畳む
  const parkedRef = useRef<ParkedVehicle[]>([])
  const parkedKeyRef = useRef('')
  // 車両の名前が重なったとき、どれを残すか（大きいほど残す）
  const vehicleRankRef = useRef<Map<string, number>>(new Map())
  // 車両の名前の重なりを見直す。地図を作る effect の中で中身を入れる
  const relayoutVehiclesRef = useRef<() => void>(() => {})
  // 名札の重なりを見直す。地図を作る effect の中で中身を入れる
  const relayoutHubsRef = useRef<() => void>(() => {})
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
      zoom: mapZoom.focus,
      // 動きを減らす設定では、寄る動きを省いて結果の視点へ切り替える
      duration: mapDuration('focus', reducedMotionRef.current),
    })
    // 地図を作り直したあと（別の画面から戻ったとき）も、選択中の車両へ寄り直す
  }, [selectedDriverId, mapEpoch])

  // 視点が動いている途中で「動きを減らす」が有効になったら、その場で止める
  // （MapLibre は移動の開始時にしか設定を見ないため、進行中の移動は続いてしまう）
  useEffect(() => {
    if (reducedMotion) mapRef.current?.stop()
  }, [reducedMotion])

  // 立体表示の切替: 角度と向きをなめらかに変える
  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    map.easeTo({
      ...mapCameraOf(tilted),
      duration: mapDuration('tilt', reducedMotion),
    })
  }, [tilted, reducedMotion, mapEpoch])

  // 立体表示のとき、拠点に保管中の荷物の数を柱の高さで示す。
  // 真上からでは高さが見えないので、角度を付けたときだけ立ち上げる
  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    const loads = hubLoads(shipments)
    // 高さだけに頼らず、名札にも件数を出す（真上からの表示でも読める）
    hubMarkersRef.current.forEach((marker, code) => {
      const count = loads.get(code) ?? 0
      marker.setCount(count > 0 ? `${count}${COUNT_UNIT}` : '')
    })
    // 数が変わると名札の幅と残す順が変わるので、重なりを見直す
    hubLoadsRef.current = loads
    relayoutHubsRef.current()
    const draw = (scale: number) => {
      const source = map.getSource(HUB_COLUMNS_ID) as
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
        const t = Math.min(1, (now - startedAt) / mapMotion.rise)
        // 立ち上がりは鋭く、収まりは静かに
        const eased = 1 - (1 - t) ** 3
        const scale = from + (to - from) * eased
        columnScaleRef.current = scale
        draw(scale)
        if (t < 1) raf = requestAnimationFrame(step)
      }
      raf = requestAnimationFrame(step)
    }
    if (map.getSource(HUB_COLUMNS_ID)) run()
    else map.once('style.load', run)
    return () => cancelAnimationFrame(raf)
  }, [tilted, shipments, reducedMotion, mapEpoch])

  // 残りの経路を進む向きへ流す。止まっている間は流さない
  useEffect(() => {
    const map = mapRef.current
    if (!map || !isPlaying || reducedMotion) return
    return startRouteFlow(map)
  }, [isPlaying, reducedMotion, mapEpoch])

  // 明暗の切替: 地の色とタイルの層を入れ替える
  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    const apply = () => {
      map.setPaintProperty('ground', 'background-color', mapGround[mode])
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
            paint: { 'background-color': mapGround[modeRef.current] },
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
      zoom: mapZoom.region,
      minZoom: mapZoom.min,
      ...mapCamera.flat,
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
      // 拠点の柱（立体表示のときだけ高さを持つ）を下に、経路をその上に描く
      addColumnLayer(map, HUB_COLUMNS_ID)
      addRouteLayers(map)
    })

    // 手で地図を動かしたら、車両を追うのをやめる
    map.on('dragstart', () => {
      followRef.current = false
    })
    // 矢印キーでの移動も同じ。拡大縮小（ホイール）では追うのをやめない
    map.on('movestart', (e) => {
      if (e.originalEvent instanceof KeyboardEvent) followRef.current = false
    })

    // 近い拠点の名札が重なったら、優先度の低い方を点だけに畳む
    const relayoutHubs = () => {
      const collapsed = declutter(
        HUBS.map((hub) => {
          const at = map.project([hub.longitude, hub.latitude])
          return {
            id: hub.code,
            x: at.x,
            y: at.y - HUB_LABEL_LIFT - mapMarker.placeHeight / 2,
            width: hubMarkersRef.current.get(hub.code)?.fullWidth() ?? 0,
            height: mapMarker.placeHeight,
            priority:
              HUB_TYPE_RANK[hub.type] * HUB_RANK_WEIGHT +
              (hubLoadsRef.current.get(hub.code) ?? 0),
          }
        }),
        mapMarker.declutterGap,
        // 止まっている車両に名札をかぶせない。走行中の車両は相手にしない:
        // 通るたびに名札が開閉して、かえって読みにくくなるので
        parkedRef.current.map((v) => {
          const at = map.project([v.lng, v.lat])
          return {
            x: at.x + v.offsetX,
            y: at.y + VEHICLE_MARKER_FOOTPRINT.offsetY,
            width: VEHICLE_MARKER_FOOTPRINT.width,
            height: VEHICLE_MARKER_FOOTPRINT.height,
          }
        })
      )
      hubMarkersRef.current.forEach((marker, code) => {
        marker.setCompact(collapsed.has(code))
      })
    }
    relayoutHubsRef.current = relayoutHubs
    // 車両が集まって名前が重なったら、優先度の低い方の名前を隠して丸だけにする
    const relayoutVehicles = () => {
      const boxes: DeclutterBox[] = []
      driverMarkersRef.current.forEach((marker, id) => {
        const at = map.project(marker.getLngLat())
        boxes.push({
          id,
          x: at.x + marker.getOffset().x,
          y: at.y + VEHICLE_LABEL_BOX.offsetY,
          width: driverViewsRef.current.get(id)?.labelWidth() ?? 0,
          height: VEHICLE_LABEL_BOX.height,
          priority: vehicleRankRef.current.get(id) ?? 0,
        })
      })
      const collapsed = declutter(boxes)
      driverViewsRef.current.forEach((view, id) => {
        view.setCompact(collapsed.has(id))
      })
    }
    relayoutVehiclesRef.current = relayoutVehicles
    // 動かしている間は 1 コマに 1 回だけ見直す
    let relayoutFrame = 0
    const scheduleRelayout = () => {
      if (relayoutFrame) return
      relayoutFrame = requestAnimationFrame(() => {
        relayoutFrame = 0
        relayoutHubs()
        relayoutVehicles()
      })
    }
    map.on('move', scheduleRelayout)

    // 拠点マーカー（固定 + クリックでpopup）
    HUBS.forEach((hub) => {
      const place = createPlaceMarker({
        label: hub.city,
        color: HUB_COLORS[hub.type],
        ariaLabel: `${hub.name}（${HUB_TYPE_LABELS[hub.type]}）`,
        palette: MAP_MARKER_PALETTE,
      })
      hubMarkersRef.current.set(hub.code, place)
      const el = place.element

      // 拠点popup: 名前・タイプ・荷物数
      // 件数は開くたびに台帳から数え直す（地図を作った時点の数を出し続けない）
      const countHere = () =>
        useShipments
          .getState()
          .shipments.filter((s) => s.currentHub === hub.code && !isClosed(s))
          .length
      // popup は DOM で組む（拠点の値を HTML として解釈させない）
      const line = (text: string, css: string) => {
        const node = document.createElement('div')
        node.style.cssText = css
        node.textContent = text
        return node
      }
      const strong = (text: string) => {
        const node = document.createElement('strong')
        node.textContent = text
        return node
      }
      const countEl = strong(String(countHere()))
      const facts = line('', 'margin-top:4px;font-size:14px;')
      facts.append(
        `${POPUP_TEXTS.capacity} `,
        strong(hub.capacity.toLocaleString()),
        ` ${POPUP_TEXTS.capacityUnit}`,
        document.createElement('br'),
        `${POPUP_TEXTS.stored} `,
        countEl,
        ` ${COUNT_UNIT}`
      )
      const body = line(
        '',
        `font-family:inherit;font-size:14px;line-height:1.5;color:${POPUP_TEXT};`
      )
      body.append(
        line(hub.name, 'font-weight:700;margin-bottom:2px;'),
        line(
          `${HUB_TYPE_LABELS[hub.type]}・${hub.city}`,
          `color:${POPUP_MUTED};font-size:13px;`
        ),
        facts
      )
      const popup = new maplibregl.Popup({
        // 名札の上に出す（名札に重ねると、どの拠点の説明か分からなくなる）
        offset: HUB_LABEL_LIFT + mapMarker.placeHeight + POPUP_GAP,
        closeButton: false,
        maxWidth: '220px',
      }).setDOMContent(body)
      popup.on('open', () => {
        countEl.textContent = String(countHere())
      })

      // 名札は地点の上に浮かせる。地点そのものには車両が重なるので、
      // 真上に置くと拠点名が車両の下に隠れる
      // 押せる領域は名札より下へはみ出すので、その分だけ戻す
      new maplibregl.Marker({
        element: el,
        anchor: 'bottom',
        offset: [0, PLACE_MARKER_INSET - HUB_LABEL_LIFT],
      })
        .setLngLat([hub.longitude, hub.latitude])
        .setPopup(popup)
        .addTo(map)
      // MapLibre が置くときに読み上げ名を上書きするので付け直す
      place.restoreLabel()
    })

    relayoutHubs()

    // マップ空白クリックでドライバー選択解除
    map.on('click', () => {
      selectDriverRef.current(null)
    })

    mapRef.current = map
    setMapEpoch((n) => n + 1)
    return () => {
      cancelAnimationFrame(relayoutFrame)
      relayoutHubsRef.current = () => {}
      relayoutVehiclesRef.current = () => {}
      map.remove()
      mapRef.current = null
      // 消えた地図のマーカーを覚えたままにすると、次の地図に車両が出ない
      driverMarkersRef.current.clear()
      prevPositionsRef.current.clear()
      driverViewsRef.current.clear()
      hubMarkersRef.current.clear()
    }
  }, [])

  // 車両のいまの見た目（色・選択・異常・進む向き）
  const driverState = useCallback(
    (dp: DriverPosition, selected: boolean): VehicleMarkerState => ({
      color: DRIVER_STATUS_COLOR[dp.status] ?? MARKER_NEUTRAL,
      selected,
      alert: dp.status === 'incident',
      heading: dp.status === 'moving' ? dp.bearing : null,
    }),
    []
  )

  // 全拠点が入るところまで引く。車両を追っていたら、追うのをやめる
  const fitAll = useCallback(() => {
    const map = mapRef.current
    if (!map) return
    followRef.current = false
    const { clientWidth, clientHeight } = map.getContainer()
    map.fitBounds(ALL_HUBS_BOUNDS, {
      padding: fitPadding({
        width: clientWidth,
        height: clientHeight,
        wideFrom: theme.breakpoints.values.md,
        shortLandscape: window.matchMedia(SHORT_LANDSCAPE_QUERY).matches,
      }),
      duration: mapDuration('focus', reducedMotionRef.current),
    })
  }, [theme])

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
        const view = createVehicleMarker({
          label: dp.name.split(' ')[0],
          ariaLabel: `${dp.name}${VEHICLE_LABEL_SUFFIX}`,
          iconPath: TRUCK_PATH,
          palette: MAP_MARKER_PALETTE,
          state: driverState(dp, isSelected),
          onActivate: () => {
            const cur = selectedRef.current
            selectDriverRef.current(cur === dp.driverId ? null : dp.driverId)
          },
        })
        driverViewsRef.current.set(dp.driverId, view)
        marker = new maplibregl.Marker({ element: view.element })
          .setLngLat([dp.position.lng, dp.position.lat])
          .addTo(map)
        view.restoreLabel()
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

        // 見た目に関わる値が変わったときだけ DOM を書き換える
        const selChanged = selectionChanged(
          dp.driverId,
          selectedDriverId,
          prevSelectedIdRef.current
        )
        const looksChanged =
          !prev || prev.status !== dp.status || prev.bearing !== dp.bearing
        if (looksChanged || selChanged) {
          driverViewsRef.current
            .get(dp.driverId)
            ?.update(driverState(dp, isSelected))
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
    const parkedNow: ParkedVehicle[] = []
    for (const group of parked.values()) {
      group.forEach((dp, i) => {
        const offsetX = (i - (group.length - 1) / 2) * mapMarker.stackGap
        existing.get(dp.driverId)?.setOffset([offsetX, 0])
        parkedNow.push({ lng: dp.position.lng, lat: dp.position.lat, offsetX })
      })
    }
    // 名前が重なったときに残す順: 選択中 > 異常 > 走行中 > それ以外
    vehicleRankRef.current = new Map(
      positions.map((dp) => [
        dp.driverId,
        dp.driverId === selectedDriverId
          ? VEHICLE_RANK.selected
          : dp.status === 'incident'
            ? VEHICLE_RANK.alert
            : dp.status === 'moving'
              ? VEHICLE_RANK.moving
              : VEHICLE_RANK.other,
      ])
    )
    // 丸が重なったときも同じ順で手前に出す（拠点の名札よりは常に手前）
    vehicleRankRef.current.forEach((rank, id) => {
      const el = driverViewsRef.current.get(id)?.element
      if (el) el.style.zIndex = String(rank + 1)
    })
    relayoutVehiclesRef.current()
    // 止まっている車両の並びが変わったときだけ、名札の重なりを見直す
    const parkedKey = parkedNow
      .map((v) => `${v.lng},${v.lat},${v.offsetX}`)
      .join('|')
    parkedRef.current = parkedNow
    if (parkedKey !== parkedKeyRef.current) {
      parkedKeyRef.current = parkedKey
      relayoutHubsRef.current()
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
    const traveledSource = map.getSource(ROUTE_IDS.traveledSource) as
      maplibregl.GeoJSONSource | undefined
    const remainingSource = map.getSource(ROUTE_IDS.remainingSource) as
      maplibregl.GeoJSONSource | undefined
    if (traveledSource && remainingSource) {
      const moving = positions.filter(
        (dp) => dp.route.length > 1 && dp.status === 'moving'
      )
      const toFeatures = (part: 'traveled' | 'remaining') =>
        moving.map((dp) => ({
          type: 'Feature' as const,
          properties: {
            color: DRIVER_STATUS_COLOR[dp.status] ?? MARKER_NEUTRAL,
          },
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
        ...mapCameraOf(tiltedRef.current),
        duration: mapMotion.follow,
        easing: (t) => t,
      })
    }
  }, [positions, selectedDriverId, driverState, mapEpoch])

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
        // 車両に重なり順を付けたので、popup はそれより手前に出す
        '& .maplibregl-popup': { zIndex: POPUP_Z },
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
      {/* 立体表示の切替と、全体を表示。拡大縮小の下（狭い画面は再生バーの上）に置く */}
      <Box
        sx={{
          position: 'absolute',
          zIndex: MONITOR_LAYER.mapControl,
          top: { xs: 'auto', md: 108 },
          bottom: { xs: 136, md: 'auto' },
          right: { xs: 12, md: 344 },
          ...floatingPanelSx,
          borderRadius: 2,
          display: 'flex',
          flexDirection: 'column',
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
        <IconButton
          size='small'
          tooltip={FIT_ALL_LABEL}
          onClick={fitAll}
          sx={{ color: 'text.secondary' }}>
          <ZoomOutMapIcon sx={{ fontSize: 20 }} />
        </IconButton>
      </Box>
    </Box>
  )
}
