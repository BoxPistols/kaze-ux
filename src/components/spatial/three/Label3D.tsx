/**
 * Label3D — 立体の中の名札（文字は DOM で出す）
 *
 * - 文字は canvas に焼かず、drei の Html で DOM として重ねる（字が綺麗、
 *   ブラウザの拡大に追従する）。読み上げは殻の一覧が担うので aria-hidden
 * - distanceFactor は使わない。奥にあっても縮めない（sizeAttenuation=false）。
 *   名前は 12px、数値は 14px を下回らない（spatialLabel）
 * - 背景の上でも読めるよう、背景色の縁取り（halo）を付ける
 * - 重なる名札は、地図と同じ declutter（src/components/map/mapDeclutter.ts）で
 *   優先度の低い方を点に畳む。消さない（そこに何かあることは常に見せる）
 * - 同時に出す名札は spatialLabel.maxLabels まで。溢れた分も点に畳む
 */

import { useFrame, useThree } from '@react-three/fiber'
import { useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { Vector3 } from 'three'

import { declutter, type DeclutterBox } from '@/components/map/mapDeclutter'
import { spatialDepth, spatialLabel } from '@/themes/spatialTokens'

import { Html } from './drei'

import type { SceneTheme } from '../core/sceneTheme'

/** 名札の種類。name は 12px、number は 14px */
export type Label3DKind = 'name' | 'number'

export type Label3DTheme = SceneTheme['label']

const fontPxOf = (kind: Label3DKind, theme: Label3DTheme) =>
  kind === 'number' ? theme.numberFontPx : theme.minFontPx

/** 縁取り（8 方向の text-shadow。paint-order に頼らず全ブラウザで効く） */
export const haloShadow = (color: string, px: number) =>
  [
    [px, 0],
    [-px, 0],
    [0, px],
    [0, -px],
    [px, px],
    [-px, px],
    [px, -px],
    [-px, -px],
  ]
    .map(([x, y]) => `${x}px ${y}px 0 ${color}`)
    .join(', ')

/** 名札の文字の style（DOM の殻の平面表示でも同じ見た目にできるよう export） */
export const labelTextStyle = (
  kind: Label3DKind,
  theme: Label3DTheme
): CSSProperties => ({
  color: theme.color,
  fontSize: fontPxOf(kind, theme),
  fontWeight: kind === 'number' ? 700 : 400,
  fontVariantNumeric: kind === 'number' ? 'tabular-nums' : undefined,
  lineHeight: 1.3,
  whiteSpace: 'nowrap',
  textShadow: haloShadow(theme.halo, theme.haloPx),
  userSelect: 'none',
  pointerEvents: 'none',
})

/** 文字幅の見積もり（px）。全角は 1 字 1em、半角は 0.6em */
export const estimateLabelWidth = (text: string, fontPx: number) => {
  let em = 0
  for (const ch of text) em += (ch.codePointAt(0) ?? 0) > 0x2e7f ? 1 : 0.6
  return em * fontPx
}

/** Html の重なり順。名札は柱・地より手前、意匠の上に出さない */
const LABEL_Z_RANGE = [spatialDepth.layer.label, spatialDepth.layer.ground]

export interface Label3DProps {
  position: readonly [number, number, number]
  children: ReactNode
  theme: Label3DTheme
  kind?: Label3DKind
  /** 点に畳む（重なり・上限を超えたとき） */
  collapsed?: boolean
  /**
   * 名札のどこを位置に合わせるか。既定は中央。'end' は右端を合わせ、文字を
   * 左へ伸ばす（行列の左の縁に並べる行の名前が、柱の上へはみ出さないように）
   */
  anchor?: Label3DAnchor
}

export type Label3DAnchor = 'center' | 'end'

/** 名札 1 枚。重なりの整理が要るなら Label3DLayer を使う */
export const Label3D = ({
  position,
  children,
  theme,
  kind = 'name',
  collapsed = false,
  anchor = 'center',
}: Label3DProps) => (
  <Html
    position={[position[0], position[1], position[2]]}
    center
    zIndexRange={LABEL_Z_RANGE}
    pointerEvents='none'>
    {/* aria-hidden は Html の props ではなく中の要素に付ける。Html の props は
        three の group へも流れ、fiber の applyProps が 'aria.hidden' を辿って落ちる */}
    {collapsed ? (
      <span
        aria-hidden='true'
        style={{
          display: 'block',
          width: theme.haloPx * 3,
          height: theme.haloPx * 3,
          borderRadius: '50%',
          background: theme.muted,
          boxShadow: `0 0 0 ${theme.haloPx / 2}px ${theme.halo}`,
        }}
      />
    ) : (
      <span
        aria-hidden='true'
        style={{
          ...labelTextStyle(kind, theme),
          display: 'block',
          // Html の center は中身の中央を位置に合わせる。end は幅の半分だけ左へ
          transform: anchor === 'end' ? 'translateX(-50%)' : undefined,
        }}>
        {children}
      </span>
    )}
  </Html>
)

export interface Label3DItem {
  id: string
  text: string
  position: readonly [number, number, number]
  /** 大きいほど残す（選択中・異常など） */
  priority?: number
  kind?: Label3DKind
  /**
   * 畳むときの姿。既定は 'dot'（そこに何かあることを点で残す）。
   * 柱の数値のように、物体そのものが在ることを示している名札は 'hide' にする
   * （柱の上に点が並ぶと、量と無関係な模様に見える）
   */
  collapse?: 'dot' | 'hide'
  /** 名札のどこを位置に合わせるか（Label3D の anchor） */
  anchor?: Label3DAnchor
}

export interface ProjectedLabel extends DeclutterBox {
  /** カメラの前にあるか（後ろ・画面外のものは出さない） */
  inFront: boolean
}

export interface LabelLayout {
  /** 文字で出す */
  shown: ReadonlySet<string>
  /** 点に畳む */
  collapsed: ReadonlySet<string>
}

/**
 * どの名札を文字で出し、どれを点に畳むか（純関数）。
 * カメラの後ろのものは出さない。重なりは declutter、数は maxLabels で切る。
 */
export const layoutLabels = (
  boxes: readonly ProjectedLabel[],
  maxLabels: number = spatialLabel.maxLabels,
  gap?: number
): LabelLayout => {
  const front = boxes.filter((b) => b.inFront)
  const overlapped = declutter(front, gap)
  const shown = new Set<string>()
  const collapsed = new Set<string>()
  const ordered = front
    .map((box, index) => ({ box, index }))
    .sort((a, b) => b.box.priority - a.box.priority || a.index - b.index)
  for (const { box } of ordered) {
    if (overlapped.has(box.id) || shown.size >= maxLabels) {
      collapsed.add(box.id)
    } else {
      shown.add(box.id)
    }
  }
  return { shown, collapsed }
}

const sameLayout = (a: LabelLayout, b: LabelLayout) =>
  a.shown.size === b.shown.size &&
  a.collapsed.size === b.collapsed.size &&
  [...a.shown].every((id) => b.shown.has(id)) &&
  [...a.collapsed].every((id) => b.collapsed.has(id))

export interface Label3DLayerProps {
  items: readonly Label3DItem[]
  theme: Label3DTheme
  maxLabels?: number
}

/**
 * 名札の群れ。描くたびに画面へ投影して重なりを整理する
 * （demand なので、視点が動いたときだけ計算する）。
 */
export const Label3DLayer = ({
  items,
  theme,
  maxLabels = spatialLabel.maxLabels,
}: Label3DLayerProps) => {
  const size = useThree((s) => s.size)
  const [layout, setLayout] = useState<LabelLayout>(() => ({
    shown: new Set(items.slice(0, maxLabels).map((i) => i.id)),
    collapsed: new Set(items.slice(maxLabels).map((i) => i.id)),
  }))
  const scratch = useRef(new Vector3())

  useFrame(({ camera }) => {
    const v = scratch.current
    const boxes: ProjectedLabel[] = items.map((item) => {
      v.set(item.position[0], item.position[1], item.position[2]).project(
        camera
      )
      const kind = item.kind ?? 'name'
      const fontPx = fontPxOf(kind, theme)
      const width = estimateLabelWidth(item.text, fontPx) + theme.haloPx * 2
      // end は右端が位置に来るので、箱の中心は幅の半分だけ左
      const shift = item.anchor === 'end' ? width / 2 : 0
      return {
        id: item.id,
        x: ((v.x + 1) / 2) * size.width - shift,
        y: ((1 - v.y) / 2) * size.height,
        width,
        height: fontPx * 1.3 + theme.haloPx * 2,
        priority: item.priority ?? 0,
        inFront: v.z > -1 && v.z < 1,
      }
    })
    const next = layoutLabels(boxes, maxLabels)
    setLayout((prev) => (sameLayout(prev, next) ? prev : next))
  })

  return (
    <>
      {items.map((item) =>
        layout.shown.has(item.id) ||
        (layout.collapsed.has(item.id) && item.collapse !== 'hide') ? (
          <Label3D
            key={item.id}
            position={item.position}
            theme={theme}
            kind={item.kind}
            anchor={item.anchor}
            collapsed={!layout.shown.has(item.id)}>
            {item.text}
          </Label3D>
        ) : null
      )}
    </>
  )
}
