# Kaze Design System — 禁止パターン

**この表は生成物です。** 手で編集せず `scripts/lib/ds-rules.mjs` を直して
`pnpm export-rules` を実行してください。

AI コード生成・手動実装の両方で準拠するルール。**「強制」の列が、
そのルールを実際に止めるものです。** ここが「なし」のルールは、
書いてあるだけで破っても気づけません。

違反の実数は `pnpm check:rules` が数えます（18 件は
機械的に測れます。残りは実描画の gate か、測れないもの）。

## コンポーネント

| ID  | 禁止                                                          | 代わりに                                             | 強制                                      | 自動計測      |
| --- | ------------------------------------------------------------- | ---------------------------------------------------- | ----------------------------------------- | ------------- |
| C01 | `React.FC` / `FC` / `FunctionComponent`                       | plain function + typed props                         | .husky/pre-commit                         | `check:rules` |
| C02 | `<Grid item xs={12}>`（MUI v6 以前の API）                    | `<Grid size={{ xs: 12 }}>`                           | check:rules（CI）/ check_rule（MCP）      | `check:rules` |
| C03 | `export default`                                              | `export const` で named export                       | ESLint `kaze/named-exports-only`（error） | `check:rules` |
| C04 | セミコロン                                                    | Prettier 設定で省略                                  | prettier（pre-commit / CI）               | —             |
| C05 | ダブルクォート（文字列）                                      | シングルクォート                                     | prettier（pre-commit / CI）               | —             |
| C06 | `any` 型                                                      | 具体的な型（strict mode）                            | CI（quality-check.yml の grep）           | `check:rules` |
| C07 | `window.confirm()` / `window.alert()`                         | `ConfirmDialog`                                      | check:rules（CI）/ check_rule（MCP）      | `check:rules` |
| C08 | アプリから MUI の UI 部品を直 import（DS に同等品があるもの） | DS の同等品（対応表は `scripts/ds-equivalents.mjs`） | ESLint `kaze/ds-first`（error）           | —             |

## カラー

| ID  | 禁止                                                      | 代わりに                                                | 強制                                   | 自動計測 |
| --- | --------------------------------------------------------- | ------------------------------------------------------- | -------------------------------------- | -------- |
| K01 | ハードコードした色値                                      | `primary.main` 等のトークン参照 / `--color-*`           | **なし**                               | —        |
| K02 | 面の色を文字色に流用する（`primary.main` を文字に使う等） | 前景用の `primary.textContrast` / `--color-primary-ink` | check:a11y（実描画のコントラスト測定） | —        |
| K03 | `--color-*` を index.css に手打ちする                     | テーマから生成（`createCssVars`）                       | app-themes.test.ts                     | —        |

## タイポグラフィ

| ID  | 禁止                             | 代わりに                             | 強制                                                  | 自動計測      |
| --- | -------------------------------- | ------------------------------------ | ----------------------------------------------------- | ------------- |
| T01 | 12px 未満のフォントサイズ        | 最小 12px                            | check:typo（実描画の測定） / check_rule（書かれた値） | `check:rules` |
| T02 | 400 / 700 以外のフォントウェイト | 400 か 700。中間のウェイトは使わない | check:typo（実描画の測定） / check_rule（書かれた値） | `check:rules` |

## アクセシビリティ

| ID  | 禁止                                     | 代わりに                                                | 強制                                 | 自動計測      |
| --- | ---------------------------------------- | ------------------------------------------------------- | ------------------------------------ | ------------- |
| A01 | 24x24 未満の操作対象                     | WCAG 2.2 SC 2.5.8。inline-flex + minHeight で確保       | check:a11y（実描画の寸法測定）       | —             |
| A02 | 本文で 4.5:1 未満のコントラスト          | 淡い面に置くなら `textContrast` 系                      | check:a11y（3 テーマで測定）         | —             |
| A03 | `outline: none` でフォーカスリングを消す | `focus-visible` で出し直す                              | check:rules（CI）/ check_rule（MCP） | `check:rules` |
| A04 | 色だけで状態を伝える                     | アイコン・テキストを併用                                | **なし**                             | —             |
| A05 | アイコンだけのボタンに読み上げ名が無い   | aria-label / aria-labelledby / title のいずれかを付ける | check:rules（CI）/ check_rule（MCP） | `check:rules` |
| A06 | `<img>` に alt が無い                    | 内容を説明する alt。装飾なら `alt=""`                   | check:rules（CI）/ check_rule（MCP） | `check:rules` |

## AI 生成

| ID   | 禁止                                             | 代わりに                               | 強制                                 | 自動計測      |
| ---- | ------------------------------------------------ | -------------------------------------- | ------------------------------------ | ------------- |
| AI01 | カード上部の意味の無いカラーバー装飾             | 置かない                               | **なし**                             | —             |
| AI02 | 過度なグラデーション背景 / 紫・ピンク系          | ブランドはブルー系                     | **なし**                             | —             |
| AI03 | カードに `rounded-full`                          | テーマの borderRadius トークン         | check_rule                           | `check:rules` |
| AI04 | 角丸と、片側だけの太い（2px 以上）ボーダーの併用 | 全周を細い線で囲むか、面の色で区別する | check:rules（CI）/ check_rule（MCP） | `check:rules` |

## 空間（3D）

| ID  | 禁止                                                                                                                                                                       | 代わりに                                                                                                                                                       | 強制                                                                                                                        | 自動計測      |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- | ------------- |
| S01 | `three` / `@react-three/*` / `camera-controls` を `src/components/spatial/three` の外で値として import する                                                                | DS の空間部品（`SceneFrame` / `Columns3D` / `JourneyScene` / `DecorStage` 等）を使う。殻から runtime へは `/* @__PURE__ */ lazy(() => import(...))` だけで繋ぐ | ESLint `kaze/spatial-runtime-boundary`（error）/ check:3d-boundary（apps も対象）/ check:3d-bundle（初期チャンク 0 バイト） | —             |
| S02 | drei の `Text` / `Text3D` / `Environment` / `Stage` / `Cloud(s)` / `useKTX2` / `Matcap` / `NormalTexture` / `useDetectGPU`（外部の資産を取りに行く・文字を canvas に焼く） | 文字は DOM（`Label3D`）、光は `KazeLighting`、tier は DS の判定（`useRenderTier`）                                                                             | ESLint `kaze/spatial-no-banned-drei`（error）/ check:rules（CI）/ check_rule（MCP）/ check:3d-render（外部通信 0 件）       | `check:rules` |
| S03 | 情報の立体（`intent: data`）の既定を立体にする / DOM の等価物（表・一覧・要約）を持たない                                                                                  | 既定は平面。立体は使う人が選ぶ。`SceneFrame` の data は `flat` / `items` / `summary` を必須にしている                                                          | 等価物: `SceneFrame` の型（tsc）。既定の立体: 止めるものなし（レビュー）                                                    | —             |
| S04 | 高さ（奥行き・大きさ）だけで量を示す                                                                                                                                       | 数値を名札と表に必ず添える。0 は台座、欠損は破線の枠で区別する（`Columns3D` / `useMapColumns` は自動で付ける）                                                 | **なし**                                                                                                                    | —             |
| S05 | 意匠（`intent: decor`）に状態色（成功・警告・エラー・情報・紅）・数値・文字・フォーカス・読み上げ名を持たせる                                                              | 意匠は墨・和紙・浅葱と primary の淡色だけ。`aria-hidden` / `pointer-events: none` / tabIndex なし                                                              | `DecorStage` / `DepthStack` の型（色・children・ラベルの prop が無い。tsc）/ decor 部品のテスト（禁止色・aria-hidden）      | —             |
| S06 | 作業面（フォーム・表・設定・ダイアログ・地図の中）に意匠を置く / 焦点になる意匠を 1 viewport に 2 つ以上置く                                                               | 置いてよい場所の表（`foundations/design_philosophy.md`「空間（3D）の構造」）に限る                                                                             | canvasBudget（WebGL の意匠は同時に 1 つ。超えたら静止画に戻す）。置き場所は止めるものなし（レビュー）                       | —             |
| S07 | pitch 60° 超 / FOV を 36.87° から変える（30〜45° の外）/ ロール / 回転と傾きの慣性 / 情報の立体の自動回転                                                                  | `spatialCamera` / `spatialInertia` を参照し、視点は `clampCamera` で縛る                                                                                       | `clampCamera`・`cameraReducer`（DS 部品の中）/ check:rules（書かれた maxPitch・fov・autoRotate）/ check_rule（MCP）         | `check:rules` |
| S08 | `prefers-reduced-motion` のときに視点の移動・慣性・視差・柱の立ち上がり・意匠の動きを残す                                                                                  | `spatialDuration(kind, reduced)` で 0ms にし、結果へ直接切り替える。高さ・陰影・遮蔽は残す                                                                     | check:3d-render（reduced で意匠の canvas が無く、切替が即時か）。自前の実装は止めるものなし                                 | —             |
| S09 | ページに埋め込んだ 3D が修飾キーなしのホイール・1 本指のドラッグを奪う（スクロールの乗っ取り）                                                                             | 協調ジェスチャー（`SceneViewport` の既定）。Ctrl/⌘ + ホイールと 2 本指でだけ動かす                                                                             | **なし**                                                                                                                    | —             |
| S10 | 文字を WebGL の中に描く（`TextGeometry` / `FontLoader` / テクスチャに焼いた文字）                                                                                          | 名札は DOM のビルボード（`Label3D`）。12px 以上で、遠くても縮めない                                                                                            | check:rules（CI）/ check_rule（MCP）/ S02 の ESLint                                                                         | `check:rules` |
| S11 | `manualChunks` で three をまとめる / runtime を静的に、または `@__PURE__` 無しの `lazy()` で読む                                                                           | `/* @__PURE__ */ lazy(() => import('../three/scenes/X').then((m) => ({ default: m.X })))`                                                                      | check:3d-boundary（manualChunks・PURE の無い lazy・静的な経路）/ check:3d-bundle / check:rules（CI）/ check_rule（MCP）     | `check:rules` |
| S12 | `frameloop='always'`（操作が無くても描き続ける）                                                                                                                           | `frameloop='demand'` と `invalidate()`。意匠は 30fps に間引き、5 秒で `'never'`                                                                                | check:rules（CI）/ check_rule（MCP）/ check:3d-render（静止中に draw が増えない）                                           | `check:rules` |
| S13 | アプリに視点・時間・色の直値を持つ / ライブラリ既定の操作 UI（MapLibre の `NavigationControl`）を置く / ロゴを立体にする                                                   | `spatialTokens` / `mapTokens` を参照し、`ViewControls` を置く。ロゴは平面のまま、世界観は基本立体（`spatialWorld`）で出す                                      | `NavigationControl`: check:rules（CI）/ check_rule（MCP）。直値とロゴ: 止めるものなし（レビュー）                           | `check:rules` |

## 止めるものが無いルール

**黙って減らさないために明示する。** 以下は方針として書いてあるだけで、
破っても検出されません。守るかどうかはレビューに依存します。

- **K01** ハードコードした色値
- **A04** 色だけで状態を伝える
- **AI01** カード上部の意味の無いカラーバー装飾
- **AI02** 過度なグラデーション背景 / 紫・ピンク系
- **S04** 高さ（奥行き・大きさ）だけで量を示す
- **S09** ページに埋め込んだ 3D が修飾キーなしのホイール・1 本指のドラッグを奪う（スクロールの乗っ取り）

意匠に関するもの（AI 生成で出やすい装飾など）は、機械的に判定すると
誤検出のほうが多くなるため意図的に検出器を付けていません。
