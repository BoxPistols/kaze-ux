/**
 * drei の許可リスト（runtime の中で drei を import してよい唯一の場所）
 *
 * drei は便利な部品が多いが、CDN から HDR・テクスチャ・フォント・GPU の
 * ベンチマーク表を取りに行くものが混ざっている（scripts/spatial-boundary.mjs の
 * BANNED_DREI_IMPORTS）。そこで使ってよい部品だけをここから再 export し、
 * runtime のほかのファイルは `@react-three/drei` を直接 import しない。
 * 足すときは、ネットワークに出ないこと・文字を canvas に焼かないことを確かめる。
 *
 * - Html: 名札（Label3D）。文字は DOM で出す（読み上げ・拡大・字の綺麗さのため）
 * - Line / QuadraticBezierLine / CatmullRomLine: 経路（太さを px で指定できる線）
 * - Edges: 輪郭（墨の線）
 * - Billboard: 常にカメラへ正対する板
 * - RoundedBox: 角の丸い箱（立方体の世界観）
 * - ContactShadows: 接地影（decor）。テクスチャはその場で描く
 * - Instances / Instance: 同じ形を多数並べる
 */

export {
  Billboard,
  CatmullRomLine,
  ContactShadows,
  Edges,
  Html,
  Instance,
  Instances,
  Line,
  QuadraticBezierLine,
  RoundedBox,
} from '@react-three/drei'

/** 再 export している部品の名前（検査用。上の export と揃える） */
export const DREI_ALLOWLIST = [
  'Billboard',
  'CatmullRomLine',
  'ContactShadows',
  'Edges',
  'Html',
  'Instance',
  'Instances',
  'Line',
  'QuadraticBezierLine',
  'RoundedBox',
] as const
