---
name: design-review
description: Kaze Design System 準拠チェック。コード/ファイルを DS ルールに照合し、違反を検出・修正提案する
user_invocable: true
---

# /design-review

指定されたファイルまたはコードスニペットを Kaze Design System のルールに照合し、違反を検出する。

## 使い方

```
/design-review src/pages/SomePage.tsx
/design-review src/components/ui/NewComponent.tsx
```

## 手順

1. 対象ファイルを読み込む
2. `foundations/prohibited.md` の禁止パターン一覧を参照する
3. `metadata/components.json` のコンポーネント仕様を参照する
4. 以下のカテゴリで違反をチェックする:
   - **コンポーネント**: React.FC 使用、旧 Grid API、export default 等
   - **カラー**: ハードコード色値、text-black 等
   - **タイポグラフィ**: px 直書き、非標準フォント
   - **スペーシング**: 奇数 px、gap 直接指定
   - **レイアウト**: position:fixed、z-index 任意値
   - **アクセシビリティ**: aria-label 欠如、alt なし、outline:none
   - **AI 生成パターン**: カラーバー装飾、過度なグラデーション
   - **空間（3D）**: S01〜S13（下の「3D の照合」）
5. 違反を重大度で分類する:
   - **Critical**: アクセシビリティ違反、React.FC 使用、
     S01（three の境界）/ S03（data の既定が立体・等価物なし）/ S09（スクロールの乗っ取り）/ S11（初期チャンクに three）
   - **Major**: ハードコード色値、旧 API 使用、
     S02 / S04 / S05 / S06 / S07 / S08 / S10 / S12 / S13
   - **Minor**: スペーシング、命名規則
   - **Info**: 推奨事項
6. `references/report-template.md` の形式でレポートを出力する

## 3D の照合（S01〜S13）

3D を含むファイル（`SceneFrame` / `Columns3D` / `JourneyScene` / `ContainerView3D` /
`DecorStage` / `DepthStack` / `DepthCard` / `Map3D` / three・@react-three の import）があれば、
次を確かめる。根拠は `foundations/spatial_design.md`、規則の全文と強制手段は
`foundations/prohibited.md` の「空間（3D）」。

| ID  | 見ること                                                                                                                                                    |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| S01 | three / @react-three/* / camera-controls を `src/components/spatial/three` の外で値として import していない                                                 |
| S02 | drei の Text / Text3D / Environment / Stage / Cloud(s) / useKTX2 / Matcap / NormalTexture / useDetectGPU を使っていない                                     |
| S03 | data（情報の立体）の既定が平面で、表・一覧・要約（DOM の等価物）がある                                                                                      |
| S04 | 高さで量を示すとき、数値を名札と表に添えている                                                                                                              |
| S05 | 意匠に状態色（成功・警告・エラー・情報・紅）・数値・文字・フォーカス・読み上げ名が無い                                                                      |
| S06 | 意匠がフォーム・表・設定・ダイアログ・地図の中に無い。焦点の意匠は 1 viewport に 1 つ。置き場所の表（`design_philosophy.md`「空間（3D）の構造」）にある面か |
| S07 | pitch 60° 以下、FOV は `spatialCamera.fov`、ロール 0、回転と傾きに慣性なし、data に自動回転なし                                                             |
| S08 | reduced motion で視点の移動・慣性・視差・柱の立ち上がり・意匠の動きが止まる                                                                                 |
| S09 | ページに埋め込んだ 3D がホイール・1 本指を奪わない（協調ジェスチャー）                                                                                      |
| S10 | 文字が WebGL の中に無い（`Label3D` の DOM で出す）                                                                                                          |
| S11 | `manualChunks` が無く、runtime は `/* @__PURE__ */ lazy()` だけで読む                                                                                       |
| S12 | `frameloop='always'` が無い                                                                                                                                 |
| S13 | アプリに視点・時間・色の直値が無い。`NavigationControl` ではなく `ViewControls`。ロゴは平面                                                                 |

機械で数えられる分は先に走らせ、結果をレポートに含める。

```bash
pnpm check:rules         # S02 / S07 / S10 / S11 / S12 / S13 の書かれた値
pnpm check:3d-boundary   # S01 / S11（依存グラフを辿る）
```

## 参照ファイル

- `foundations/spatial_design.md`: 3D の指針（インタラクション・人間工学・デザイニング）

- `foundations/prohibited.md`: 禁止パターン SSOT
- `metadata/components.json`: コンポーネント仕様
- `references/checklist.md`: チェック項目一覧
- `references/severity.md`: 重大度ルール
- `references/report-template.md`: レポートテンプレート
