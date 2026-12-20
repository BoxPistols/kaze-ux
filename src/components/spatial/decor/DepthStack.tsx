import { Box, useTheme, type SxProps, type Theme } from '@mui/material'
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react'

import {
  createSpatialCssVars,
  spatialDecor,
  spatialDuration,
} from '@/themes/spatialTokens'

import {
  DECOR_SCENES,
  DECOR_SIZES,
  DECOR_VIEWBOX,
  maxDepthOf,
  paperColorAt,
  polylinePath,
  resolveDecorPalette,
  smoothPath,
  type DecorLayer,
  type DecorPalette,
  type DecorSceneId,
  type DecorSize,
} from './decorScenes'
import { DecorSolidSvg } from './DecorSolidSvg'
import { usePointerTilt } from '../core/hooks/usePointerTilt'
import { useSpatialReducedMotion } from '../core/hooks/useSpatialReducedMotion'

export interface DepthStackProps {
  /** 構図（製品の世界観 kaze / eats / logistics / neutral、404 の lost、空の empty） */
  scene: DecorSceneId
  /** 寸法の段。aspectRatio で寸法を予約する */
  size?: DecorSize
  sx?: SxProps<Theme>
}

/**
 * 入りの長さ（ms）。層が奥へ退いて広がる 1 回だけの動き。
 * 最奥の層まで stagger をずらしても spatialDecor.autoStopMs（5 秒）に収まる
 */
export const depthStackIntroMs = (maxDepth: number, reducedMotion: boolean) =>
  Math.min(
    spatialDecor.autoStopMs,
    spatialDuration('rise', reducedMotion) +
      spatialDuration('riseStagger', reducedMotion) * Math.max(0, maxDepth)
  )

/** 層の中身（1 つの depth に属する層をまとめて 1 枚の SVG に描く） */
const LayerShapes = ({
  layers,
  palette,
  mode,
  maxDepth,
}: {
  layers: readonly DecorLayer[]
  palette: DecorPalette
  mode: 'light' | 'dark'
  maxDepth: number
}) => (
  <>
    {layers.map((layer, i) => {
      switch (layer.kind) {
        case 'paper':
          return (
            <rect
              key={i}
              data-decor-layer='paper'
              x={layer.x}
              y={layer.y}
              width={layer.width}
              height={layer.height}
              rx={layer.radius}
              fill={paperColorAt(palette, layer.depth, maxDepth)}
              stroke={palette.ridge}
              strokeWidth={1}
              vectorEffect='non-scaling-stroke'
              transform={`rotate(${layer.rotate} ${layer.x + layer.width / 2} ${layer.y + layer.height / 2})`}
            />
          )
        case 'wind':
          return (
            <path
              key={i}
              data-decor-layer='wind'
              d={smoothPath(layer.points)}
              fill='none'
              stroke={palette.wind}
              strokeOpacity={layer.opacity}
              strokeWidth={layer.width}
              strokeLinecap='round'
            />
          )
        case 'ridge':
          return (
            <g key={i} data-decor-layer='ridge'>
              {layer.lines.map((line, j) => (
                <path
                  key={j}
                  d={polylinePath(line)}
                  fill='none'
                  stroke={palette.ridge}
                  strokeWidth={1}
                  strokeLinecap='round'
                  strokeLinejoin='round'
                  strokeDasharray={layer.dashed ? '4 3' : undefined}
                  vectorEffect='non-scaling-stroke'
                />
              ))}
            </g>
          )
        case 'solid':
          return (
            <DecorSolidSvg
              key={i}
              layer={layer}
              palette={palette}
              mode={mode}
            />
          )
      }
    })}
  </>
)

/** 1 枚の層（絵だけ。文字は持たない） */
const LayerSvg = ({
  children,
  style,
  fit,
  depth,
}: {
  children: ReactNode
  style: CSSProperties
  fit: 'meet' | 'slice'
  depth: number
}) => (
  <svg
    data-decor-depth={depth}
    viewBox={`0 0 ${DECOR_VIEWBOX.width} ${DECOR_VIEWBOX.height}`}
    preserveAspectRatio={`xMidYMid ${fit}`}
    focusable='false'
    aria-hidden='true'
    style={style}>
    {children}
  </svg>
)

/**
 * DepthStack — CSS 3D で描く意匠（decor）
 *
 * 和紙の層・浅葱の風・製品の基本立体・墨の稜線を、SVG の層にして translateZ で
 * 重ねる（--kaze-3d-layer-gap の間隔）。three は使わない。WebGL を読まない画面
 * （404・空の状態・カードの添え絵・WebGL を使わない段）の意匠はこれで描く。
 *
 * - aria-hidden・role=presentation。フォーカスできるものを持たない
 * - 層は奥へ退くだけ（translateZ ≤ 0）。手前の層が Z=0 で、文字と同じ面に
 *   留まる。文字を拡大したり、文字より手前に出たりしない
 * - 動き: 開いたときに層が奥へ広がる 1 回だけ（spatialMotion.rise と stagger）。
 *   5 秒以内に止まる（data-decor-motion='still'）。reduced のときは最初から静止
 * - マウス・ペン（pointer: fine）のときだけ、ポインタに合わせて 6° まで傾く視差。
 *   指の端末と reduced では傾けない
 * - 色・文字・イベントの prop は持たない（意匠は情報を持たない）
 */
export const DepthStack = ({ scene, size = 'page', sx }: DepthStackProps) => {
  const theme = useTheme()
  const mode = theme.palette.mode
  const reducedMotion = useSpatialReducedMotion()
  const rootRef = useRef<HTMLDivElement>(null)
  const composition = DECOR_SCENES[scene]
  const spec = DECOR_SIZES[size]
  const maxDepth = maxDepthOf(composition)
  const introMs = depthStackIntroMs(maxDepth, reducedMotion)
  const palette = useMemo(
    () => resolveDecorPalette(theme.palette),
    [theme.palette]
  )
  const cssVars = useMemo(
    () => createSpatialCssVars(reducedMotion),
    [reducedMotion]
  )
  const tilt = usePointerTilt(rootRef, {
    maxDeg: spatialDecor.tiltArt,
    reducedMotion,
  })

  // 入り: 最初は層を Z=0 に重ね、次のコマで奥へ広げる（1 回だけ）
  const [spread, setSpread] = useState(reducedMotion)
  const [still, setStill] = useState(reducedMotion)
  useEffect(() => {
    if (reducedMotion) {
      setSpread(true)
      setStill(true)
      return
    }
    const frame = requestAnimationFrame(() => setSpread(true))
    const timer = window.setTimeout(() => setStill(true), introMs)
    return () => {
      cancelAnimationFrame(frame)
      window.clearTimeout(timer)
    }
    // 入りは開いたときの 1 回だけ。途中で設定が変わっても数え直さない
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const groups = useMemo(() => {
    const byDepth = new Map<number, DecorLayer[]>()
    for (const layer of composition.layers) {
      const list = byDepth.get(layer.depth) ?? []
      list.push(layer)
      byDepth.set(layer.depth, list)
    }
    // 奥から手前の順に重ねる（手前が後に描かれる）
    return [...byDepth.entries()].sort(([a], [b]) => b - a)
  }, [composition])

  const easing = spatialDecor.easing
  const riseMs = spatialDuration('rise', reducedMotion)
  const staggerMs = spatialDuration('riseStagger', reducedMotion)
  // 傾きは上限（--kaze-3d-tilt-art）に対する比で渡す。reduced では変数が 0 になる
  const ratioX = tilt.rotateX / spatialDecor.tiltArt || 0
  const ratioY = tilt.rotateY / spatialDecor.tiltArt || 0

  return (
    <Box
      ref={rootRef}
      aria-hidden='true'
      role='presentation'
      data-decor-scene={scene}
      data-decor-size={size}
      data-decor-motion={still ? 'still' : 'intro'}
      style={cssVars as CSSProperties}
      sx={[
        {
          position: 'relative',
          width: spec.width,
          maxWidth: spec.maxWidth,
          aspectRatio: spec.aspectRatio,
          perspective: 'var(--kaze-3d-perspective)',
          userSelect: 'none',
          // 強制カラーでは絵を出さない（意味を持たない装飾なので）
          '@media (forced-colors: active)': { display: 'none' },
        },
        ...(Array.isArray(sx) ? sx : sx ? [sx] : []),
      ]}>
      <Box
        sx={{
          position: 'absolute',
          inset: 0,
          transformStyle: 'preserve-3d',
          transform: `rotateX(calc(var(--kaze-3d-tilt-art) * ${ratioX.toFixed(3)})) rotateY(calc(var(--kaze-3d-tilt-art) * ${ratioY.toFixed(3)}))`,
          transition: `transform var(--kaze-3d-return) ${easing}`,
        }}>
        {groups.map(([depth, layers]) => (
          <LayerSvg
            key={depth}
            depth={depth}
            fit={spec.fit}
            style={{
              position: 'absolute',
              inset: 0,
              width: '100%',
              height: '100%',
              overflow: 'visible',
              transform: `translateZ(calc(var(--kaze-3d-layer-gap) * ${spread ? -depth * spec.depthScale : 0}))`,
              transition:
                still || reducedMotion
                  ? 'none'
                  : `transform ${riseMs}ms ${easing} ${staggerMs * depth}ms`,
            }}>
            <LayerShapes
              layers={layers}
              palette={palette}
              mode={mode}
              maxDepth={maxDepth}
            />
          </LayerSvg>
        ))}
      </Box>
    </Box>
  )
}
