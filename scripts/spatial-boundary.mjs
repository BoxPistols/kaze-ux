/**
 * 3D（three.js / WebGL）の境界 — **単一ソース。**
 *
 * ここを見る側は 4 つある。片方だけ更新されて食い違うことがないよう、
 * 表はこのファイルにだけ書く。
 * - `eslint.config.js`: three の値 import を runtime の外で error にする
 * - `scripts/check-3d-boundary.mjs`: 依存グラフを辿って、入口から three に
 *   静的に届かないことを確かめる（apps も対象）
 * - `scripts/check-3d-bundle.mjs`: dist の初期チャンクに three が 0 バイトか
 * - `scripts/check-3d-render.mjs`: 実ブラウザでの描画検査
 *
 * ## 二層の構成
 *
 * - DOM の殻: `src/components/spatial/{core,columns,journey,container,decor}`
 *   three を import しない。平面表示・キーボード代替・DOM の等価物を持つ
 * - runtime: `src/components/spatial/three`
 *   three を import してよいのはここだけ。公開入口からは export しない
 *
 * 殻から runtime へは次の形の動的 import だけで繋ぐ。
 *
 *   const X = /* @__PURE__ *\/ lazy(() =>
 *     import('../three/scenes/X').then((m) => ({ default: m.X }))
 *   )
 *
 * `@__PURE__` が無いと、殻を import しただけで lazy() の呼び出しが
 * 副作用扱いになり、tree-shaking で殻ごと落とせなくなる。
 */

/**
 * 値として import してよいのが runtime だけのパッケージ。
 *
 * ESLint の `patterns.group`（gitignore 形式）にそのまま渡せる書き方にする。
 * `three/*` は `three/examples/jsm/...` のような深い参照も含めるため、
 * 判定関数 `isRuntimePackage` では前方一致で見る。
 */
export const RUNTIME_PACKAGES = [
  'three',
  'three/*',
  '@react-three/*',
  'camera-controls',
  'three-stdlib',
  'maath',
  '@react-spring/three',
]

/** three を import してよい唯一のディレクトリ（リポジトリルートからの相対） */
export const RUNTIME_DIR = 'src/components/spatial/three'

/**
 * runtime の中でも使わない drei の部品。
 *
 * - Text / Text3D: フォントを外部から取る。文字は DOM で出す（読み上げ・拡大のため）
 * - Environment / Stage / Cloud / Clouds: CDN の HDR・テクスチャを取りに行く
 * - useKTX2 / Matcap / NormalTexture: CDN の変換器・テクスチャを取りに行く
 * - useDetectGPU: detect-gpu が CDN のベンチマーク表を取りに行く。
 *   tier 判定は DS 側（WebGL の判定 + ソフトウェアレンダラー検出）で行う
 */
export const BANNED_DREI_IMPORTS = [
  'Text',
  'Text3D',
  'Environment',
  'Stage',
  'Cloud',
  'Clouds',
  'useKTX2',
  'MatcapTexture',
  'useMatcapTexture',
  'NormalTexture',
  'useNormalTexture',
  'useDetectGPU',
]

/**
 * 初期チャンクの入口。ここから**静的な** import だけで three / runtime に
 * 届いてはいけない（動的 import の辺は遅延読み込みなので辿らない）。
 *
 * `apps/*` は glob。検査側で展開する。
 */
export const ENTRY_FILES = [
  'src/index.ts',
  'src/main.tsx',
  'apps/*/src/main.tsx',
  '.storybook/preview.tsx',
]

/** lock の中で 1 版だけに解決されていなければならないパッケージ */
export const SINGLE_VERSION_PACKAGES = [
  'three',
  '@react-three/fiber',
  'camera-controls',
]

/**
 * manualChunks を探す設定ファイル（glob を含む）。
 *
 * manualChunks で three を 1 チャンクにまとめると、そのチャンクが入口から
 * 静的に import され、初期読み込みに three が乗る（実測で確認済み）。
 */
export const BUILD_CONFIG_FILES = [
  'vite.config.ts',
  'apps/*/vite.config.ts',
  '.storybook/main.cjs',
]

/**
 * Vite の resolve.dedupe。three が 2 つ読み込まれると
 * 「Multiple instances of Three.js」と instanceof の失敗が起きる。
 */
export const THREE_DEDUPE = ['three', '@react-three/fiber']

/**
 * Vite の optimizeDeps.include（dev の事前バンドル）。
 * 遅延読み込みの時点で初めて発見されると、dev サーバーが依存を組み直して
 * ページを再読み込みする。本番ビルドのチャンク分割には影響しない。
 */
export const THREE_OPTIMIZE_DEPS = [
  'three',
  '@react-three/fiber',
  '@react-three/drei',
  'camera-controls',
]

/** ライブラリモードで利用側に持たせる（同梱しない）もの */
export const THREE_EXTERNAL = [
  'three',
  /^three\//,
  /^@react-three\//,
  'camera-controls',
  'three-stdlib',
]

/** bare specifier が runtime 専用パッケージか */
export const isRuntimePackage = (spec) =>
  spec === 'three' ||
  spec.startsWith('three/') ||
  spec.startsWith('@react-three/') ||
  spec === 'camera-controls' ||
  spec.startsWith('camera-controls/') ||
  spec === 'three-stdlib' ||
  spec.startsWith('three-stdlib/') ||
  spec === 'maath' ||
  spec.startsWith('maath/') ||
  spec === '@react-spring/three'

/** eslint / 検査スクリプトの双方で使うエラーメッセージ */
export const SPATIAL_BOUNDARY_MESSAGE =
  'three / @react-three/* を値として import してよいのは ' +
  `${RUNTIME_DIR} の中だけです。DOM の殻からは ` +
  "/* @__PURE__ */ lazy(() => import('../three/scenes/X')) で遅延読み込みしてください。" +
  '型だけなら import type を使えます。境界の定義は scripts/spatial-boundary.mjs にあります。'

export const BANNED_DREI_MESSAGE =
  'この drei 部品は使いません（外部ネットワークの資産を取りに行く、または文字を canvas に焼く）。' +
  '一覧と理由は scripts/spatial-boundary.mjs の BANNED_DREI_IMPORTS にあります。'
