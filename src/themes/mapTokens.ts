/**
 * 地図と立体表示（3D）のトークン
 *
 * 地図以外とも共有する値（視点・動き・強調）は spatialTokens.ts が単一ソース。
 * ここではその値を地図の名前で配り、地図だけの値（タイルの色・経路・マーカー）を持つ。
 * 書き出し名と値は変えない（既存の利用側と tokens.json の互換のため）。
 *
 * ## 設計方針
 *
 * ### 1. 既定は真上。立体は使う人が選ぶ
 * 真上からの地図は位置と距離を正しく読める。傾けた地図は奥が縮むので
 * 距離が読みにくくなる。立体は「高さで量を比べる」ために切り替えて使う。
 *
 * ### 2. 情報の立体では、高さは必ず量を表す
 * 立体にした面には、高さで示すデータ（拠点に溜まった荷物の数など）を置き、
 * 数値を添える。意匠は量に見えない形に限り、地図の中には置かない
 * （飾りの建物、浮かせただけのカードは置かない）。
 *
 * ### 3. 奥行きは重なりの順で付ける
 * 手前から「対象 → 名札 → 経路 → 柱 → 地」。影は対象にだけ落とす。
 *
 * ### 4. 済んだものと残りを描き分ける
 * 走った区間は濃い実線、残りは淡い破線。色は状態の色をそのまま使い、
 * 線の太さと濃さで区別する。
 *
 * ### 5. 視点の移動は短く、動きを減らす設定では省く
 * 視点移動は 1 秒未満。`prefers-reduced-motion` のときは移動を省き、
 * 結果の視点へ直接切り替える（`mapDuration` = `spatialDuration`）。
 *
 * 色のうち、状態や種別を表すもの（車両の状態・拠点の種別）は
 * テーマのパレットから取る。ここで持つのは、地図タイルに合わせる必要が
 * あってパレットから導けない値だけにする。
 */

import { kazeTokens } from './kazeTokens'
import {
  spatialCamera,
  spatialDuration,
  spatialEmphasis,
  spatialLabel,
  spatialMotion,
} from './spatialTokens'

export type MapMode = 'light' | 'dark'

/**
 * タイルの下に敷く地の色。
 * タイルが届く前や継ぎ目に見える色なので、それぞれのタイルの陸地の色に
 * 合わせる（パレットの background とは一致しない）
 */
export const mapGround: Record<MapMode, string> = {
  light: '#EEF1F4',
  dark: '#1A1F2B',
}

/**
 * 起伏の陰の色（hillshade-shadow-color）。
 * ライトは OSM タイルの土の色に合わせた焦げ茶、ダークは墨
 */
export const mapHillshadeShadow: Record<MapMode, string> = {
  light: '#473B24',
  dark: kazeTokens.color.sumi,
}

/** mode に合わせた地の色の組。MapLibre の style に渡す */
export const mapGroundOf = (mode: MapMode) => ({
  ground: mapGround[mode],
  hillshadeShadow: mapHillshadeShadow[mode],
})

/** 視点。flat が既定、tilted は立体表示 */
export const mapCamera = {
  /** 真上から。位置と距離を読む */
  flat: spatialCamera.preset.top,
  /** 見下ろす角度を付ける。手前と奥の差が出て、高さが読める */
  tilted: spatialCamera.preset.tilted,
} as const

export type MapCameraName = keyof typeof mapCamera

/** 拡大率。数字が大きいほど寄る */
export const mapZoom = {
  /** 全体を見渡す（複数の都市が入る） */
  region: 7,
  /** 1 つの対象へ寄る */
  focus: 8,
  /**
   * これより引かせない。対象が点の塊になり、何も読めなくなる手前で止める。
   * スマホの縦向きでも横向きでも、日本全体（札幌〜那覇）が収まる値にしてある
   */
  min: spatialCamera.zoom.min,
} as const

/** 視点とデータの動きにかける時間（ms） */
export const mapMotion = {
  /** 選んだ対象へ寄る */
  focus: spatialMotion.focus,
  /** 真上と立体を切り替える */
  tilt: spatialMotion.tilt,
  /** 動く対象にカメラが付いていく 1 回分。位置の更新間隔より短くする */
  follow: spatialMotion.follow,
  /** 柱が立ち上がる（沈む） */
  rise: spatialMotion.rise,
  /** 残りの経路の破線を 1 コマ進める間隔 */
  dashFrame: 60,
} as const

/** 経路の線。色は状態の色を渡し、太さと濃さで済み・残りを分ける */
export const mapRoute = {
  /** これから進む区間: 細く淡い破線 */
  remaining: { width: 2.5, opacity: 0.55 },
  /** 進んだ区間: 太く濃い実線 */
  traveled: { width: 3.5, opacity: 0.95 },
  /** 進んだ区間の下に敷くにじみ。地図の上で線を浮かせる */
  glow: { width: 10, opacity: 0.22, blur: 6 },
} as const

/**
 * 残りの経路の破線を、進む向きへ流すための並び。
 * 1 コマずつ破線の始まりをずらす（MapLibre は破線の位相を直接は動かせない）
 */
export const mapRouteDashFrames: readonly number[][] = [
  [0, 4, 3],
  [0.5, 4, 2.5],
  [1, 4, 2],
  [1.5, 4, 1.5],
  [2, 4, 1],
  [2.5, 4, 0.5],
  [3, 4, 0],
  [0, 0.5, 3, 3.5],
  [0, 1, 3, 3],
  [0, 1.5, 3, 2.5],
  [0, 2, 3, 2],
  [0, 2.5, 3, 1.5],
  [0, 3, 3, 1],
  [0, 3.5, 3, 0.5],
]

/** 量を高さで示す柱 */
export const mapColumn = {
  /** 下の地図が透けて位置を見失わない濃さ */
  opacity: 0.82,
  /**
   * 柱の足元の大きさと高さ。全国を見渡す縮尺でも形が分かる太さにし、
   * 0 件でも位置が分かるよう台座を残す。高さ = baseM + 件数 × stepM
   */
  footprint: { radiusKm: 6, baseM: 3000, stepM: 9000 },
} as const

/** 地図上の対象（車両など）のマーカー */
export const mapMarker = {
  /** 押せる大きさ。指で押す前提で 44px を下回らない */
  size: 44,
  /** 同じ場所に重なる対象どうしをずらす間隔。size より少し狭くして群れに見せる */
  stackGap: 40,
  /** 対象を囲む輪の半径 */
  ring: 14,
  /** 輪の太さ。選んだ対象は太くして、色に頼らず見分ける */
  stroke: { normal: 2.5, selected: spatialEmphasis.selected.outline },
  /** 異常を知らせる輪の広がり（半径の始点と終点、1 周の長さ） */
  pulse: { from: 16, to: 22, duration: 1200 },
  /** 場所の名札の見た目の高さ。押せる領域は size まで外へ広げる */
  placeHeight: 24,
  /** 名札どうしに最低限あける間隔。これより近いと優先度の低い方を畳む */
  declutterGap: 4,
  /** 名札の文字。12px を下回らない */
  labelFontSize: spatialLabel.minFontPx,
} as const

/** 視点の名前から、MapLibre の easeTo / jumpTo に渡す角度を得る */
export const mapCameraOf = (tilted: boolean) =>
  tilted ? mapCamera.tilted : mapCamera.flat

/**
 * 動きを減らす設定のときは移動を省く（0ms で結果の視点へ切り替える）。
 * spatialDuration の別名。地図だけの dashFrame もここで扱う
 */
export const mapDuration = (
  kind: keyof typeof mapMotion,
  reducedMotion: boolean
): number =>
  kind === 'dashFrame'
    ? reducedMotion
      ? 0
      : mapMotion.dashFrame
    : spatialDuration(kind, reducedMotion)
