import ArrowForwardIcon from '@mui/icons-material/ArrowForward'
import { Box } from '@mui/material'

import { IconButton } from '@/components/ui/icon-button'
import { spatialHit } from '@/themes/spatialTokens'

export interface OffscreenTarget {
  id: string
  label: string
  /** 領域の左上を原点にした画面上の位置（px）。領域の外にあれば印を出す */
  x: number
  y: number
}

export interface OffscreenPlacement {
  left: number
  top: number
  /** 対象の向き（度）。0 が右、時計回り */
  angleDeg: number
}

/**
 * 領域の外にある点を、中心から見た向きで縁へ寄せる。中にあれば null。
 * 縁からは spatialHit.offscreen.edgeInset だけ内側に置く。
 */
export const offscreenPlacement = (
  point: { x: number; y: number },
  size: { width: number; height: number },
  inset: number = spatialHit.offscreen.edgeInset
): OffscreenPlacement | null => {
  const { width, height } = size
  if (point.x >= 0 && point.x <= width && point.y >= 0 && point.y <= height) {
    return null
  }
  const cx = width / 2
  const cy = height / 2
  const dx = point.x - cx
  const dy = point.y - cy
  const sx = dx === 0 ? Infinity : Math.max(0, cx - inset) / Math.abs(dx)
  const sy = dy === 0 ? Infinity : Math.max(0, cy - inset) / Math.abs(dy)
  const scale = Math.min(sx, sy)
  return {
    left: cx + dx * scale,
    top: cy + dy * scale,
    angleDeg: (Math.atan2(dy, dx) * 180) / Math.PI,
  }
}

export interface OffscreenIndicatorProps {
  targets: readonly OffscreenTarget[]
  width: number
  height: number
  /** 印を押したら、その対象へ寄る */
  onActivate: (id: string) => void
}

/**
 * 選んだ対象・追っている対象が画面の外に出たとき、縁に向きの矢印を出す。
 * 押すとその対象へ視点を寄せる（見失った対象へ戻る手段）。
 */
export const OffscreenIndicator = ({
  targets,
  width,
  height,
  onActivate,
}: OffscreenIndicatorProps) => {
  const size = spatialHit.offscreen.size
  return (
    <Box
      sx={{
        position: 'absolute',
        inset: 0,
        pointerEvents: 'none',
        zIndex: 1,
      }}>
      {targets.map((target) => {
        const place = offscreenPlacement(target, { width, height })
        if (!place) return null
        return (
          <Box
            key={target.id}
            data-offscreen-id={target.id}
            sx={{
              position: 'absolute',
              left: place.left - size / 2,
              top: place.top - size / 2,
              pointerEvents: 'auto',
            }}>
            <IconButton
              size='small'
              variant='filled'
              color='primary'
              aria-label={target.label}
              tooltip={target.label}
              onClick={() => onActivate(target.id)}
              sx={{ minWidth: size, minHeight: size }}>
              <ArrowForwardIcon
                sx={{ transform: `rotate(${place.angleDeg}deg)` }}
              />
            </IconButton>
          </Box>
        )
      })}
    </Box>
  )
}
