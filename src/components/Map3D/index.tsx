import { Box, useTheme } from '@mui/material'
import { useEffect, useMemo, useRef, useState } from 'react'

import {
  columnStep,
  formatColumnValue,
  type MapColumnItem,
} from '@/components/map/mapColumns'
import { MapFallback } from '@/components/map/MapFallback'
import { useKazeMap } from '@/components/map/useKazeMap'
import { useMapColumns } from '@/components/map/useMapColumns'
import {
  SceneObjectList,
  SceneViewport,
  ViewControls,
  ViewModeToggle,
  fitAllAction,
  tierStatusKey,
  useRenderTier,
  useSceneSelection,
  useSpatialReducedMotion,
  useViewModePreference,
} from '@/components/spatial/core'
import { useDsMessages } from '@/locale/DsLocaleProvider'
import {
  mapCameraOf,
  mapColumn,
  mapGroundOf,
  type MapMode,
} from '@/themes/mapTokens'
import type { CameraState, ViewMode } from '@/types/spatial'

import type * as MapLibre from 'maplibre-gl'

export interface Map3DProps {
  latitude?: number
  longitude?: number
  zoom?: number
  /**
   * 見下ろす角度。渡すとこの視点で固定して描く（平面と立体の切り替えは出さない）。
   * 省略時は平面（真上）が既定で、切り替えで立体（mapCamera.tilted）にする
   */
  pitch?: number
  /** 向き。pitch と同じく、渡すとこの視点で固定する */
  bearing?: number
  /** 量を高さで示す柱。名札と表（SceneObjectList）に数値を必ず出す */
  columns?: readonly MapColumnItem[]
  /** 平面・立体の選択を保存する名前（省略時は保存しない） */
  viewId?: string
  /** 利用者がまだ選んでいないときの表示。既定は平面（真上） */
  defaultMode?: 'flat' | 'spatial'
  /**
   * ページに埋め込んでいるか。埋め込みでは、修飾キーの無いホイールと
   * 1 本指をページのスクロールに譲る（協調ジェスチャー）
   */
  embedded?: boolean
  /** 起伏（地形と陰影）を描く。外部の標高タイルを読むので既定は切る */
  terrain?: boolean
  /** 地図の名前（読み上げと表の caption）。省略時は「地図」 */
  label?: string
  selectedId?: string | null
  onSelect?: (id: string | null) => void
}

/** columns の既定。描くたびに新しい配列を作ると、名札を毎回作り直す */
const NO_COLUMNS: readonly MapColumnItem[] = []
/** 起伏の強調。実際の標高のままでは低い山が平らに見える */
const TERRAIN_EXAGGERATION = 1.5
/** 地図の最小の高さ（px）。これより低いと操作ボタンが入らない */
const MIN_HEIGHT = 320
/** 表の高さの上限（px）。超えたら表の中でスクロール */
const LIST_MAX_HEIGHT = 200

/** 地図の style。色は mapGroundOf から（直値を持たない） */
const buildStyle = (
  mode: MapMode,
  terrain: boolean
): MapLibre.StyleSpecification => {
  const { ground, hillshadeShadow } = mapGroundOf(mode)
  const dem = {
    type: 'raster-dem' as const,
    url: 'https://demotiles.maplibre.org/terrain-tiles/tiles.json',
    tileSize: 256,
  }
  return {
    version: 8,
    sources: {
      osm: {
        type: 'raster',
        tiles: ['https://a.tile.openstreetmap.org/{z}/{x}/{y}.png'],
        tileSize: 256,
        attribution: '&copy; OpenStreetMap Contributors',
        maxzoom: 19,
      },
      ...(terrain ? { terrainSource: dem, hillshadeSource: dem } : {}),
    },
    layers: [
      {
        id: 'ground',
        type: 'background',
        paint: { 'background-color': ground },
      },
      { id: 'osm', type: 'raster', source: 'osm' },
      ...(terrain
        ? [
            {
              id: 'hills',
              type: 'hillshade' as const,
              source: 'hillshadeSource',
              paint: { 'hillshade-shadow-color': hillshadeShadow },
            },
          ]
        : []),
    ],
    ...(terrain
      ? {
          terrain: {
            source: 'terrainSource',
            exaggeration: TERRAIN_EXAGGERATION,
          },
        }
      : {}),
  }
}

/**
 * 立体の地図（MapLibre）。DS の空間の操作語彙にそろえてある。
 *
 * - 既定は真上（平面）。切り替えで立体（mapCamera.tilted）にし、柱が立ち上がる
 * - 視点の操作は ViewControls（Tooltip にキー）、キー操作は SceneViewport
 * - 埋め込みでは協調ジェスチャー（Ctrl / ⌘ + ホイール、2 本指）
 * - 動きを減らす設定では移動を省く
 * - 柱の数値は名札と表（SceneObjectList）に必ず出す
 * - WebGL が無いときは MapFallback（等距円筒図法の SVG と表）
 */
export const Map3D = ({
  latitude = 35.6809591,
  longitude = 139.7673068,
  zoom = 9,
  pitch,
  bearing,
  columns = NO_COLUMNS,
  viewId,
  defaultMode = 'flat',
  embedded = true,
  terrain = false,
  label,
  selectedId,
  onSelect,
}: Map3DProps) => {
  const messages = useDsMessages()
  const t = messages.spatial
  const theme = useTheme()
  const mode = theme.palette.mode
  const title = label ?? t.roleDescription.map
  const reducedMotion = useSpatialReducedMotion()
  const tier = useRenderTier()
  const explicitView = pitch !== undefined || bearing !== undefined

  // 平面・立体の選択。viewId があれば保存し、無ければこの画面の中だけで持つ
  const stored = useViewModePreference(viewId ?? 'map3d', defaultMode)
  const [localMode, setLocalMode] = useState<ViewMode>(defaultMode)
  const chosen: ViewMode = viewId ? stored.mode : localMode
  const spatial = explicitView
    ? (pitch ?? 0) > 0
    : chosen === 'spatial' && !stored.narrow
  const setMode = (next: ViewMode) => {
    if (viewId) stored.setMode(next)
    else setLocalMode(next)
    setMessage(t.announce.modeChanged(t.viewMode[next]))
  }
  const [message, setMessage] = useState<string | null>(null)

  // 立体を選べない理由（強制カラー・利用者が切った）。WebGL の有無は
  // 地図そのものが描けるか（status）で分かるので、ここでは見ない
  const unavailableKey =
    tier.tier === 'off' &&
    tier.reason !== 'unsupported' &&
    tier.reason !== 'blocked'
      ? tierStatusKey(tier)
      : null
  const unavailableReason = unavailableKey ? t.status[unavailableKey] : null
  const effectiveSpatial = spatial && (explicitView || !unavailableReason)
  // 狭い幅では平面に固定する（SceneFrame と同じ）。押せるのに変わらない
  // 切り替えにしないよう、理由を添えて押せなくする
  const toggleReason =
    unavailableReason ?? (stored.narrow ? t.viewMode.unavailable : null)

  const angles = explicitView
    ? { pitch: pitch ?? 0, bearing: bearing ?? 0 }
    : mapCameraOf(effectiveSpatial)
  const home: CameraState = useMemo(
    () => ({
      center: [longitude, latitude],
      zoom,
      pitch: angles.pitch,
      bearing: angles.bearing,
    }),
    [longitude, latitude, zoom, angles.pitch, angles.bearing]
  )

  const containerRef = useRef<HTMLDivElement>(null)
  const style = useMemo(() => buildStyle(mode, terrain), [mode, terrain])
  const map = useKazeMap(containerRef, {
    style,
    camera: home,
    embedded,
    reducedMotion,
    items: columns,
    // 遠回りの回転は、結果の視点へ溶かして切り替える
    onCrossfade: (ms) =>
      containerRef.current?.animate?.([{ opacity: 0 }, { opacity: 1 }], {
        duration: ms,
      }),
  })
  const { api } = map

  // 既定の視点（元に戻すの行き先）は、平面・立体で変わる
  useEffect(() => {
    api?.setHome(home)
  }, [api, home])

  // 視点の props が変わったら、地図を作り直さずにカメラだけ動かす
  const propsKey = `${longitude},${latitude},${zoom},${pitch},${bearing}`
  const lastPropsKey = useRef<string | null>(null)
  useEffect(() => {
    if (!api) return
    const previous = lastPropsKey.current
    lastPropsKey.current = propsKey
    if (previous === null || previous === propsKey) return
    api.setCamera(home, { reason: 'program' })
    // home は propsKey と同じ値から作る
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api, propsKey])

  // 平面・立体を切り替えたら、角度だけを動かす（寄り・位置は利用者のまま）
  const lastSpatial = useRef<boolean | null>(null)
  useEffect(() => {
    if (!api || explicitView) return
    const previous = lastSpatial.current
    lastSpatial.current = effectiveSpatial
    if (previous === null || previous === effectiveSpatial) return
    const next = mapCameraOf(effectiveSpatial)
    api.setCamera(
      { pitch: next.pitch, bearing: next.bearing },
      { reason: 'preset' }
    )
  }, [api, effectiveSpatial, explicitView])

  // テーマの明暗が変わったら、地と起伏の陰の色だけ塗り直す
  useEffect(() => {
    const m = map.map
    if (!m || !m.isStyleLoaded()) return
    const colors = mapGroundOf(mode)
    if (m.getLayer('ground'))
      m.setPaintProperty('ground', 'background-color', colors.ground)
    if (m.getLayer('hills'))
      m.setPaintProperty(
        'hills',
        'hillshade-shadow-color',
        colors.hillshadeShadow
      )
  }, [map.map, mode])

  const selection = useSceneSelection({
    items: columns,
    selectedId,
    onSelect,
    bearing: map.camera.bearing,
  })

  // 量が大きいときは、いちばん高い柱が収まるよう全体に同じ係数をかける
  const footprint = useMemo(
    () => ({ ...mapColumn.footprint, stepM: columnStep(columns) }),
    [columns]
  )
  useMapColumns({
    map: map.map,
    lib: map.lib,
    items: columns,
    raised: effectiveSpatial,
    reducedMotion,
    color: theme.palette.primary.main,
    labelPalette: {
      surface: theme.palette.background.paper,
      onSurface: theme.palette.text.primary,
      edge: theme.palette.divider,
    },
    footprint,
  })

  const ready = map.status === 'ready'
  const coords = messages.map.coords({
    lng: map.camera.center[0],
    lat: map.camera.center[1],
    zoom: map.camera.zoom,
    pitch: map.camera.pitch,
    bearing: map.camera.bearing,
  })
  const focusSelected = (id: string) => api?.frame([id], { reason: 'frame' })

  return (
    <Box
      sx={{
        display: 'flex',
        flexDirection: 'column',
        gap: 1,
        height: '100%',
        minHeight: MIN_HEIGHT,
      }}>
      <SceneViewport
        label={title}
        kind='map'
        navigation='map'
        api={api}
        embedded={embedded}
        count={columns.length}
        message={message}
        onNext={() => {
          selection.next()
        }}
        onPrev={() => {
          selection.prev()
        }}
        onSelect={() => {
          if (selection.selectedId) focusSelected(selection.selectedId)
        }}
        onFrame={() => api?.frame(undefined, { reason: 'frame' })}
        escape={{ clearSelection: selection.clear }}
        sx={{
          flex: 1,
          minHeight: 0,
          overflow: 'hidden',
          borderRadius: 1,
          // 協調ジェスチャーの案内は DS の GestureHint が出す。
          // MapLibre の案内（同じ文言）は重ねない
          '& .maplibregl-cooperative-gesture-screen': { display: 'none' },
        }}>
        <Box
          sx={{ position: 'absolute', inset: 0 }}
          data-map-ready={ready ? 'true' : 'false'}>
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
              title={title}
              status={map.status === 'ready' ? 'loading' : map.status}
              center={[longitude, latitude]}
              zoom={zoom}
              items={columns}
              selectedId={selection.selectedId}
              onSelect={(id) => selection.select(id)}
              showList={false}
              sx={{ position: 'absolute', inset: 0 }}
            />
          )}
        </Box>
        {/* 左上に、表示の切り替え（理由の文を含む）と座標を縦に積む。
            座標を切り替えと同じ段の右に置くと、狭い幅で切り替えに重なって
            押せなくなり、下の段に置くと地図の出典と重なる（実機で確認） */}
        <Box
          sx={{
            position: 'absolute',
            top: 8,
            left: 8,
            maxWidth: 'calc(100% - 72px)',
            zIndex: 1,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'flex-start',
            gap: 1,
          }}>
          {!explicitView && (
            // 理由の文は地図のタイルの上に出るので、紙の地を敷いて読めるようにする
            <Box
              sx={
                toggleReason
                  ? { bgcolor: 'background.paper', borderRadius: 1, p: 0.5 }
                  : undefined
              }>
              <ViewModeToggle
                value={effectiveSpatial ? 'spatial' : 'flat'}
                modes={['flat', 'spatial']}
                onChange={setMode}
                unavailableReason={toggleReason}
              />
            </Box>
          )}
          <Box
            sx={{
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
        </Box>
        <ViewControls
          api={ready ? api : null}
          home={home}
          showRotate
          extraActions={
            columns.length > 0 ? [fitAllAction(api, t.controls.fitAll)] : []
          }
          sx={{ position: 'absolute', top: 8, right: 8, zIndex: 1 }}
        />
      </SceneViewport>
      {columns.length > 0 && (
        <SceneObjectList
          title={title}
          items={columns}
          selectedId={selection.selectedId}
          onSelect={(id) => selection.select(id)}
          api={api}
          formatValue={formatColumnValue}
          maxHeight={LIST_MAX_HEIGHT}
        />
      )}
    </Box>
  )
}
