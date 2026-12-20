/**
 * 積み付けの色（平面と立体で同じ値を使う）
 *
 * 量の色ではなく状態の色。正常は base、重なりは error、はみ出しは warning。
 * 色だけに頼らず、平面では斜線（向きを変える）と文言、立体では名札と一覧で示す。
 */

import { mixColor, type SceneTheme } from '../core/sceneTheme'

import type { ContainerItemStatus } from './containerTypes'

/** 荷物の面の色（立体はこの色に面係数を掛ける） */
export const containerItemColor = (
  status: ContainerItemStatus,
  theme: SceneTheme
): string =>
  status === 'overlap'
    ? theme.data.status.error
    : status === 'overflow'
      ? theme.data.status.warning
      : theme.data.base

/** 平面の塗り（地に寄せて薄くし、輪郭と斜線を読みやすくする） */
export const containerPlanFill = (
  status: ContainerItemStatus,
  theme: SceneTheme
): string => mixColor(containerItemColor(status, theme), theme.ground, 0.55)

/** 斜線の向き（重なりは右上がり、はみ出しは右下がり。色が見分けにくくても区別できる） */
export const CONTAINER_HATCH_ANGLE: Record<
  Exclude<ContainerItemStatus, 'ok'>,
  number
> = {
  overlap: 45,
  overflow: -45,
}
