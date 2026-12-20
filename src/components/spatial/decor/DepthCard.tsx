import { useTheme } from '@mui/material'
import { cva, type VariantProps } from 'class-variance-authority'
import {
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type FocusEvent,
  type HTMLAttributes,
  type PointerEvent,
} from 'react'

import { elevation } from '@/themes/elevation'
import { createSpatialCssVars, spatialDecor } from '@/themes/spatialTokens'
import { cn } from '@/utils/className'

import {
  FINE_POINTER_QUERY,
  useMediaQueryMatch,
} from '../core/hooks/useMediaQueryMatch'
import { usePointerTilt } from '../core/hooks/usePointerTilt'
import { useSpatialReducedMotion } from '../core/hooks/useSpatialReducedMotion'

/**
 * 奥行きの見せ方。
 * - flat: 動かない（data の面・業務の一覧など）
 * - lift: マウスで指したとき 8px 浮かぶ（elevation.floating の影）
 * - tilt: 浮かんで、ポインタに合わせて 4° まで傾く（文字を載せた面の上限）
 */
export const depthCardVariants = cva(
  'relative block rounded-lg motion-reduce:transform-none',
  {
    variants: {
      variant: {
        flat: '',
        lift: 'will-change-transform',
        tilt: 'will-change-transform [transform-style:preserve-3d]',
      },
    },
    defaultVariants: { variant: 'lift' },
  }
)

export type DepthCardVariant = NonNullable<
  VariantProps<typeof depthCardVariants>['variant']
>

export interface DepthCardProps
  extends
    HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof depthCardVariants> {}

const isFinePointer = (e: PointerEvent) =>
  !e.pointerType || e.pointerType === 'mouse' || e.pointerType === 'pen'

/**
 * DepthCard — CSS 3D で浅く浮く・傾くカードの包み（意匠 / decor）。
 *
 * 中のカード（文字を載せた面）をそのまま包み、奥行きの動きと影だけを足す。
 * - 文字があるので傾きは spatialDecor.tiltText（4°）まで。浮きは lift（8px）、
 *   影は elevation（静止は resting、浮いたら floating）
 * - 動くのはマウス・ペン（pointer: fine）で指したときだけ。指の端末では動かない
 * - フォーカスしたときは傾けない（読み取り中の文字を揺らさない）
 * - reduced motion では flat に落とす
 * - data（量・状態を読む面）には使わない。浮きや傾きが量に見えるため
 */
export const DepthCard = ({
  variant = 'lift',
  className,
  style,
  children,
  onPointerEnter,
  onPointerLeave,
  onFocus,
  onBlur,
  ...rest
}: DepthCardProps) => {
  const theme = useTheme()
  const ref = useRef<HTMLDivElement>(null)
  const reducedMotion = useSpatialReducedMotion()
  const fine = useMediaQueryMatch(FINE_POINTER_QUERY)
  const [hovered, setHovered] = useState(false)
  const [focused, setFocused] = useState(false)
  const effective: DepthCardVariant = reducedMotion
    ? 'flat'
    : (variant ?? 'lift')
  const tilt = usePointerTilt(ref, {
    maxDeg: spatialDecor.tiltText,
    reducedMotion,
    enabled: effective === 'tilt' && !focused,
  })
  const cssVars = useMemo(
    () => createSpatialCssVars(reducedMotion),
    [reducedMotion]
  )

  const raised = effective !== 'flat' && fine && hovered
  const ratioX = focused ? 0 : tilt.rotateX / spatialDecor.tiltText || 0
  const ratioY = focused ? 0 : tilt.rotateY / spatialDecor.tiltText || 0
  const lift = 'translateY(calc(var(--kaze-3d-lift) * -1))'
  const transform = !raised
    ? 'none'
    : effective === 'tilt'
      ? `perspective(var(--kaze-3d-perspective)) rotateX(calc(var(--kaze-3d-tilt-text) * ${ratioX.toFixed(3)})) rotateY(calc(var(--kaze-3d-tilt-text) * ${ratioY.toFixed(3)})) ${lift}`
      : lift
  const easing = spatialDecor.easing

  return (
    <div
      ref={ref}
      data-depth-variant={effective}
      data-depth-state={raised ? 'raised' : 'rest'}
      className={cn(depthCardVariants({ variant: effective }), className)}
      style={{
        ...(cssVars as CSSProperties),
        transform,
        boxShadow:
          theme.shadows[raised ? elevation.floating : elevation.resting],
        transition:
          effective === 'flat'
            ? undefined
            : `transform var(--kaze-3d-return) ${easing}, box-shadow var(--kaze-3d-return) ${easing}`,
        ...style,
      }}
      onPointerEnter={(e) => {
        if (isFinePointer(e)) setHovered(true)
        onPointerEnter?.(e)
      }}
      onPointerLeave={(e) => {
        setHovered(false)
        onPointerLeave?.(e)
      }}
      onFocus={(e: FocusEvent<HTMLDivElement>) => {
        setFocused(true)
        onFocus?.(e)
      }}
      onBlur={(e: FocusEvent<HTMLDivElement>) => {
        // 中で次の要素へ移っただけなら、まだフォーカスの中
        if (!e.currentTarget.contains(e.relatedTarget as Node | null))
          setFocused(false)
        onBlur?.(e)
      }}
      {...rest}>
      {children}
    </div>
  )
}
