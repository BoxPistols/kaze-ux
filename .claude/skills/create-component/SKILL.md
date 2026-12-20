---
name: create-component
description: Kaze DS準拠の新コンポーネントをscaffold。ファイル・Story・メタデータ・テストを一括生成
user_invocable: true
---

# /create-component

新しいコンポーネントを Kaze Design System の規約に従って scaffold する。

## 使い方

```
/create-component Button
/create-component ServiceCard --category=UI
/create-component DateRangePicker --category=Form
```

## 生成ファイル

引数 `ComponentName` から以下を生成:

1. `src/components/ui/{componentName}/{componentName}.tsx` — コンポーネント本体
2. `src/stories/04-Components/UI/{ComponentName}/{ComponentName}.stories.tsx` — Storybook Story
3. story から取れない記述（禁止事項・アクセシビリティ要件・sample）がある場合だけ
   `metadata/curated.json` に追記し、`pnpm export-metadata` で `metadata/components.json` を再生成する
4. テストが必要な場合: `src/components/ui/{componentName}/__tests__/{componentName}.test.tsx`

3D の部品（立体で見せるもの）は置き場所と作り方が違う。下の「3D の部品」を見る。

## 規約

生成コードは以下に従う:

- `foundations/prohibited.md` の全ルール
- `CLAUDE.md` の Key Rules
- plain function + typed props（React.FC 禁止）
- `export const`（default export 禁止）
- セミコロンなし / シングルクォート
- MUI sx prop + Tailwind クラスのハイブリッド
- `aria-*` 属性を適切に付与

## テンプレート

```tsx
// src/components/ui/{componentName}/{componentName}.tsx
import { Box } from '@mui/material'

import type { SxProps, Theme } from '@mui/material'

interface {ComponentName}Props {
  // props
  sx?: SxProps<Theme>
}

export const {ComponentName} = ({ sx, ...props }: {ComponentName}Props) => {
  return (
    <Box sx={sx} {...props}>
      {/* component content */}
    </Box>
  )
}
```

## メタデータ（components.json は手で書かない）

`metadata/components.json` は生成物で、**story を足せば自動で載る**
（`pnpm export-metadata`）。手で追記しても次の生成で消え、鮮度チェックで CI が落ちる。

story から取れないものだけを `metadata/curated.json` の `components` に足す。
**キーは生成キーに一致させる**（部品名を camelCase にしたもの。名前で寄せると別部品に重なる）。

```json
{
  "components": {
    "{componentName}": {
      "accessibility": ["aria-label必須"],
      "prohibited": ["React.FC使用禁止"],
      "sample": "<{ComponentName} />"
    }
  }
}
```

```bash
pnpm export-metadata   # metadata/components.json を再生成
```

## 3D の部品

先に [foundations/spatial_design.md](../../../foundations/spatial_design.md) と
[design_philosophy.md の「空間（3D）の構造」](../../../foundations/design_philosophy.md) を読む。
禁止パターンは [prohibited.md](../../../foundations/prohibited.md) の S01〜S13。

### 置き場所（二層）

| 層       | 場所                                                             | three |
| -------- | ---------------------------------------------------------------- | ----- |
| DOM の殻 | `src/components/spatial/{core,columns,journey,container,decor}/` | 不可  |
| runtime  | `src/components/spatial/three/scenes/{ComponentName}Scene.tsx`   | 可    |
| Story    | `src/stories/04-Components/Spatial/{ComponentName}.stories.tsx`  | —     |

- 殻は平面表示・キーボード・読み上げ・DOM の等価物を持つ。three を import しない（ESLint が止める）
- runtime は公開入口（`src/index.ts` / `src/components/index.ts`）から export しない
- `intent`（`'data' | 'decor'`）は必ず名乗る。既定値は持たせない
- 値は `spatialTokens` / `spatialMath` から引く。pitch・FOV・時間・色を直書きしない
- 文言は `useDsMessages().spatial` から引く

### 殻のテンプレート（data）

```tsx
// src/components/spatial/{area}/{componentName}.tsx
import { lazy } from 'react'

import { SceneFrame } from '../core'

import type { SpatialItem } from '../../../types/spatial'
import type { ReactNode } from 'react'

// runtime へは PURE 付きの lazy だけで繋ぐ（S11）。無いと殻ごと tree-shaking できない
const {ComponentName}Scene = /* @__PURE__ */ lazy(() =>
  import('../three/scenes/{ComponentName}Scene').then((m) => ({
    default: m.{ComponentName}Scene,
  }))
)

interface {ComponentName}Props {
  title: string
  /** 1 文の要約。読み上げと表の caption に使う */
  summary: string
  items: SpatialItem[]
  viewId: string
  /** 平面の表示（既定）。表・SVG など */
  flat: ReactNode
}

// 既定は平面。立体は利用者が選んだときだけ読む（S03）
export const {ComponentName} = ({
  title,
  summary,
  items,
  viewId,
  flat,
}: {ComponentName}Props) => (
  <SceneFrame
    intent='data'
    encoding='compare'
    title={title}
    summary={summary}
    items={items}
    viewId={viewId}
    flat={flat}
    renderSpatial={() => <{ComponentName}Scene items={items} />}
  />
)
```

`SceneFrame` の正確な props は `src/components/spatial/core` の型が正。型が合わなければ型に従う。

### runtime のテンプレート

```tsx
// src/components/spatial/three/scenes/{ComponentName}Scene.tsx
// data は無照明（MeshBasicMaterial + spatialShade）、toneMapped=false、InstancedMesh で 1 draw call
// Canvas は frameloop='demand'（S12）。文字は Label3D（DOM）で出し、drei の Text は使わない（S02 / S10）
export const {ComponentName}Scene = ({ items }: { items: SpatialItem[] }) => {
  // ...
}
```

### 3D の部品で必ず確かめること

- 既定が平面で、表（`SceneObjectList`）と要約が出る
- WebGL が無い・tier off・`forced-colors`・幅 480 未満で平面と表に戻り、理由が出る
- reduced motion で視点の移動・柱の立ち上がりが 0ms になる
- キーボードだけで巡回・選択・リセットができる（Tab で 1 停止、`]` / `[` / Enter / Home）
- decor は `aria-hidden` で、Tab で止まらず、5 秒で動きが止まる
- `pnpm check:3d-boundary` と `pnpm check:rules` が通る
