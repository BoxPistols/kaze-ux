import { Box, useTheme, type SxProps, type Theme } from '@mui/material'

import { SceneObjectList } from '@/components/spatial/core'
import { Button } from '@/components/ui/Button'
import { useDsMessages } from '@/locale/DsLocaleProvider'
import { mapGroundOf, mapMarker } from '@/themes/mapTokens'
import { spatialEmphasis } from '@/themes/spatialTokens'
import type { SpatialItem } from '@/types/spatial'

import { formatColumnValue, type LngLat } from './mapColumns'

import type { KazeMapStatus } from './useKazeMap'

/** 図の大きさ（viewBox）。表示の大きさは親に合わせて伸び縮みする */
const VIEW_W = 640
const VIEW_H = 360
/** 1 タイル 256px として、viewBox の幅に入る経度の幅を出す */
const TILE_PX = 256
/** 対象の範囲の外に足す余白（範囲に対する割合） */
const PAD_RATIO = 0.15
const GRID_STEPS = [0.1, 0.25, 0.5, 1, 2, 5, 10, 15, 30, 45, 90]

export interface MapFallbackItem extends SpatialItem {
  position: LngLat
  color?: string
}

export interface MapFallbackProps {
  /** 地図の名前（表の caption にも使う） */
  title: string
  /** 地図の状態。ready 以外のとき出す */
  status: Exclude<KazeMapStatus, 'ready'>
  /** 視点の中心 [経度, 緯度] */
  center: LngLat
  zoom: number
  items?: readonly MapFallbackItem[]
  selectedId?: string | null
  onSelect?: (id: string) => void
  /** lost・error のとき「もう一度表示する」を出す */
  onRetry?: () => void
  /** 表（SceneObjectList）を出すか。呼ぶ側が自分で出すなら false */
  showList?: boolean
  sx?: SxProps<Theme>
}

interface Extent {
  west: number
  east: number
  south: number
  north: number
}

/** 表示する範囲。対象があればすべてを含め、無ければ拡大率から決める */
export const fallbackExtent = (
  center: LngLat,
  zoom: number,
  items: readonly Pick<SpatialItem, 'position'>[] = []
): Extent => {
  const aspect = VIEW_H / VIEW_W
  const lngSpan = Math.min(360, (360 / 2 ** zoom) * (VIEW_W / TILE_PX))
  let west = center[0] - lngSpan / 2
  let east = center[0] + lngSpan / 2
  let south = center[1] - (lngSpan * aspect) / 2
  let north = center[1] + (lngSpan * aspect) / 2
  const positioned = items.filter((item) => item.position)
  if (positioned.length > 0) {
    for (const item of positioned) {
      const [lng, lat] = item.position as LngLat
      west = Math.min(west, lng)
      east = Math.max(east, lng)
      south = Math.min(south, lat)
      north = Math.max(north, lat)
    }
    const padLng = (east - west) * PAD_RATIO
    const padLat = (north - south) * PAD_RATIO
    west -= padLng
    east += padLng
    south -= padLat
    north += padLat
  }
  // 縦横比を viewBox に合わせる（等距円筒図法: 経度と緯度を同じ尺度で描く）
  const width = east - west
  const height = north - south
  if (height / width > aspect) {
    const grow = (height / aspect - width) / 2
    west -= grow
    east += grow
  } else {
    const grow = (width * aspect - height) / 2
    south -= grow
    north += grow
  }
  return {
    west,
    east,
    south: Math.max(-90, south),
    north: Math.min(90, north),
  }
}

/** 等距円筒図法で viewBox の座標へ */
export const projectEquirect = (
  [lng, lat]: LngLat,
  extent: Extent
): [number, number] => [
  ((lng - extent.west) / (extent.east - extent.west)) * VIEW_W,
  ((extent.north - lat) / (extent.north - extent.south)) * VIEW_H,
]

/** 経緯線の間隔。範囲に 4〜8 本入る値 */
const gridStep = (span: number) =>
  GRID_STEPS.find((step) => span / step <= 8) ?? 90

const gridLines = (from: number, to: number, step: number) => {
  const lines: number[] = []
  for (let v = Math.ceil(from / step) * step; v <= to; v += step) {
    lines.push(Number(v.toFixed(6)))
  }
  return lines
}

/**
 * 地図を描けないとき（読み込み中・WebGL が無い・失われた）の代わり。
 *
 * 等距円筒図法の SVG に経緯線と対象の位置を描き、同じ情報を
 * SceneObjectList の表で持つ（図は読み上げず、表を読む）。
 * タイルも WebGL も使わないので、どの環境でも描ける。
 */
export const MapFallback = ({
  title,
  status,
  center,
  zoom,
  items = [],
  selectedId = null,
  onSelect,
  onRetry,
  showList = true,
  sx,
}: MapFallbackProps) => {
  const t = useDsMessages().spatial
  const theme = useTheme()
  const ground = mapGroundOf(theme.palette.mode).ground
  const extent = fallbackExtent(center, zoom, items)
  const lngStep = gridStep(extent.east - extent.west)
  const latStep = gridStep(extent.north - extent.south)
  const message =
    status === 'loading'
      ? t.status.loading
      : status === 'unsupported'
        ? t.status.unsupported
        : status === 'lost'
          ? t.status.lost
          : t.status.blocked
  const canRetry = onRetry && (status === 'lost' || status === 'error')

  return (
    <Box
      data-map-fallback={status}
      sx={[
        { display: 'flex', flexDirection: 'column', gap: 1, minHeight: 0 },
        ...(Array.isArray(sx) ? sx : sx ? [sx] : []),
      ]}>
      <Box sx={{ position: 'relative', flex: 1, minHeight: 0 }}>
        <Box
          component='svg'
          viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
          preserveAspectRatio='xMidYMid meet'
          aria-hidden='true'
          sx={{
            display: 'block',
            width: '100%',
            height: '100%',
            bgcolor: ground,
            borderRadius: 1,
          }}>
          <g stroke={theme.palette.divider} strokeWidth={1}>
            {gridLines(extent.west, extent.east, lngStep).map((lng) => {
              const [x] = projectEquirect([lng, 0], extent)
              return (
                <line key={`lng-${lng}`} x1={x} x2={x} y1={0} y2={VIEW_H} />
              )
            })}
            {gridLines(extent.south, extent.north, latStep).map((lat) => {
              const [, y] = projectEquirect([0, lat], extent)
              return (
                <line key={`lat-${lat}`} x1={0} x2={VIEW_W} y1={y} y2={y} />
              )
            })}
          </g>
          {items.map((item) => {
            const [x, y] = projectEquirect(item.position, extent)
            const selected = item.id === selectedId
            return (
              <g key={item.id} data-item-id={item.id}>
                <circle
                  cx={x}
                  cy={y}
                  r={mapMarker.ring / 2}
                  fill={item.color ?? theme.palette.primary.main}
                  stroke={theme.palette.background.paper}
                  strokeWidth={
                    selected ? spatialEmphasis.selected.outline : 1.5
                  }
                />
                <text
                  x={x + mapMarker.ring / 2 + 4}
                  y={y}
                  dominantBaseline='middle'
                  fontSize={mapMarker.labelFontSize}
                  fill={theme.palette.text.primary}
                  stroke={theme.palette.background.paper}
                  strokeWidth={3}
                  paintOrder='stroke'>
                  {item.value === undefined
                    ? item.label
                    : `${item.label} ${formatColumnValue(item)}`}
                </text>
              </g>
            )
          })}
        </Box>
        <Box
          role='status'
          sx={{
            position: 'absolute',
            left: 8,
            bottom: 8,
            display: 'flex',
            alignItems: 'center',
            gap: 1,
            px: 1.5,
            py: 0.75,
            borderRadius: 1,
            bgcolor: 'background.paper',
            color: 'text.secondary',
            typography: 'body2',
            boxShadow: 1,
          }}>
          <span>{message}</span>
          {canRetry && (
            <Button variant='outline' size='sm' onClick={onRetry}>
              {t.status.retry}
            </Button>
          )}
        </Box>
      </Box>
      {showList && items.length > 0 && (
        <SceneObjectList
          title={title}
          items={items}
          selectedId={selectedId}
          onSelect={onSelect}
          formatValue={formatColumnValue}
        />
      )}
    </Box>
  )
}
