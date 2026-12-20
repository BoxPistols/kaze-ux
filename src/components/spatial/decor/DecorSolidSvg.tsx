import { kazeTokens } from '@/themes/kazeTokens'
import { spatialShadow } from '@/themes/spatialTokens'

import type { DecorPalette, DecorSolidLayer } from './decorScenes'

export interface DecorSolidSvgProps {
  layer: DecorSolidLayer
  palette: DecorPalette
  mode: 'light' | 'dark'
}

const pts = (list: readonly (readonly [number, number])[]) =>
  list.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(' ')

/** 稜線は画面上 1px のまま（小さな絵でも太らない） */
const EDGE = {
  strokeWidth: 1,
  vectorEffect: 'non-scaling-stroke',
  strokeLinejoin: 'round',
} as const

/**
 * 製品の基本立体を SVG で描く（球・立方体・四面体・円柱）。
 * 面は data と同じ面係数（上面・光の側・影の側）で塗り分け、接地影を添える。
 * 光は右手前から（elevation の「上からの光」と同じ物理）。
 */
export const DecorSolidSvg = ({ layer, palette, mode }: DecorSolidSvgProps) => {
  const { x, y, size, tilt, shape } = layer
  const { top, lit, shade } = palette.solid
  const shadowFill = `rgba(${kazeTokens.shadowRgb[mode]}, ${spatialShadow.contact.opacity[mode]})`
  const r = size / 2

  const body = (() => {
    switch (shape) {
      case 'sphere':
        return (
          <g>
            <circle
              cx={x}
              cy={y - r}
              r={r}
              fill={shade}
              stroke={palette.ridge}
              {...EDGE}
            />
            <circle cx={x - r * 0.1} cy={y - r * 1.1} r={r * 0.84} fill={lit} />
            <circle
              cx={x - r * 0.26}
              cy={y - r * 1.28}
              r={r * 0.5}
              fill={top}
            />
          </g>
        )
      case 'cube': {
        const e = size * 0.52
        const c = e * Math.cos(Math.PI / 6)
        const s = e * Math.sin(Math.PI / 6)
        const topFace = [
          [x, y - e],
          [x - c, y - e - s],
          [x, y - e - 2 * s],
          [x + c, y - e - s],
        ] as const
        const leftFace = [
          [x, y],
          [x - c, y - s],
          [x - c, y - s - e],
          [x, y - e],
        ] as const
        const rightFace = [
          [x, y],
          [x + c, y - s],
          [x + c, y - s - e],
          [x, y - e],
        ] as const
        return (
          <g stroke={palette.ridge} {...EDGE}>
            <polygon points={pts(leftFace)} fill={shade} />
            <polygon points={pts(rightFace)} fill={lit} />
            <polygon points={pts(topFace)} fill={top} />
          </g>
        )
      }
      case 'tetrahedron': {
        const apex = [x - size * 0.04, y - size * 0.92] as const
        const left = [x - size * 0.5, y - size * 0.14] as const
        const right = [x + size * 0.5, y - size * 0.18] as const
        const front = [x + size * 0.06, y] as const
        return (
          <g stroke={palette.ridge} {...EDGE}>
            <polygon points={pts([apex, left, front])} fill={shade} />
            <polygon points={pts([apex, front, right])} fill={lit} />
          </g>
        )
      }
      case 'cylinder': {
        const h = size * 0.8
        const ry = r * 0.32
        return (
          <g stroke={palette.ridge} {...EDGE}>
            <path
              d={`M${x - r} ${y - h} L${x - r} ${y} A${r} ${ry} 0 0 0 ${x + r} ${y} L${x + r} ${y - h} Z`}
              fill={lit}
            />
            <path
              d={`M${x - r} ${y - h} L${x - r} ${y} A${r} ${ry} 0 0 0 ${x - r * 0.3} ${y + ry * 0.95} L${x - r * 0.3} ${y - h + ry * 0.95} Z`}
              fill={shade}
              stroke='none'
            />
            <ellipse cx={x} cy={y - h} rx={r} ry={ry} fill={top} />
          </g>
        )
      }
    }
  })()

  return (
    <g data-decor-solid={shape} transform={`rotate(${tilt} ${x} ${y})`}>
      <ellipse
        cx={x + size * 0.06}
        cy={y + size * 0.04}
        rx={size * 0.48}
        ry={size * 0.1}
        fill={shadowFill}
      />
      {body}
    </g>
  )
}
