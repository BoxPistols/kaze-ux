/**
 * 積み付け（data / shape）の型
 *
 * 寸法と位置の単位はすべて cm。座標は荷台の奥・左・床の角を原点にする。
 * - x: 横（荷台の幅の向き。右が正）
 * - z: 奥行き（手前が正。上から見た図では下が正）
 * - y: 高さ（上が正）
 */

/** 荷台（コンテナ・トラックの荷室）の内寸 */
export interface ContainerBay {
  width: number
  depth: number
  height: number
}

/** 荷物の寸法 */
export interface ContainerSize {
  width: number
  depth: number
  height: number
}

/** 荷物の位置（荷物の奥・左・下の角） */
export interface ContainerPosition {
  x: number
  y: number
  z: number
}

export interface ContainerItem {
  id: string
  /** 一覧・読み上げに使う名前 */
  label: string
  size: ContainerSize
  position: ContainerPosition
  weightKg?: number
  /** 呼ぶ側で「載せきれない」と分かっている荷物（はみ出しとして示す） */
  overflow?: boolean
}

/** 荷物の状態。はみ出しを重なりより先に示す */
export type ContainerItemStatus = 'ok' | 'overlap' | 'overflow'

/** 判定を済ませた荷物 */
export interface ContainerResolvedItem extends ContainerItem {
  status: ContainerItemStatus
  /** 重なっている荷物の id */
  overlapsWith: readonly string[]
  /** 荷台の外へ出ている（または overflow が指定された） */
  outside: boolean
}

/** 移動を確定するときの結果 */
export type ContainerMoveResult =
  | { ok: true; position: ContainerPosition }
  | { ok: false; reason: 'overlap'; position: ContainerPosition }
