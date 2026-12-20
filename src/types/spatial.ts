/**
 * 空間（3D）表示の型
 *
 * DOM の殻（src/components/spatial/*）と three の runtime、地図（MapLibre）が
 * 同じ語彙で話すための型。実行時の値は持たない（three も import しない）。
 *
 * 値の単一ソースは src/themes/spatialTokens.ts、計算は src/themes/spatialMath.ts。
 */

/**
 * 立体を置く目的。
 * - data: 情報の立体。量・進み具合・形を伝える。既定は平面で、等価な DOM を必ず持つ
 * - decor: 意匠の立体。取り除いても情報が減らない場所に 1 画面 1 つだけ置く
 */
export type SpatialIntent = 'data' | 'decor'

/**
 * data の立体が何を符号化するか。
 * - compare: 量の比較（行列の柱など）。正射影
 * - progress: 進み具合（配達の道のりなど）。遠近、操作なし
 * - shape: 形と配置（積み付けなど）。正射影
 * - geo: 地図の上の位置と量。遠近（MapLibre）
 */
export type DataEncoding = 'compare' | 'progress' | 'shape' | 'geo'

/** 表示の切り替え。flat が既定 */
export type ViewMode = 'flat' | 'spatial' | 'table'

/** 視点の動かし方。map は地図の流儀、orbit は物を回して見る流儀 */
export type SpatialNavigation = 'map' | 'orbit'

/** 投影。compare と shape は正射影、それ以外は遠近 */
export type SpatialProjection = 'perspective' | 'orthographic'

/** 名前付きの視点 */
export type SpatialPresetName =
  'top' | 'oblique' | 'tilted' | 'iso' | 'front' | 'side' | 'hero'

/**
 * カメラの状態。角度の単位はすべて度。
 *
 * zoom の意味は動かし方と投影で変わる。
 * - map: MapLibre の zoom（大きいほど寄る）
 * - orbit + perspective: 外接半径 r に対する距離の倍率（大きいほど引く）
 * - orbit + orthographic: 正射影の拡大率（大きいほど寄る）
 */
export interface CameraState {
  /** 見下ろす角度。0 が真上、90 が真横 */
  pitch: number
  /** 向き。0 が北（奥）、時計回りに正 */
  bearing: number
  zoom: number
  /** 注視点。map は [経度, 緯度]、orbit は地面上の [x, z] */
  center: readonly [number, number]
}

/** 視点を動かしたきっかけ（読み上げと追従の判断に使う） */
export type CameraChangeReason =
  'user' | 'keyboard' | 'preset' | 'reset' | 'follow' | 'frame' | 'program'

export interface CameraMoveOptions {
  /** 省略時は cameraTransitionMs に従う。reduced motion では常に 0 */
  durationMs?: number
  reason?: CameraChangeReason
}

/**
 * 地図（MapLibre）と three（camera-controls）で共通の視点操作。
 * ViewControls・キーボード・読み上げはこの面だけを見る。
 */
export interface SpatialViewApi {
  readonly navigation: SpatialNavigation
  readonly projection: SpatialProjection
  getCamera: () => CameraState
  /** 指定した値だけ動かす。制約（clampCamera）は実装側で必ずかける */
  setCamera: (next: Partial<CameraState>, options?: CameraMoveOptions) => void
  /** 段数で寄る・引く。正で寄る */
  zoomBy: (steps: number, options?: CameraMoveOptions) => void
  /** 向きを回す（度） */
  rotateBy: (deg: number, options?: CameraMoveOptions) => void
  /** 見下ろす角度を変える（度）。正で寝かせる */
  pitchBy: (deg: number, options?: CameraMoveOptions) => void
  /** 画面上の px で動かす */
  panBy: (dx: number, dy: number, options?: CameraMoveOptions) => void
  /** 北へ向ける。topDown なら真上にも戻す（方位磁針の長押し） */
  resetNorth: (options?: CameraMoveOptions & { topDown?: boolean }) => void
  /** 既定の視点へ戻す */
  resetView: (options?: CameraMoveOptions) => void
  /** 対象（省略時は全体）が収まるように寄せる */
  frame: (ids?: readonly string[], options?: CameraMoveOptions) => void
  /** 動き終わり（慣性を含む）に呼ぶ。戻り値で購読をやめる */
  onMoveEnd: (
    listener: (camera: CameraState, reason: CameraChangeReason) => void
  ) => () => void
}

/**
 * 描画の段。
 * - off: 立体を描かない（data は平面、decor は静止画）
 * - low: dpr 1・antialias なし。decor は CSS で描く
 * - medium / high: WebGL で描く
 */
export type RenderTier = 'off' | 'low' | 'medium' | 'high'

/** WebGL が使えない理由 */
export type WebGLUnavailableReason =
  /** WebGLRenderingContext のコンストラクタが無い（jsdom・古い環境） */
  | 'no-api'
  /** コンストラクタはあるが context を作れない（無効化・ブロックリスト・性能の注意） */
  | 'blocked'

export type WebGLSupport =
  | {
      available: true
      webgl2: boolean
      /** UNMASKED_RENDERER_WEBGL。取れなければ null */
      renderer: string | null
      /** SwiftShader / llvmpipe などのソフトウェア描画 */
      software: boolean
    }
  | { available: false; reason: WebGLUnavailableReason }

/** SceneFrame の状態（data-scene-state に出す） */
export type SceneState = 'flat' | 'loading' | 'ready' | 'fallback' | 'lost'

/**
 * 立体の中の 1 つの対象。立体と DOM の一覧（SceneObjectList）の両方がこれを見る。
 * 立体でしか分からない情報を持たせない。
 */
export interface SpatialItem {
  id: string
  /** 名札・一覧・読み上げに使う名前 */
  label: string
  /** 量や状態を文で（一覧と読み上げに使う） */
  description?: string
  /** 量。高さで示すなら必ず数値でも出す */
  value?: number
  unit?: string
  /** 平面上の位置。map は [経度, 緯度]、orbit は地面上の [x, z] */
  position?: readonly [number, number]
  /** 高さ（orbit の y） */
  elevation?: number
  /** 群れ・系列 */
  group?: string
  disabled?: boolean
}

/** 製品ごとの世界観 */
export type SpatialWorldId = 'kaze' | 'eats' | 'logistics' | 'neutral'

/** 世界観を担う基本立体 */
export type SpatialPrimitive = 'sphere' | 'cube' | 'tetrahedron' | 'cylinder'

/** 意匠の構図。製品の世界観 4 つと、lost（見つからない）・empty（空の状態） */
export type DecorSceneId = SpatialWorldId | 'lost' | 'empty'

/** 16 方位 */
export type CompassPoint =
  | 'N'
  | 'NNE'
  | 'NE'
  | 'ENE'
  | 'E'
  | 'ESE'
  | 'SE'
  | 'SSE'
  | 'S'
  | 'SSW'
  | 'SW'
  | 'WSW'
  | 'W'
  | 'WNW'
  | 'NW'
  | 'NNW'
