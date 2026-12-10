import { Box, Typography, useMediaQuery } from '@mui/material'
import { useTheme } from '@mui/material/styles'
import { useState } from 'react'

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

import { DocTable, SectionHeader } from '../_shared/DocComponents'

import type { Meta, StoryObj } from '@storybook/react-vite'

const meta: Meta = {
  title: 'Design Tokens/Map and 3D',
  parameters: {
    layout: 'padded',
    docs: {
      description: {
        component: [
          '地図と立体表示（3D）のトークン。単一ソースは `src/themes/mapTokens.ts`。',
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
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)')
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
          perspective: '900px',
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
                  fontSize: 12,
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
  </Box>
)

export const Tokens: StoryObj = {
  name: 'トークンと見本',
  render: () => <MapAnd3DPage />,
}
