/**
 * 柱の色 — 平面（FlatColumns）と立体（ColumnsScene）で同じ値を使う
 *
 * 色は sceneTheme（テーマの palette から作る）からだけ取る。直値は書かない。
 */

import { contrastRatio } from '@/themes/contrast'

import { rampColor, type SceneTheme } from '../core/sceneTheme'

import type { ColumnsCell } from './columnsModel'

/**
 * 量の色の付け方。
 * - ramp（既定）: 量の段階（sceneTheme.data.ramp）で塗る。平面のヒートマップも同じ段
 * - single: 単色（sceneTheme.data.base）。量は高さ（立体）と帯の長さ（平面）で示す
 */
export type ColumnsTone = 'ramp' | 'single'

/** セルの塗り。0 は台座の色、値の無いセルと負の値は地の色 */
export const columnColor = (
  cell: Pick<ColumnsCell, 'kind' | 't'>,
  theme: SceneTheme,
  tone: ColumnsTone
): string => {
  if (cell.kind === 'zero') return theme.data.missing
  if (cell.kind !== 'value') return theme.ground
  return tone === 'single'
    ? theme.data.base
    : rampColor(theme.data.ramp, cell.t)
}

/** 塗りの上で読める文字色（墨か地のうち、コントラストの高い方） */
export const columnTextColor = (fill: string, theme: SceneTheme): string =>
  contrastRatio(theme.label.color, fill) >= contrastRatio(theme.ground, fill)
    ? theme.label.color
    : theme.ground
