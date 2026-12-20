/**
 * ライブマップ — 全ドライバーがリアルタイムで動く地図
 *
 * 地図は DS の useKazeMap で作る（maplibre-gl は開いたときに読み込む）。
 * 視点の操作・キー操作・読み上げ・追従・平面と立体の切替は DS の空間の部品
 * （ViewControls / SceneViewport / ViewModeToggle / FollowChip /
 * OffscreenIndicator / SceneObjectList）にそろえ、ここでは
 * 物流の中身（拠点・車両・経路）だけを持つ。
 */
import ListAltIcon from '@mui/icons-material/ListAlt'
import { Box, useMediaQuery, useTheme } from '@mui/material'
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'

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
import {
  formatColumnValue,
  type MapColumnItem,
} from '@/components/map/mapColumns'
import { MapFallback } from '@/components/map/MapFallback'
import { useKazeMap } from '@/components/map/useKazeMap'
import { useMapColumns } from '@/components/map/useMapColumns'
import { FollowChip } from '@/components/spatial/core/FollowChip'
import { useFollowCamera } from '@/components/spatial/core/hooks/useFollowCamera'
import { useRenderTier } from '@/components/spatial/core/hooks/useRenderTier'
import { useSceneSelection } from '@/components/spatial/core/hooks/useSceneSelection'
import { useSpatialReducedMotion } from '@/components/spatial/core/hooks/useSpatialReducedMotion'
import { useViewModePreference } from '@/components/spatial/core/hooks/useViewModePreference'
import {
  OffscreenIndicator,
  type OffscreenTarget,
} from '@/components/spatial/core/OffscreenIndicator'
import { tierStatusKey } from '@/components/spatial/core/renderTier'
import { SceneObjectList } from '@/components/spatial/core/SceneObjectList'
import { SceneViewport } from '@/components/spatial/core/SceneViewport'
import {
  ViewControls,
  fitAllAction,
} from '@/components/spatial/core/ViewControls'
import { ViewModeToggle } from '@/components/spatial/core/ViewModeToggle'
import { IconButton } from '@/components/ui/icon-button'
import { useDsMessages } from '@/locale/DsLocaleProvider'
import { elevation } from '@/themes/elevation'
import {
  mapCameraOf,
  mapDuration,
  mapGround,
  mapMarker,
  mapMotion,
  mapZoom,
  type MapMode,
} from '@/themes/mapTokens'
import { spatialDuration } from '@/themes/spatialTokens'
import type { CameraState, SpatialItem, ViewMode } from '@/types/spatial'

import type * as MapLibre from 'maplibre-gl'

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
import { hubLoads } from '~/utils/hubColumns'
import { fitPadding } from '~/utils/mapFit'
import { selectionChanged } from '~/utils/markerSelection'
import {
  MONITOR_LAYER,
  SHORT_LANDSCAPE_QUERY,
  floatingPanelSx,
} from '~/utils/panelStyles'
import { splitRoute } from '~/utils/route'
import { isClosed } from '~/utils/shipment'
import { DRIVER_STATUS_META } from '~/utils/statusMeta'

/** 車両の絵（24px 枠の横向きトラック）。一覧の VehicleTile と同じ形 */
const TRUCK_PATH =
  'M20 8h-3V4H3c-1.1 0-2 .9-2 2v11h2c0 1.66 1.34 3 3 3s3-1.34 3-3h6c0 1.66 1.34 3 3 3s3-1.34 3-3h2v-5l-3-4zM6 18.5c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5zm13.5-9l1.96 2.5H17V9.5h2.5zm-1.5 9c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5z'

/** 選んだ車両へ寄る動きが終わるまで、追従を始めない */
const FOLLOW_DELAY_MS = mapMotion.focus + 100

/** 平面・立体の選択を保存する名前 */
const VIEW_ID = 'sky-kaze:monitor'
/** 地図の名前（読み上げと表の caption） */
const MAP_LABEL = '配送リアルタイムマップ'
/** 拠点の一覧（柱の高さと同じ情報を表で持つ） */
const HUB_LIST_TITLE = '拠点の保管件数'
const HUB_LIST_TOGGLE = '拠点の一覧'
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
/** 最初に開く位置（本州の中央） */
const START_CENTER: readonly [number, number] = [136.9, 35.5]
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
/** 拠点の一覧の幅と高さの上限（px） */
const HUB_LIST_WIDTH = 300
const HUB_LIST_MAX_HEIGHT = 280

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

/** 地図の style。明暗の両方のタイルを持ち、使わない側は隠す */
const buildStyle = (mode: MapMode): MapLibre.StyleSpecification => ({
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
      paint: { 'background-color': mapGround[mode] },
    },
    // 使わない側は隠しておく（隠した層のタイルは取りに行かない）
    ...(['light', 'dark'] as const).map((m) => ({
      id: `tiles-${m}`,
      type: 'raster' as const,
      source: m,
      layout: {
        visibility: m === mode ? ('visible' as const) : ('none' as const),
      },
    })),
  ],
})

/** 車両の短い名前（名札と追従の表示） */
const shortName = (dp: Pick<DriverPosition, 'name'>) => dp.name.split(' ')[0]

export const LiveMap = () => {
  const t = useDsMessages().spatial
  const containerRef = useRef<HTMLDivElement>(null)
  const driverMarkersRef = useRef<Map<string, MapLibre.Marker>>(new Map())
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
  const isWide = useMediaQuery(theme.breakpoints.up('md'))
  const reducedMotion = useSpatialReducedMotion()
  // 動きの設定は ref で読む。effect の依存に入れると、設定を変えただけで
  // 視点を動かし直してしまう（手で動かした視点や、止めた追従が戻る）
  const reducedMotionRef = useRef(reducedMotion)
  reducedMotionRef.current = reducedMotion

  // 平面・立体の選択（保存する）。幅が狭い画面では平面で描く
  const view = useViewModePreference(VIEW_ID, 'flat')
  const tier = useRenderTier()
  // 立体を選べない理由（強制カラー・利用者が切った）。WebGL の有無は
  // 地図そのものが描けるか（status）で分かるので、ここでは見ない
  const unavailableKey =
    tier.tier === 'off' &&
    tier.reason !== 'unsupported' &&
    tier.reason !== 'blocked'
      ? tierStatusKey(tier)
      : null
  const unavailableReason = unavailableKey ? t.status[unavailableKey] : null
  const spatial = view.mode === 'spatial' && !unavailableReason
  const [message, setMessage] = useState<string | null>(null)
  const setMode = (next: ViewMode) => {
    view.setMode(next)
    setMessage(t.announce.modeChanged(t.viewMode[next]))
  }

  // 拠点の名札に添える件数の表示先（拠点コード → 要素）
  const hubMarkersRef = useRef<Map<string, PlaceMarker>>(new Map())
  // popup を開くための MapLibre のマーカー（拠点コード → マーカー）
  const hubPinsRef = useRef<Map<string, MapLibre.Marker>>(new Map())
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
  // 画面外の印を見直す。地図を作る effect の中で中身を入れる
  const updateOffscreenRef = useRef<() => void>(() => {})
  const shipments = useShipments((s) => s.shipments)

  const positions = useSimulation((s) => s.positions)
  const positionsRef = useRef(positions)
  positionsRef.current = positions
  const isPlaying = useSimulation((s) => s.isPlaying)
  const selectedDriverId = useSimulation((s) => s.selectedDriverId)
  const selectDriver = useSimulation((s) => s.selectDriver)

  // refを最新値に同期
  selectedRef.current = selectedDriverId
  selectDriverRef.current = selectDriver

  // 拠点ごとの保管件数。柱の高さ・名札・一覧が同じ値を見る
  const loads = useMemo(() => hubLoads(shipments), [shipments])
  const hubItems = useMemo<MapColumnItem[]>(
    () =>
      HUBS.map((hub) => ({
        id: hub.code,
        label: hub.city,
        description: `${hub.name}（${HUB_TYPE_LABELS[hub.type]}）`,
        value: loads.get(hub.code) ?? 0,
        unit: COUNT_UNIT,
        position: [hub.longitude, hub.latitude],
        color: HUB_COLORS[hub.type],
      })),
    [loads]
  )
  // 車両（] と [ で巡回する対象）
  const vehicleItems = useMemo<SpatialItem[]>(
    () =>
      positions.map((dp) => ({
        id: dp.driverId,
        label: `${dp.name}${VEHICLE_LABEL_SUFFIX}`,
        description: DRIVER_STATUS_META[dp.status].label,
        position: [dp.position.lng, dp.position.lat],
      })),
    [positions]
  )
  const frameItems = useMemo(
    () => [...hubItems, ...vehicleItems],
    [hubItems, vehicleItems]
  )

  // 既定の視点（元に戻すの行き先）。平面・立体で角度が変わる
  const angles = mapCameraOf(spatial)
  const home: CameraState = useMemo(
    () => ({
      center: START_CENTER,
      zoom: mapZoom.region,
      pitch: angles.pitch,
      bearing: angles.bearing,
    }),
    [angles.pitch, angles.bearing]
  )
  // style は作るときに 1 度だけ読む（明暗の切替は層の表示で行う）
  const [style] = useState(() => buildStyle(mode))
  const kazeMap = useKazeMap(containerRef, {
    style,
    camera: home,
    // 監視は画面全体の地図。ホイールと 1 本指はそのまま地図が受ける
    embedded: false,
    reducedMotion,
    items: frameItems,
    // 遠回りの回転は、結果の視点へ溶かして切り替える
    onCrossfade: (ms) =>
      containerRef.current?.animate?.([{ opacity: 0 }, { opacity: 1 }], {
        duration: ms,
      }),
    onStyleLoad: (map) => {
      // 拠点の柱を下に、経路をその上に描く（柱の層は useMapColumns が使う）
      if (!map.getLayer(HUB_COLUMNS_ID)) addColumnLayer(map, HUB_COLUMNS_ID)
      addRouteLayers(map)
    },
  })
  const { api, lib } = kazeMap
  const map = kazeMap.map
  const ready = kazeMap.status === 'ready'

  // style と最初のタイルを読み終えたか。useMapColumns は渡された時点で
  // isStyleLoaded() を見て、偽なら 'style.load' を待つ。タイルの読み込み中は
  // style.load の後でも偽になるので、読み終えてから地図を渡す
  const [mapLoaded, setMapLoaded] = useState(false)
  useEffect(() => {
    if (!map) return
    const check = () => {
      if (!map.isStyleLoaded()) return
      setMapLoaded(true)
      map.off('load', check)
      map.off('idle', check)
    }
    map.on('load', check)
    map.on('idle', check)
    check()
    return () => {
      map.off('load', check)
      map.off('idle', check)
      setMapLoaded(false)
    }
  }, [map])

  useEffect(() => {
    api?.setHome(home)
  }, [api, home])

  // 選んだ車両を追う。手で地図を動かしたら追うのをやめる（DS の useFollowCamera）
  const followed = positions.find((dp) => dp.driverId === selectedDriverId)
  // 平面・立体を切り替えている間は追従の移動を止める。追従の移動が
  // 切替の途中の角度を拾い、角度が中途半端なまま残るのを防ぐ
  const [tilting, setTilting] = useState(false)
  const followTarget = useMemo(
    () =>
      followed && !tilting
        ? {
            id: followed.driverId,
            label: shortName(followed),
            position: [followed.position.lng, followed.position.lat] as const,
          }
        : null,
    [followed, tilting]
  )
  const follow = useFollowCamera({ api, target: followTarget, reducedMotion })
  const followStartRef = useRef(follow.start)
  followStartRef.current = follow.start
  const followStopRef = useRef(follow.stop)
  followStopRef.current = follow.stop

  // 平面・立体を切り替えたら、角度だけを動かす（寄り・位置は利用者のまま）
  const lastSpatial = useRef<boolean | null>(null)
  useEffect(() => {
    if (!api) return
    const previous = lastSpatial.current
    lastSpatial.current = spatial
    if (previous === null || previous === spatial) return
    setTilting(true)
    let done = false
    const finish = () => {
      if (done) return
      done = true
      unsubscribe()
      clearTimeout(timer)
      setTilting(false)
    }
    const unsubscribe = api.onMoveEnd((_camera, reason) => {
      if (reason === 'preset') finish()
    })
    // 動き終わりが届かなくても（途中で打ち切られたなど）追従を戻す
    const timer = setTimeout(
      finish,
      spatialDuration('tilt', reducedMotionRef.current) + 100
    )
    const next = mapCameraOf(spatial)
    api.setCamera(
      { pitch: next.pitch, bearing: next.bearing },
      { reason: 'preset' }
    )
    return finish
  }, [api, spatial])

  // ドライバーを選んだら寄り、寄り終わってから追い始める
  useEffect(() => {
    if (!api) return
    if (!selectedDriverId) {
      followStopRef.current()
      return
    }
    const dp = positionsRef.current.find((p) => p.driverId === selectedDriverId)
    if (!dp) return
    followStopRef.current()
    api.setCamera(
      { center: [dp.position.lng, dp.position.lat], zoom: mapZoom.focus },
      {
        durationMs: mapDuration('focus', reducedMotionRef.current),
        reason: 'frame',
      }
    )
    const timer = setTimeout(
      () => followStartRef.current(),
      reducedMotionRef.current ? 0 : FOLLOW_DELAY_MS
    )
    return () => clearTimeout(timer)
    // 地図を作り直したあと（別の画面から戻ったとき）も、選択中の車両へ寄り直す
  }, [api, selectedDriverId])

  // 拠点の柱（量 = 保管件数）。立体表示のときだけ立ち上げる
  useMapColumns({
    map: mapLoaded ? map : null,
    lib,
    items: hubItems,
    raised: spatial,
    reducedMotion,
    color: theme.palette.primary.main,
    labelPalette: {
      surface: theme.palette.background.paper,
      onSurface: theme.palette.text.primary,
      edge: theme.palette.divider,
    },
    id: HUB_COLUMNS_ID,
  })

  // 残りの経路を進む向きへ流す。止まっている間は流さない
  useEffect(() => {
    if (!map || !isPlaying || reducedMotion) return
    return startRouteFlow(map)
  }, [map, isPlaying, reducedMotion])

  // 明暗の切替: 地の色とタイルの層を入れ替える
  useEffect(() => {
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
    return () => {
      map.off('style.load', apply)
    }
  }, [map, mode])

  // 選んだ車両が画面の外へ出たら、縁に向きの印を出す
  const [offscreen, setOffscreen] = useState<{
    targets: OffscreenTarget[]
    width: number
    height: number
  }>({ targets: [], width: 0, height: 0 })

  // 拠点の名札・popup・重なりの見直し・画面外の印（地図ができたら 1 度だけ）
  useEffect(() => {
    if (!map || !lib) return
    const hubMarkers = hubMarkersRef.current
    const hubPins = hubPinsRef.current
    const driverMarkers = driverMarkersRef.current
    const driverViews = driverViewsRef.current

    // 近い拠点の名札が重なったら、優先度の低い方を点だけに畳む
    const relayoutHubs = () => {
      const collapsed = declutter(
        HUBS.map((hub) => {
          const at = map.project([hub.longitude, hub.latitude])
          return {
            id: hub.code,
            x: at.x,
            y: at.y - HUB_LABEL_LIFT - mapMarker.placeHeight / 2,
            width: hubMarkers.get(hub.code)?.fullWidth() ?? 0,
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
      hubMarkers.forEach((marker, code) => {
        marker.setCompact(collapsed.has(code))
      })
    }
    relayoutHubsRef.current = relayoutHubs
    // 車両が集まって名前が重なったら、優先度の低い方の名前を隠して丸だけにする
    const relayoutVehicles = () => {
      const boxes: DeclutterBox[] = []
      driverMarkers.forEach((marker, id) => {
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
    // 選んだ車両が地図の領域の外にあるか
    const updateOffscreen = () => {
      const id = selectedRef.current
      const dp = id
        ? positionsRef.current.find((p) => p.driverId === id)
        : undefined
      const container = map.getContainer()
      const width = container.clientWidth
      const height = container.clientHeight
      const at = dp ? map.project([dp.position.lng, dp.position.lat]) : null
      const outside =
        at !== null && (at.x < 0 || at.y < 0 || at.x > width || at.y > height)
      const targets: OffscreenTarget[] =
        dp && at && outside
          ? [
              {
                id: dp.driverId,
                label: t.follow.start(shortName(dp)),
                x: at.x,
                y: at.y,
              },
            ]
          : []
      // 中にあり続ける間は描き直さない
      setOffscreen((prev) =>
        prev.targets.length === 0 && targets.length === 0
          ? prev
          : { targets, width, height }
      )
    }
    updateOffscreenRef.current = updateOffscreen
    // 動かしている間は 1 コマに 1 回だけ見直す
    let relayoutFrame = 0
    const scheduleRelayout = () => {
      if (relayoutFrame) return
      relayoutFrame = requestAnimationFrame(() => {
        relayoutFrame = 0
        relayoutHubs()
        relayoutVehicles()
        updateOffscreen()
      })
    }
    map.on('move', scheduleRelayout)
    map.on('resize', scheduleRelayout)

    // 拠点マーカー（固定 + クリックでpopup）
    HUBS.forEach((hub) => {
      const place = createPlaceMarker({
        label: hub.city,
        color: HUB_COLORS[hub.type],
        ariaLabel: `${hub.name}（${HUB_TYPE_LABELS[hub.type]}）`,
        palette: MAP_MARKER_PALETTE,
      })
      hubMarkers.set(hub.code, place)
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
      const popup = new lib.Popup({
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
      const pin = new lib.Marker({
        element: el,
        anchor: 'bottom',
        offset: [0, PLACE_MARKER_INSET - HUB_LABEL_LIFT],
      })
        .setLngLat([hub.longitude, hub.latitude])
        .setPopup(popup)
        .addTo(map)
      hubPins.set(hub.code, pin)
      // MapLibre が置くときに読み上げ名を上書きするので付け直す
      place.restoreLabel()
    })

    relayoutHubs()

    // マップ空白クリックでドライバー選択解除
    const onClick = () => {
      selectDriverRef.current(null)
    }
    map.on('click', onClick)

    return () => {
      cancelAnimationFrame(relayoutFrame)
      map.off('move', scheduleRelayout)
      map.off('resize', scheduleRelayout)
      map.off('click', onClick)
      relayoutHubsRef.current = () => {}
      relayoutVehiclesRef.current = () => {}
      updateOffscreenRef.current = () => {}
      hubPins.forEach((pin) => pin.remove())
      driverMarkers.forEach((marker) => marker.remove())
      // 消えた地図のマーカーを覚えたままにすると、次の地図に車両が出ない
      driverMarkers.clear()
      prevPositionsRef.current = new Map()
      driverViews.clear()
      hubMarkers.clear()
      hubPins.clear()
    }
    // 文言（t）は地図を作り直す理由にしない
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, lib])

  // 名札に件数を出す（高さだけに頼らない。真上からの表示でも読める）
  useEffect(() => {
    if (!map) return
    hubMarkersRef.current.forEach((marker, code) => {
      const count = loads.get(code) ?? 0
      marker.setCount(count > 0 ? `${count}${COUNT_UNIT}` : '')
    })
    // 数が変わると名札の幅と残す順が変わるので、重なりを見直す
    hubLoadsRef.current = loads
    relayoutHubsRef.current()
  }, [map, lib, loads])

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

  // 全拠点が入るところまで引く。右のパネルと下の再生バーを避ける余白を取る
  const fitAll = useCallback(() => {
    if (!map) return
    followStopRef.current()
    const { clientWidth, clientHeight } = map.getContainer()
    map.fitBounds(
      ALL_HUBS_BOUNDS,
      {
        padding: fitPadding({
          width: clientWidth,
          height: clientHeight,
          wideFrom: theme.breakpoints.values.md,
          shortLandscape: window.matchMedia(SHORT_LANDSCAPE_QUERY).matches,
        }),
        duration: mapDuration('focus', reducedMotionRef.current),
      },
      // 追従と読み上げが「全体を表示」による移動だと分かるようにする
      { kazeReason: 'frame' }
    )
  }, [map, theme])

  // 動きの設定が変わったら、車両の輪の広がりと矢じりの回転も合わせる
  useEffect(() => {
    driverViewsRef.current.forEach((v) => v.setReducedMotion(reducedMotion))
  }, [reducedMotion])

  // マーカー・ルート更新（差分検出で変更があったドライバーのみDOM操作）
  useEffect(() => {
    if (!map || !lib) return

    const existing = driverMarkersRef.current
    const prevMap = prevPositionsRef.current

    positions.forEach((dp) => {
      const prev = prevMap.get(dp.driverId)
      let marker = existing.get(dp.driverId)
      const isSelected = dp.driverId === selectedDriverId

      if (!marker) {
        // 新規マーカー作成
        const view = createVehicleMarker({
          label: shortName(dp),
          ariaLabel: `${dp.name}${VEHICLE_LABEL_SUFFIX}`,
          iconPath: TRUCK_PATH,
          palette: MAP_MARKER_PALETTE,
          state: driverState(dp, isSelected),
          reducedMotion: reducedMotionRef.current,
          onActivate: () => {
            const cur = selectedRef.current
            selectDriverRef.current(cur === dp.driverId ? null : dp.driverId)
          },
        })
        driverViewsRef.current.set(dp.driverId, view)
        marker = new lib.Marker({ element: view.element })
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
    // 選んだ車両が画面の外へ出たかを見直す
    updateOffscreenRef.current()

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
      MapLibre.GeoJSONSource | undefined
    const remainingSource = map.getSource(ROUTE_IDS.remainingSource) as
      MapLibre.GeoJSONSource | undefined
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
  }, [map, lib, positions, selectedDriverId, driverState])

  // ] / [ で車両を巡回する（選択は運行の状態と同じ値）
  const selection = useSceneSelection({
    items: vehicleItems,
    selectedId: selectedDriverId,
    onSelect: selectDriver,
    bearing: kazeMap.camera.bearing,
  })
  // 選んだ対象を読み上げる（地図の上の丸は見えるが、読み上げには届かない）
  const selectedLabel = vehicleItems.find(
    (item) => item.id === selectedDriverId
  )?.label
  useEffect(() => {
    if (selectedLabel) setMessage(t.announce.selected(selectedLabel))
    // 文言（t）が変わっただけでは読み上げない
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedLabel])

  // 拠点の一覧（柱の高さと同じ情報）。開閉できる
  const [listOpen, setListOpen] = useState(false)
  const [selectedHub, setSelectedHub] = useState<string | null>(null)
  const listId = useId()
  const focusHub = (code: string) => {
    setSelectedHub(code)
    const hub = HUBS.find((h) => h.code === code)
    if (!api || !hub) return
    followStopRef.current()
    api.setCamera(
      { center: [hub.longitude, hub.latitude], zoom: mapZoom.focus },
      { reason: 'frame' }
    )
    const pin = hubPinsRef.current.get(code)
    if (pin && !pin.getPopup()?.isOpen()) pin.togglePopup()
  }

  const fitAction = { ...fitAllAction(api, t.controls.fitAll), onClick: fitAll }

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
        // 地図の部品も画面の明暗に合わせる（既定は白地に黒の絵）
        '& .maplibregl-ctrl.maplibregl-ctrl-attrib': {
          bgcolor: 'background.paper',
          color: 'text.secondary',
        },
        '& .maplibregl-ctrl-attrib a': { color: 'inherit' },
        '& .maplibregl-ctrl-attrib-button': {
          filter: mode === 'dark' ? 'invert(1)' : 'none',
        },
        // 柱の数値は拠点の名札（件数付き）と一覧が持つ。柱の名札は重ねない
        '& [data-column-id]': { display: 'none' },
        // 車両に重なり順を付けたので、popup はそれより手前に出す
        '& .maplibregl-popup': { zIndex: POPUP_Z },
        '& .maplibregl-popup-content': {
          borderRadius: '8px',
          padding: '10px 12px',
          boxShadow: (th) => th.shadows[elevation.overlay],
        },
      }}>
      <SceneViewport
        label={MAP_LABEL}
        kind='map'
        navigation='map'
        api={ready ? api : null}
        embedded={false}
        count={vehicleItems.length + hubItems.length}
        message={message}
        onNext={selection.next}
        onPrev={selection.prev}
        onSelect={() => {
          if (followTarget) follow.start()
        }}
        onFrame={fitAll}
        escape={{ clearSelection: selection.clear }}
        sx={{ position: 'absolute', inset: 0 }}>
        <Box sx={{ position: 'absolute', inset: 0 }}>
          {/* maplibre-gl.css は後から読まれ、.maplibregl-map の position: relative が
              inset を打ち消す（高さ 0 になり、canvas が既定の 300px で何も見えない）。
              幅と高さも明示して、どちらの position でも親を埋める */}
          <Box
            ref={containerRef}
            sx={{
              position: 'absolute',
              inset: 0,
              width: '100%',
              height: '100%',
            }}
          />
          {!ready && (
            <MapFallback
              title={MAP_LABEL}
              status={kazeMap.status === 'ready' ? 'loading' : kazeMap.status}
              center={START_CENTER}
              zoom={mapZoom.region}
              items={hubItems}
              selectedId={selectedHub}
              onSelect={focusHub}
              showList={false}
              sx={{ position: 'absolute', inset: 0 }}
            />
          )}
          <OffscreenIndicator
            targets={offscreen.targets}
            width={offscreen.width}
            height={offscreen.height}
            onActivate={() => follow.start()}
          />
        </Box>
      </SceneViewport>
      {/* 視点の操作。拡大縮小はドライバーパネルの左（狭い画面は再生バーの上）に置く */}
      <Box
        sx={{
          position: 'absolute',
          zIndex: MONITOR_LAYER.mapControl,
          top: { xs: 'auto', md: 12 },
          bottom: { xs: 136, md: 'auto' },
          right: { xs: 12, md: 344 },
          display: 'flex',
          // 狭い画面は下から積む（再生バーに近い側に操作を寄せる）
          flexDirection: { xs: 'column-reverse', md: 'column' },
          alignItems: 'flex-end',
          gap: 1,
          maxHeight: { xs: 'calc(100% - 148px)', md: 'calc(100% - 112px)' },
        }}>
        <ViewControls
          api={ready ? api : null}
          home={home}
          // 狭い画面では傾きのボタンを省く（立体の切替も平面に固定される）
          showTilt={isWide}
          extraActions={[fitAction]}
          sx={{ boxShadow: (th) => th.shadows[elevation.overlay] }}
        />
        <Box sx={{ ...floatingPanelSx, borderRadius: 2, display: 'flex' }}>
          <IconButton
            size='small'
            tooltip={HUB_LIST_TOGGLE}
            aria-label={HUB_LIST_TOGGLE}
            aria-expanded={listOpen}
            aria-controls={listOpen ? listId : undefined}
            active={listOpen}
            onClick={() => setListOpen((v) => !v)}
            sx={{ color: listOpen ? 'primary.main' : 'text.secondary' }}>
            <ListAltIcon sx={{ fontSize: 20 }} />
          </IconButton>
        </Box>
        {!view.narrow && (
          <Box sx={{ ...floatingPanelSx, borderRadius: 2, p: 0.5 }}>
            <ViewModeToggle
              value={spatial ? 'spatial' : 'flat'}
              modes={['flat', 'spatial']}
              onChange={setMode}
              unavailableReason={unavailableReason}
            />
          </Box>
        )}
        {followTarget && (
          <FollowChip
            label={followTarget.label}
            following={follow.following}
            onStart={follow.start}
            onStop={follow.stop}
            disabled={!ready}
          />
        )}
        {listOpen && (
          <Box
            id={listId}
            sx={{
              ...floatingPanelSx,
              width: HUB_LIST_WIDTH,
              maxWidth: 'calc(100vw - 24px)',
              minHeight: 0,
            }}>
            <SceneObjectList
              title={HUB_LIST_TITLE}
              items={hubItems}
              selectedId={selectedHub}
              onSelect={focusHub}
              formatValue={formatColumnValue}
              maxHeight={HUB_LIST_MAX_HEIGHT}
            />
          </Box>
        )}
      </Box>
    </Box>
  )
}
