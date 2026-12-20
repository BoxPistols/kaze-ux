import { Box, Typography } from '@mui/material'
import { alpha, darken, useTheme } from '@mui/material/styles'
import { useEffect, useRef, useState } from 'react'

import {
  createPlaceMarker,
  createVehicleMarker,
  type MapMarkerPalette,
  type VehicleMarkerState,
} from '@/components/map'
import { useSpatialReducedMotion } from '@/components/spatial/core'
import { ToggleButtonGroup } from '@/components/ui/toggle-button'
import {
  mapCamera,
  mapCameraOf,
  mapColumn,
  mapDuration,
  mapGround,
  mapMarker,
  mapMotion,
  mapRoute,
  mapZoom,
  type MapCameraName,
} from '@/themes/mapTokens'
import { kazeEasing } from '@/themes/motion'
import { spatialDecor, spatialLabel } from '@/themes/spatialTokens'

import { DocTable, SectionHeader } from '../_shared/DocComponents'
import {
  SPATIAL_STORY_IDS,
  SpatialSeeAlso,
  StoryLink,
} from '../_shared/spatialDocKit'

import type { Meta, StoryObj } from '@storybook/react-vite'

const meta: Meta = {
  title: 'Design Tokens/Map and 3D',
  parameters: {
    layout: 'padded',
    docs: {
      description: {
        component: [
          '地図と立体表示（3D）のトークン。単一ソースは `src/themes/mapTokens.ts`（視点・時間の値は `spatialTokens.ts` を参照している）。',
          '',
          '色のうち状態や種別を表すものはパレットから取る。ここで持つのは、',
          '視点・拡大率・動きの時間・線の太さなど、地図に固有の値。',
        ].join('\n'),
      },
    },
  },
}

export default meta

/** 共通の層の使い方（見本として表示する） */
const LAYER_USAGE = `import { addColumnLayer, addRouteLayers, startRouteFlow } from '@/components/map'

map.on('style.load', () => {
  addColumnLayer(map, 'hub-columns') // 量を示す柱（properties: color, height）
  const ids = addRouteLayers(map)    // 経路（properties: color）
  map.getSource(ids.traveledSource).setData(traveled)   // 進んだ区間
  map.getSource(ids.remainingSource).setData(remaining) // これから進む区間
})

// 進んでいる間だけ流す。戻り値を呼ぶと止まる
const stop = startRouteFlow(map)`

const MARKER_USAGE = `import { createVehicleMarker } from '@/components/map'

const view = createVehicleMarker({
  label: '佐藤',
  ariaLabel: '佐藤 健の車両',
  iconPath: TRUCK_PATH,
  palette: MAP_MARKER_PALETTE,
  state: { color, selected: false, alert: false, heading: null },
  onActivate: () => select(driverId),
})
new maplibregl.Marker({ element: view.element }).setLngLat(at).addTo(map)
// MapLibre は置くときに読み上げ名を上書きするので、置いたあとに付け直す
view.restoreLabel()

// 状態が変わったら見た目だけ書き換える
view.update({ color, selected: true, alert: false, heading: 90 })

// 名札が重なったら、優先度の低い方を点だけに畳む（消さない）。
// 第 3 引数に渡した相手（止まっている車両など）には、名札をかぶせない
const collapsed = declutter(
  places.map((p) => ({ id: p.id, ...map.project(p.at), width: p.marker.fullWidth(), height: 24, priority: p.rank })),
  undefined,
  parked.map((v) => {
    const at = map.project(v.at)
    const { width, height, offsetY } = VEHICLE_MARKER_FOOTPRINT
    return { x: at.x, y: at.y + offsetY, width, height }
  })
)
places.forEach((p) => p.marker.setCompact(collapsed.has(p.id)))

// 車両の名前も同じ関数で間引く。隠すのは名前だけで、丸は残る
const hidden = declutter(
  vehicles.map((v) => {
    const at = map.project(v.at)
    return { id: v.id, x: at.x, y: at.y + VEHICLE_LABEL_BOX.offsetY, width: v.view.labelWidth(), height: VEHICLE_LABEL_BOX.height, priority: v.rank }
  })
)
vehicles.forEach((v) => v.view.setCompact(hidden.has(v.id)))`

const VIEW_OPTIONS: { value: MapCameraName; label: string }[] = [
  { value: 'flat', label: '真上（既定）' },
  { value: 'tilted', label: '立体' },
]

/** 見本の盤面の大きさ（px） */
const BOARD = { width: 520, height: 300 }

/** 見本の拠点。位置は盤面内の割合、load は溜まっている荷物の数 */
const HUBS = [
  { id: 'a', label: '名古屋', x: 0.2, y: 0.68, load: 4 },
  { id: 'b', label: '岐阜', x: 0.5, y: 0.3, load: 9 },
  { id: 'c', label: '長野', x: 0.82, y: 0.5, load: 2 },
]

/** 荷物 1 件あたりの柱の高さ（px） */
const COLUMN_UNIT = 9

/** 見本の経路。先頭 2 点が走った区間、残りがこれから走る区間 */
const ROUTE = HUBS.map(
  (h) => `${h.x * BOARD.width},${h.y * BOARD.height}`
).join(' ')
const TRAVELED = ROUTE.split(' ').slice(0, 2).join(' ')

/**
 * 視点の切替の見本。
 * 実際の地図（MapLibre）と同じ pitch / bearing を CSS の 3D 変形で再現する。
 * 真上では柱の高さが見えず、傾けると高さが読めることを確かめられる
 */
const CameraDemo = () => {
  const theme = useTheme()
  // OS の設定と DS の設定（ツールバーの「3D の動き」を含む）の OR
  const reducedMotion = useSpatialReducedMotion()
  const [view, setView] = useState<MapCameraName>('flat')
  const camera = mapCameraOf(view === 'tilted')
  const duration = mapDuration('tilt', reducedMotion)

  return (
    <Box>
      <ToggleButtonGroup
        exclusive
        size='small'
        value={view}
        onChange={(next) => {
          if (next === 'flat' || next === 'tilted') setView(next)
        }}
        aria-label='視点'
        options={VIEW_OPTIONS}
      />
      <Box
        sx={{
          mt: 3,
          minHeight: { xs: 280, sm: BOARD.height + 80 },
          display: 'grid',
          placeItems: 'center',
          perspective: `${spatialDecor.perspective}px`,
          overflow: 'hidden',
          borderRadius: 2,
          border: 1,
          borderColor: 'divider',
          bgcolor: 'background.default',
        }}>
        <Box
          sx={{
            position: 'relative',
            // 狭い画面では盤面ごと縮める（拠点と経路は割合で置いているので崩れない）
            width: `min(${BOARD.width}px, calc(100% - 32px))`,
            aspectRatio: `${BOARD.width} / ${BOARD.height}`,
            borderRadius: 1,
            bgcolor: mapGround[theme.palette.mode],
            transformStyle: 'preserve-3d',
            transform: `rotateX(${camera.pitch}deg) rotateZ(${camera.bearing}deg)`,
            transition: `transform ${duration}ms ${kazeEasing.enter}`,
          }}>
          <Box
            component='svg'
            viewBox={`0 0 ${BOARD.width} ${BOARD.height}`}
            aria-hidden='true'
            sx={{
              position: 'absolute',
              inset: 0,
              width: '100%',
              height: '100%',
              color: 'warning.main',
            }}>
            <polyline
              points={ROUTE}
              fill='none'
              stroke='currentColor'
              strokeWidth={mapRoute.remaining.width}
              strokeOpacity={mapRoute.remaining.opacity}
              strokeDasharray='8 6'
            />
            <polyline
              points={TRAVELED}
              fill='none'
              stroke='currentColor'
              strokeWidth={mapRoute.glow.width}
              strokeOpacity={mapRoute.glow.opacity}
              strokeLinecap='round'
            />
            <polyline
              points={TRAVELED}
              fill='none'
              stroke='currentColor'
              strokeWidth={mapRoute.traveled.width}
              strokeOpacity={mapRoute.traveled.opacity}
              strokeLinecap='round'
            />
          </Box>
          {HUBS.map((hub) => (
            <Box
              key={hub.id}
              sx={{
                position: 'absolute',
                left: `${hub.x * 100}%`,
                top: `${hub.y * 100}%`,
                transformStyle: 'preserve-3d',
              }}>
              {/* 柱: 地面から立ち上がる面。真上からは厚みが無く見えない */}
              <Box
                sx={{
                  position: 'absolute',
                  left: -9,
                  bottom: 0,
                  width: 18,
                  height: hub.load * COLUMN_UNIT,
                  bgcolor: 'primary.main',
                  opacity: mapColumn.opacity,
                  transformOrigin: 'bottom',
                  // 真上では高さが見えないので立ち上げない。立体にしたときだけ伸ばす
                  transform: `rotateX(-90deg) scaleY(${view === 'tilted' ? 1 : 0})`,
                  transition: `transform ${mapDuration('rise', reducedMotion)}ms ${kazeEasing.enter}`,
                }}
              />
              <Box
                sx={{
                  position: 'absolute',
                  left: -6,
                  top: -6,
                  width: 12,
                  height: 12,
                  borderRadius: '50%',
                  bgcolor: 'primary.main',
                  border: 2,
                  borderColor: 'background.paper',
                }}
              />
              <Typography
                sx={{
                  position: 'absolute',
                  left: 12,
                  bottom: 0,
                  px: 1,
                  borderRadius: 1,
                  fontSize: spatialLabel.minFontPx,
                  fontWeight: 700,
                  whiteSpace: 'nowrap',
                  bgcolor: 'background.paper',
                  color: 'text.primary',
                  // 名札は読むものなので、盤面の傾きを打ち消して常に正面へ向ける
                  // 下辺を軸に起こす（中央を軸にすると下半分が地面に沈む）
                  transformOrigin: 'left bottom',
                  transform: `rotateZ(${-camera.bearing}deg) rotateX(${-camera.pitch}deg)`,
                  transition: `transform ${duration}ms ${kazeEasing.enter}`,
                }}>
                {hub.label} {hub.load}件
              </Typography>
            </Box>
          ))}
        </Box>
      </Box>
      <Typography
        sx={{ mt: 2, fontSize: 13, color: 'text.secondary', lineHeight: 1.8 }}>
        pitch {camera.pitch}° / bearing {camera.bearing}°
        。真上では位置と距離が正しく読め、立体では拠点に溜まった荷物の数を柱の高さで比べられる。
        高さだけでは正確な数が読めないので、名札に件数も出す。
      </Typography>
    </Box>
  )
}

/** 見本に使う絵（24px 枠の横向きトラック） */
const DEMO_ICON_PATH =
  'M20 8h-3V4H3c-1.1 0-2 .9-2 2v11h2c0 1.66 1.34 3 3 3s3-1.34 3-3h6c0 1.66 1.34 3 3 3s3-1.34 3-3h2v-5l-3-4zM6 18.5c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5zm13.5-9l1.96 2.5H17V9.5h2.5zm-1.5 9c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5z'

const MARKER_DEMO_TEXT = {
  place: '東京',
  placeLabel: '東京の拠点',
  counts: ['3件', '4件', ''],
  hint: '押す、または Tab で移って Enter / Space を押すと切り替わる。車両は選択（輪が太くなる）、名札は添える数。',
} as const

type DemoTone = 'success' | 'info' | 'warning' | 'error'

/** 見本に並べる状態。名前はそのまま名札に出す */
const MARKER_DEMO_ITEMS: {
  label: string
  caption: string
  tone: DemoTone
  state: Omit<VehicleMarkerState, 'color'>
}[] = [
  {
    label: '停止',
    caption: '止まっている。矢じりは出さない',
    tone: 'info',
    state: { selected: false, alert: false, heading: null },
  },
  {
    label: '走行',
    caption: '進む向きを矢じりで示す。絵は回さない',
    tone: 'success',
    state: { selected: false, alert: false, heading: 60 },
  },
  {
    label: '選択',
    caption: '選択は輪の太さで示す（色に頼らない）',
    tone: 'warning',
    state: { selected: true, alert: false, heading: null },
  },
  {
    label: '異常',
    caption: '輪を広げて知らせる。動きを減らす設定では止める',
    tone: 'error',
    state: { selected: false, alert: true, heading: null },
  },
]

/** 共通のマーカーの見本。地図は無く、DOM だけを地の色の上に置く */
const MarkerDemo = () => {
  const theme = useTheme()
  const mode = theme.palette.mode
  const placeRef = useRef<HTMLDivElement>(null)
  const vehicleRefs = useRef<(HTMLDivElement | null)[]>([])

  useEffect(() => {
    const { palette: p } = theme
    const markerPalette: MapMarkerPalette = {
      surface: p.grey[900],
      onSurface: p.common.white,
      edge: alpha(p.common.white, 0.24),
      divider: alpha(p.common.white, 0.32),
      shadow: alpha(p.common.black, 0.35),
      alert: p.error.main,
      // 異常の色の絵が沈まないよう、地は深く落とす
      alertSurface: darken(p.error.main, 0.85),
      focus: p.primary.main,
    }
    const mounted: HTMLElement[] = []

    let countIndex = 0
    const place = createPlaceMarker({
      label: MARKER_DEMO_TEXT.place,
      color: p.warning.main,
      ariaLabel: MARKER_DEMO_TEXT.placeLabel,
      palette: markerPalette,
      // 見本では、押すたびに添える数を送る（数が無いときは隠れる）
      onActivate: () => {
        countIndex = (countIndex + 1) % MARKER_DEMO_TEXT.counts.length
        place.setCount(MARKER_DEMO_TEXT.counts[countIndex])
      },
    })
    place.setCount(MARKER_DEMO_TEXT.counts[countIndex])
    placeRef.current?.appendChild(place.element)
    mounted.push(place.element)

    MARKER_DEMO_ITEMS.forEach((item, i) => {
      let current: VehicleMarkerState = {
        ...item.state,
        color: p[item.tone].main,
      }
      const vehicle = createVehicleMarker({
        label: item.label,
        ariaLabel: item.label,
        iconPath: DEMO_ICON_PATH,
        palette: markerPalette,
        state: current,
        onActivate: () => {
          current = { ...current, selected: !current.selected }
          vehicle.update(current)
        },
      })
      // 地図の外では MapLibre が位置を決めないので、名札の基準を自分で持つ
      vehicle.element.style.position = 'relative'
      vehicleRefs.current[i]?.appendChild(vehicle.element)
      mounted.push(vehicle.element)
    })

    return () => mounted.forEach((el) => el.remove())
  }, [theme])

  return (
    <Box>
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: {
            xs: 'repeat(2, 1fr)',
            sm: 'repeat(5, 1fr)',
          },
          gap: 2,
          p: 3,
          borderRadius: 2,
          border: 1,
          borderColor: 'divider',
          bgcolor: mapGround[mode],
        }}>
        <Box
          ref={placeRef}
          sx={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            minHeight: 72,
          }}
        />
        {MARKER_DEMO_ITEMS.map((item, i) => (
          <Box
            key={item.label}
            ref={(el: HTMLDivElement | null) => {
              vehicleRefs.current[i] = el
            }}
            sx={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              minHeight: 72,
            }}
          />
        ))}
      </Box>
      <Typography variant='body2' color='text.secondary' sx={{ mt: 1.5 }}>
        {MARKER_DEMO_TEXT.hint}
      </Typography>
      <DocTable
        headers={['状態', '見せ方']}
        rows={MARKER_DEMO_ITEMS.map((item) => [item.label, item.caption])}
      />
    </Box>
  )
}

const Section = ({
  title,
  subtitle,
  children,
}: {
  title: string
  subtitle: string
  children: React.ReactNode
}) => (
  <Box sx={{ mb: 8 }}>
    <SectionHeader title={title} subtitle={subtitle} />
    {children}
  </Box>
)

const code = (text: string) => (
  <Box component='code' sx={{ fontSize: 13 }}>
    {text}
  </Box>
)

const MapAnd3DPage = () => (
  <Box sx={{ maxWidth: 880 }}>
    <Typography variant='body2' color='text.secondary' sx={{ mb: 4 }}>
      地図に固有の値をまとめたページ。視点・動きの時間・当たり判定など、地図と
      three に共通の 3D の値は{' '}
      <StoryLink storyId={SPATIAL_STORY_IDS.tokens}>
        Design Tokens/Spatial
      </StoryLink>{' '}
      にあり、ここの mapCamera / mapMotion はそれを参照している。
    </Typography>
    <Section
      title='視点'
      subtitle='既定は真上。立体は使う人が切り替える。高さで示すデータが無い画面では立体にしない。'>
      <CameraDemo />
      <Box sx={{ mt: 4 }}>
        <DocTable
          headers={['トークン', '値', '使いどころ']}
          rows={[
            [
              code('mapCamera.flat'),
              `pitch ${mapCamera.flat.pitch} / bearing ${mapCamera.flat.bearing}`,
              '位置と距離を読む。既定',
            ],
            [
              code('mapCamera.tilted'),
              `pitch ${mapCamera.tilted.pitch} / bearing ${mapCamera.tilted.bearing}`,
              '高さで量を比べる',
            ],
            [code('mapZoom.region'), String(mapZoom.region), '全体を見渡す'],
            [code('mapZoom.focus'), String(mapZoom.focus), '1 つの対象へ寄る'],
            [
              code('mapZoom.min'),
              String(mapZoom.min),
              'これより引かせない下限。対象が点の塊になる手前で止める',
            ],
          ]}
        />
      </Box>
    </Section>

    <Section
      title='動き'
      subtitle='視点の移動は 1 秒未満。動きを減らす設定のときは mapDuration が 0 を返し、結果の視点へ直接切り替わる。'>
      <DocTable
        headers={['トークン', '時間', '使いどころ']}
        rows={[
          [code('mapMotion.focus'), `${mapMotion.focus}ms`, '選んだ対象へ寄る'],
          [
            code('mapMotion.tilt'),
            `${mapMotion.tilt}ms`,
            '真上と立体を切り替える',
          ],
          [
            code('mapMotion.follow'),
            `${mapMotion.follow}ms`,
            '動く対象にカメラが付いていく 1 回分',
          ],
          [
            code('mapMotion.rise'),
            `${mapMotion.rise}ms`,
            '柱が立ち上がる（沈む）',
          ],
          [
            code('mapMotion.dashFrame'),
            `${mapMotion.dashFrame}ms`,
            '残りの経路の破線を 1 コマ進める',
          ],
        ]}
      />
    </Section>

    <Section
      title='経路・柱・マーカー'
      subtitle='色は状態の色をそのまま使い、太さと濃さで済み・残りを分ける。'>
      <DocTable
        headers={['トークン', '値', '使いどころ']}
        rows={[
          [
            code('mapRoute.traveled'),
            `幅 ${mapRoute.traveled.width} / 濃さ ${mapRoute.traveled.opacity}`,
            '進んだ区間。濃い実線',
          ],
          [
            code('mapRoute.remaining'),
            `幅 ${mapRoute.remaining.width} / 濃さ ${mapRoute.remaining.opacity}`,
            'これから進む区間。淡い破線',
          ],
          [
            code('mapRoute.glow'),
            `幅 ${mapRoute.glow.width} / 濃さ ${mapRoute.glow.opacity} / ぼかし ${mapRoute.glow.blur}`,
            '進んだ区間の下に敷くにじみ',
          ],
          [
            code('mapColumn.opacity'),
            String(mapColumn.opacity),
            '量を示す柱。下の地図が透ける濃さ',
          ],
          [
            code('mapMarker.size'),
            `${mapMarker.size}px`,
            '対象のマーカー。指で押せる大きさ',
          ],
          [
            code('mapMarker.stackGap'),
            `${mapMarker.stackGap}px`,
            '同じ場所に重なる対象をずらす間隔',
          ],
          [code('mapMarker.ring'), `半径 ${mapMarker.ring}px`, '対象を囲む輪'],
          [
            code('mapMarker.stroke'),
            `通常 ${mapMarker.stroke.normal} / 選択 ${mapMarker.stroke.selected}`,
            '選んだ対象は輪を太くする。色に頼らない',
          ],
          [
            code('mapMarker.pulse'),
            `半径 ${mapMarker.pulse.from} → ${mapMarker.pulse.to} / ${mapMarker.pulse.duration}ms`,
            '異常を知らせる輪の広がり',
          ],
          [
            code('mapMarker.placeHeight'),
            `${mapMarker.placeHeight}px`,
            '場所の名札の見た目の高さ。押せる領域は size まで広げる',
          ],
          [
            code('mapMarker.declutterGap'),
            `${mapMarker.declutterGap}px`,
            '名札どうしの最低限の間隔。これより近いと優先度の低い方を点だけに畳む',
          ],
          [
            code('mapMarker.labelFontSize'),
            `${mapMarker.labelFontSize}px`,
            '名札の文字。12px を下回らない',
          ],
          [
            code('mapGround'),
            `light ${mapGround.light} / dark ${mapGround.dark}`,
            'タイルの下に敷く地の色',
          ],
        ]}
      />
    </Section>

    <Section
      title='共通の層'
      subtitle='経路と柱は @/components/map の関数で足す。太さ・濃さ・破線の流れはトークンに従うので、アプリは色と形（GeoJSON）だけを渡す。'>
      <Box
        component='pre'
        sx={{
          m: 0,
          p: 3,
          borderRadius: 2,
          border: 1,
          borderColor: 'divider',
          bgcolor: 'background.default',
          fontSize: 13,
          lineHeight: 1.7,
          overflowX: 'auto',
        }}>
        {LAYER_USAGE}
      </Box>
    </Section>

    <Section
      title='共通のマーカー'
      subtitle='場所の名札と、動く対象のマーカーは @/components/map の関数で組む。押せる大きさ・キーボード操作・読み上げ名・動きを減らす設定への対応を含む。色はアプリが渡す。'>
      <MarkerDemo />
      <Box
        component='pre'
        sx={{
          m: 0,
          mt: 3,
          p: 3,
          borderRadius: 2,
          border: 1,
          borderColor: 'divider',
          bgcolor: 'background.default',
          fontSize: 13,
          lineHeight: 1.7,
          overflowX: 'auto',
        }}>
        {MARKER_USAGE}
      </Box>
    </Section>

    <SpatialSeeAlso
      current='mapAnd3D'
      title='3D の関連ページ'
      keys={['tokens', 'motionAndDepth', 'design', 'interaction', 'flatAnd3D']}
    />
  </Box>
)

export const Tokens: StoryObj = {
  name: 'トークンと見本',
  render: () => <MapAnd3DPage />,
}
