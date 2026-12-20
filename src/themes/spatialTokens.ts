/**
 * 空間（3D）のトークン — 地図・three・CSS 3D に共通の単一ソース
 *
 * ## 設計方針
 *
 * ### 1. 情報の立体と意匠の立体を混ぜない
 * 画面にあるものは役割を名乗る。data（情報）の立体は既定が真上・平面で、
 * 利用者が選んだときだけ立体にする。decor（意匠）は、取り除いても情報が
 * 減らない指定の場所に 1 画面 1 つだけ置き、状態色・数値・フォーカスを持たない。
 *
 * ### 2. 高さは必ず量を表す
 * 情報の立体の高さには必ず数値を添える。意匠は量に見えない形に限る。
 *
 * ### 3. 人の目と前庭に合わせて縛る
 * pitch は 60° まで、FOV は 36.87° に固定、ロールは 0。自動の回転は 90°/s、
 * 傾きは 45°/s を超えない。回転と傾きには慣性を付けない。
 * reduced motion では移動を省き、結果へ直接切り替える（spatialDuration）。
 *
 * ### 4. data は無照明、decor だけが光を持つ
 * data は MeshBasic と面係数（spatialShade）で塗り、状態色をそのまま見せる。
 * 光・霧・被写界深度・トーンマッピングは decor だけに使う。
 *
 * ### 5. 性能から段を決める
 * 端末の力で RenderTier を選び、同時に生かす canvas は 2 つまで。
 *
 * 依存してよいのは motion と kazeTokens だけ（DS コア層。MUI も three も使わない）。
 * mapTokens はこのファイルを参照する側なので、ここから mapTokens は import しない
 * （循環すると初期化順で値が undefined になる）。
 */

import { kazeTokens } from './kazeTokens'
import { kazeDuration, kazeEasing } from './motion'

/** 視点。角度はすべて度 */
export const spatialCamera = {
  /**
   * 縦の画角。tan(画角/2) = 1/3 になる値で、外接球が画面に収まる距離が
   * 半径の約 3.16 倍になる。広げると手前が歪み、狭めると奥行きが消える
   */
  fov: 36.87,
  /** 検査用の許容範囲。fov を変えるならこの中で */
  fovRange: { min: 30, max: 45 },
  /** 画面を傾けない。地平線が傾くと酔う */
  roll: 0,
  /** 見下ろす角度。60° を超えると奥が潰れて読めない（MapLibre の上限とも一致） */
  pitch: { min: 0, max: 60 },
  /** 物を回して見る流儀の制約 */
  orbit: {
    /** 遠近のときの見下ろす角度 */
    pitch: { min: 15, max: 80 },
    /** 既定の向きから回せる幅（±） */
    bearingFromHome: 45,
    /** 外接半径 r に対する距離の倍率 */
    distance: { min: 1.5, max: 6 },
    /** 正射影の拡大率 */
    orthoZoom: { min: 0.5, max: 4 },
  },
  /** 北からこの角度以内で離したら北へ吸着する */
  bearingSnap: 7,
  /** 地図の拡大率。min は日本全体が収まる値（mapZoom.min の単一ソース） */
  zoom: { min: 2.5, max: 18 },
  /** 名前付きの視点 */
  preset: {
    /** 真上から。data の既定 */
    top: { pitch: 0, bearing: 0 },
    /** 浅い斜め。全体の起伏をつかむ */
    oblique: { pitch: 35, bearing: -20 },
    /** 地図の立体表示（mapCamera.tilted の単一ソース） */
    tilted: { pitch: 55, bearing: -12 },
    /** 等角に近い斜め。行列の柱を比べる */
    iso: { pitch: 55, bearing: -45 },
    /** 正面。shape の正射影でのみ使う */
    front: { pitch: 90, bearing: 0 },
    /** 側面。shape の正射影でのみ使う */
    side: { pitch: 90, bearing: 90 },
    /** decor の既定。操作は受けない */
    hero: { pitch: 20, bearing: -24 },
  },
  /** 符号化ごとの投影。比べる・形を見るものは正射影（奥が縮まない） */
  projection: {
    compare: 'orthographic',
    shape: 'orthographic',
    progress: 'perspective',
    geo: 'perspective',
  },
} as const

/** 視点とデータの動きにかける時間（ms）と、自動の動きの速さの上限 */
export const spatialMotion = {
  /** 選んだ対象へ寄る */
  focus: 800,
  /** 既定の視点へ戻る */
  reset: 800,
  /** 真上と立体を切り替える */
  tilt: 900,
  /** 柱が立ち上がる */
  rise: 700,
  /** 柱を 1 本ずつずらして立てる間隔 */
  riseStagger: 40,
  /** 柱が沈む（rise × exitRatio。去るものは速く） */
  sink: 525,
  /** 立体から平面へ戻る（tilt × exitRatio） */
  flatten: 675,
  /** 動く対象にカメラが付いていく 1 回分 */
  follow: 400,
  /** 自動の視点移動の上限。これより長い移動はさせない */
  flyMax: 950,
  /** 退出は出現の 0.75 倍（motion.ts の原則と同じ） */
  exitRatio: 0.75,
  /** 遠すぎる移動の代わりに、結果の視点へ溶かして切り替える */
  crossfade: kazeDuration.short,
  /** 回転量がこれを超えたら飛ばずに crossfade する（90°/s で 1.2 秒ぶん） */
  crossfadeAboveDeg: 108,
  /** 道のりの最初の見せ方 */
  journeyIntro: 1200,
  /** 自動の回転の速さの上限（°/s） */
  maxRotateSpeed: 90,
  /** 自動の傾きの速さの上限（°/s） */
  maxPitchSpeed: 45,
} as const

/** 時間として使えるもの（速さ・比率を除く） */
export type SpatialDurationKind =
  | 'focus'
  | 'reset'
  | 'tilt'
  | 'rise'
  | 'riseStagger'
  | 'sink'
  | 'flatten'
  | 'follow'
  | 'flyMax'
  | 'crossfade'
  | 'journeyIntro'

/** 動きを減らす設定のときは移動を省く（0ms で結果へ切り替える） */
export const spatialDuration = (
  kind: SpatialDurationKind,
  reducedMotion: boolean
): number => (reducedMotion ? 0 : spatialMotion[kind])

/**
 * 慣性。パンにだけ付ける（MapLibre の既定と同じ曲線）。
 * 回転と傾きに慣性を付けると、手を離した後も視界が回り続けて酔う
 */
export const spatialInertia = {
  pan: {
    /** px/s */
    maxSpeed: 1400,
    /** px/s² */
    deceleration: 2500,
    linearity: 0.3,
    maxDuration: 600,
    easing: 'cubic-bezier(0, 0, 0.3, 1)',
  },
  rotate: null,
  pitch: null,
  /** ホイールの拡大を滑らかにする時間（ms） */
  wheelZoomSmoothing: 120,
} as const

/** 入力の割り当て */
export type SpatialPointerAction = 'pan' | 'rotate' | 'dolly' | 'none'

type PointerSlot =
  | 'primaryDrag'
  | 'secondaryDrag'
  | 'modifiedPrimaryDrag'
  | 'wheel'
  | 'touchOne'
  | 'touchTwo'

/** 動かし方ごとの割り当て */
const inputBindings = {
  map: {
    primaryDrag: 'pan',
    secondaryDrag: 'rotate',
    /** Ctrl / ⌘ + 主ボタン */
    modifiedPrimaryDrag: 'rotate',
    wheel: 'dolly',
    touchOne: 'pan',
    touchTwo: 'dolly',
  },
  orbit: {
    primaryDrag: 'rotate',
    secondaryDrag: 'pan',
    /** Shift + 主ボタン */
    modifiedPrimaryDrag: 'pan',
    wheel: 'dolly',
    touchOne: 'rotate',
    touchTwo: 'dolly',
  },
  /** 埋め込み時の上書き。修飾キー無しのホイールと 1 本指はページへ譲る */
  embedded: {
    wheel: 'none',
    touchOne: 'none',
  },
} as const satisfies Record<
  'map' | 'orbit',
  Record<PointerSlot, SpatialPointerAction>
> & { embedded: Partial<Record<PointerSlot, SpatialPointerAction>> }

/** ポインタとタッチの扱い */
export const spatialInput = {
  /** これ以上動いたらクリックではなくドラッグ（px） */
  pointerSlop: { mouse: 3, touch: 8 },
  /** 長押し（ms）。方位磁針の長押しで真上に戻す */
  longPress: 500,
  /**
   * 協調ジェスチャー。ページに埋め込んだ図はホイールと 1 本指をページの
   * スクロールに譲り、Ctrl/⌘ + ホイールと 2 本指でだけ動かす
   */
  cooperative: { embedded: true, fullscreen: false, hintMs: 1500 },
  /** ドラッグ中に端へ寄せたときの自動パン（領域 px、最大 px/s） */
  edgePan: { zone: 32, maxSpeed: 600 },
  /** ホイール 1 px あたりの拡大率（MapLibre の既定） */
  wheelZoomRate: 1 / 450,
  bindings: inputBindings,
} as const

/**
 * キーボード。map は MapLibre の KeyboardHandler と同じ値にする
 * （DS の操作と地図の操作で、同じキーの効きが変わらないように）
 */
export const spatialKeymap = {
  map: {
    /** 矢印キーで動かす量（px） */
    panStep: 100,
    /** Shift + ←→ で回す量 */
    bearingStep: 15,
    /** Shift + ↑↓ で傾ける量 */
    pitchStep: 10,
  },
  orbit: {
    /** ←→ で回す量 */
    rotateStep: 15,
    /** ↑↓ で傾ける量 */
    pitchStep: 10,
    /** Shift + 矢印で動かす量（px） */
    panStep: 100,
  },
  zoom: {
    in: ['+', '='],
    out: ['-', '_'],
    /** 1 回で寄る段数。+ は Shift で打つ配列が多いので、Shift で増やさない */
    step: 1,
  },
  reset: ['Home', '0'],
  frame: ['f', 'F'],
  next: [']'],
  prev: ['['],
  select: ['Enter', ' '],
  /** Esc を押すたびに 1 段ずつ戻す順 */
  escapeOrder: ['cancelDrag', 'clearSelection', 'exitFullscreen'],
  /** IME 変換中のキーは扱わない */
  ignoreWhileComposing: true,
} as const

/** 当たり判定（px）。見た目が小さくても押せる大きさを保証する */
export const spatialHit = {
  /** マウス・ペン */
  fine: 24,
  /** 指。touchTargets.minimum と同じ */
  coarse: 44,
  /** 候補がこの距離以内に複数あれば、どれを選ぶか尋ねる */
  disambiguateGap: 8,
  /** 画面外の対象を示す印 */
  offscreen: { edgeInset: 16, size: 24 },
} as const

/** 名札（px） */
export const spatialLabel = {
  /** 文字の下限。mapMarker.labelFontSize と同じ */
  minFontPx: 12,
  /** 数値の文字 */
  numberFontPx: 14,
  /** 縁取り */
  haloPx: 2,
  /** 背景とのコントラストの下限 */
  minContrast: 4.5,
  /** 名札を傾けてよい上限（度）。これを超えるなら正面を向ける */
  maxSkewDeg: 15,
  /** 同時に出す名札の上限 */
  maxLabels: 50,
  /** 遠くても縮めない（12px を割らせない） */
  sizeAttenuation: false,
  /** 重なったら優先度の低い方を畳む */
  overflow: 'declutter',
} as const

/** 強調 */
export const spatialEmphasis = {
  /** ホバー。輪郭だけで示し、浮かせない（浮くと高さ＝量に見える） */
  hover: { outline: 2, lift: 0 },
  /** 選択。mapMarker.stroke.selected の単一ソース */
  selected: { outline: 3.5 },
  /** 名札の補足を出すまで（ms） */
  tooltipDelay: 300,
  /** 隠れた部分の輪郭 */
  occluded: { opacity: 0.6, dash: [4, 3] },
  /** 選んだ対象を隠す手前の物体を、この濃さまで薄める */
  occluderFade: 0.3,
} as const

/**
 * 無照明の面係数。data は光を使わず、色にこの係数を掛けて面を描き分ける。
 * 状態色の明度差が保たれ、テーマを替えても読み方が変わらない
 */
export const spatialShade = {
  top: 1.0,
  /** 光の側の側面 */
  sideLit: 0.88,
  /** 影の側の側面 */
  sideShade: 0.76,
} as const

/** decor の光。方位・仰角は度、強さは mode 別 */
export const spatialLight = {
  /** 主光。画面の上手前から（elevation の「上からの光」と同じ物理） */
  key: {
    azimuth: 0,
    elevation: 60,
    intensity: { light: 1.0, dark: 0.55 },
    color: kazeTokens.color.washi,
  },
  /** 補助光 */
  fill: { azimuth: 180, elevation: 30, intensity: 0.25 },
  /** 縁の光。ダークで輪郭を拾う（elevation のリムライトと同じ考え） */
  rim: { azimuth: 180, elevation: 25, intensity: { light: 0, dark: 0.8 } },
  /** 空と地の環境光 */
  hemisphere: { intensity: { light: 0.6, dark: 0.35 } },
  /** 最も暗い面でも状態色が 3:1 を保つ環境光の下限 */
  ambientMin: 0.35,
  toneMapping: { decor: 'ACESFilmic', data: 'none' },
} as const

/** 影 */
export const spatialShadow = {
  /** 落ち影 */
  cast: {
    opacity: { light: 0.18, dark: 0.45 },
    /** 影の解像度（tier 別）。low は落ち影を描かない */
    mapSize: { high: 2048, medium: 1024, low: 0 },
    rgb: kazeTokens.shadowRgb,
  },
  /** 接地影 */
  contact: {
    opacity: { light: 0.25, dark: 0.5 },
    /** ぼかしは物体の浮き（offset）の 2.5 倍（elevation の遠方影と同じ比） */
    blurRatio: 2.5,
  },
} as const

/** 材質。金属感と透過は使わない（墨と和紙の世界観） */
export const spatialMaterial = {
  washi: { roughness: 0.9, metalness: 0 },
  /** 墨。輪郭線を伴う */
  sumi: { roughness: 0.7, metalness: 0, edge: true },
  /** 霞。奥に敷く薄い層。深度を書かない */
  kasumi: { opacity: { min: 0.12, max: 0.24 }, depthWrite: false },
  maxMetalness: 0.1,
  transmission: false,
} as const

/** 奥行き */
export const spatialDepth = {
  /** 重なりの順（大きいほど手前）。mapTokens の「対象→名札→経路→柱→地」と同じ */
  layer: {
    backdrop: 0,
    ground: 10,
    column: 20,
    route: 30,
    label: 40,
    target: 50,
    overlay: 100,
  },
  /** 霧（シーン半径の倍率）。decor のみ */
  fog: { near: 1.5, far: 4, maxOpacity: 0.4, intent: 'decor' },
  /** 被写界深度。data では使わない。decor は背景層を 6px までぼかす */
  dof: { data: false, decorMaxBlurPx: 6 },
} as const

/** decor（CSS 3D と WebGL の意匠） */
export const spatialDecor = {
  /** CSS の perspective（px） */
  perspective: 1000,
  /** 文字を載せた面を傾けてよい上限（度） */
  tiltText: 4,
  /** 絵だけの面を傾けてよい上限（度） */
  tiltArt: 6,
  /** 浮かせる量（px） */
  lift: 8,
  /** 層どうしの奥行き（px）。5 層重ねても最奥の縮みが 2 割未満に収まる */
  layerGap: 46,
  /** 元へ戻る時間（ms） */
  returnMs: kazeDuration.long,
  /** 視差。ポインタ（px）とスクロールに対する比 */
  parallax: { pointerPx: 8, scrollRatio: 0.15 },
  /** 待機中の回転（°/s）の上限 */
  maxRotateDegPerSec: 4,
  /** 1 周期の下限（ms）。これより速く繰り返さない */
  minLoopMs: 12000,
  /** 動き始めてからこの時間で止める（ms） */
  autoStopMs: 5000,
  /** 1 viewport に置ける数 */
  maxPerViewport: 1,
  /** 文字の背後に来る要素の不透明度の上限 */
  behindTextMaxOpacity: 0.24,
  /** 間引いた描画の fps */
  fps: 30,
  /** 意匠に使わない色（状態と警告に予約されている） */
  forbiddenColors: ['beni', 'success', 'warning', 'error', 'info'],
  easing: kazeEasing.enter,
} as const

/** 描画の段（RenderTier ごと） */
export const spatialTier = {
  tiers: {
    high: { dprMax: 2, antialias: true, decor: 'webgl', data: 'webgl' },
    medium: { dprMax: 1.5, antialias: true, decor: 'webgl', data: 'webgl' },
    low: { dprMax: 1, antialias: false, decor: 'css', data: 'webgl' },
    off: { dprMax: 1, antialias: false, decor: 'poster', data: 'flat' },
  },
  /** 格下げの条件 */
  downgrade: {
    /** この fps を下回り続けたら 1 段下げる */
    minFps: 24,
    sustainMs: 2000,
    /** 論理コア数がこれ以下なら low */
    maxCores: 2,
    /** メモリ（GB）がこれ以下なら low */
    maxMemoryGb: 2,
    /** 電池がこれ未満で充電していなければ low */
    minBattery: 0.2,
    /** Save-Data のときは low */
    saveData: true,
  },
  /** 同時に生かす WebGL の canvas の上限 */
  maxLiveContexts: 2,
} as const

/** ソフトウェア描画の renderer 名（low に落とす） */
export const SOFTWARE_RENDERER_PATTERN =
  /swiftshader|llvmpipe|softpipe|software|basic render|mesa offscreen/i

/** tier を固定する localStorage のキー（検査・不具合の再現用） */
export const TIER_OVERRIDE_KEY = 'kaze:3d-tier'

/** tier を固定する URL のパラメータ（?3d=off など） */
export const TIER_OVERRIDE_PARAM = '3d'

/** 製品ごとの世界観を担う基本立体 */
export const spatialWorld = {
  kaze: 'sphere',
  eats: 'cube',
  logistics: 'tetrahedron',
  neutral: 'cylinder',
} as const

/** 幅がこれ未満の画面では、立体を選べても平面で描く */
export const spatialBreakpoint = {
  flatBelowPx: 480,
} as const

/**
 * CSS 3D の変数。DepthStack / DepthCard などが参照する。
 * reduced のときは動きに関わる値（傾き・浮き・視差・戻り）を 0 にする。
 * perspective と層の間隔は形なので残す。
 */
export const createSpatialCssVars = (
  reducedMotion: boolean
): Record<string, string> => {
  const motion = (value: number, unit: string) =>
    `${reducedMotion ? 0 : value}${unit}`
  return {
    '--kaze-3d-perspective': `${spatialDecor.perspective}px`,
    '--kaze-3d-tilt-text': motion(spatialDecor.tiltText, 'deg'),
    '--kaze-3d-tilt-art': motion(spatialDecor.tiltArt, 'deg'),
    '--kaze-3d-lift': motion(spatialDecor.lift, 'px'),
    '--kaze-3d-parallax': motion(spatialDecor.parallax.pointerPx, 'px'),
    '--kaze-3d-layer-gap': `${spatialDecor.layerGap}px`,
    '--kaze-3d-return': motion(spatialDecor.returnMs, 'ms'),
  }
}
