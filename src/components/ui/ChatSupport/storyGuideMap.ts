/**
 * 各Storybookページの解説データ
 * ChatSupportが「今見ている画面」の文脈で回答するために使用
 *
 * 方針:
 * - 実際のソースコード（theme.ts, colorToken.ts 等）に基づくデータを含める
 * - MUI公式ドキュメントURLを含める
 * - 汎用的な説明ではなく、プロジェクト固有の情報を優先する
 */

export interface StoryGuideEntry {
  /** ページの要約（1-2文） */
  summary: string
  /** 実装の具体的な情報（コード参照先、実際の値など） */
  codeContext: string[]
  /** MUI公式ドキュメント等の関連URL */
  references?: string[]
  /** 関連するStorybookページ */
  related?: string[]
}

/**
 * story title をキーにしたガイドマップ
 * title は Storybook meta の title（例: "Guide/Introduction"）
 */
export const STORY_GUIDE_MAP: Record<string, StoryGuideEntry> = {
  // --- Guide ---
  'Guide/Introduction': {
    summary:
      'デザインシステムの入口。Storybookの基本操作とプロジェクト概要を説明する。',
    codeContext: [
      'テーマ定義: src/themes/theme.ts（lightTheme / darkTheme）',
      'Storybook設定: .storybook/preview.tsx でテーマ切替・デコレータ定義',
      'ツールバーの Theme ボタンで Light/Dark 切替可能',
    ],
    related: ['Guide/How to Use', 'Guide/For Designers'],
  },
  'Guide/How to Use': {
    summary:
      'Storybookの操作方法。サイドバー、Canvas、Controls、Docsの使い方。',
    codeContext: [
      'ストーリーファイル: src/stories/**/*.stories.tsx',
      'args / argTypes でControlsパネルの項目が決まる',
      'parameters.layout で Canvas のレイアウトを制御',
    ],
    references: ['https://storybook.js.org/docs/writing-stories'],
    related: ['Guide/Introduction'],
  },
  'Guide/MUI + Tailwind CSS': {
    summary:
      'MUI v7 と Tailwind CSS の統合。CSS変数による連携と使い分けルール。',
    codeContext: [
      'CSS変数定義: src/index.css の :root / .dark',
      'Tailwind設定: tailwind.config.js でCSS変数を参照',
      'MUIテーマ: src/themes/theme.ts でパレット定義',
      'cn()ユーティリティ: src/utils/className.ts（clsx + tailwind-merge）',
      'ルール: MUIコンポーネント→sx prop / 純HTML→Tailwind className / 混在禁止',
    ],
    references: [
      'https://mui.com/system/getting-started/the-sx-prop/',
      'https://tailwindcss.com/docs/configuration',
    ],
    related: ['Guide/HTML CSS Basics', 'Design Tokens/Spacing'],
  },
  'Guide/Material Design': {
    summary: 'Material Designの3原則と本プロジェクトでの適用。',
    codeContext: [
      'Elevation: MUI Paper elevation={0-24}。本テーマではCard=0、Dialog=24',
      'スペーシング: theme.spacing(n) = n*4px。p:2 = 8px',
      'Ripple: MUI ButtonBase に内蔵。disableRipple で無効化可',
    ],
    references: [
      'https://m3.material.io/',
      'https://mui.com/material-ui/react-paper/',
    ],
    related: ['Design Tokens/Shadows & Elevation', 'Design Tokens/Spacing'],
  },
  'Guide/For Designers': {
    summary: 'デザイナー向け。Figma連携とデザイントークン参照方法。',
    codeContext: [
      'html.to.design プラグインでStorybookからFigmaにコンポーネント取り込み可',
      'トークン値は src/themes/colorToken.ts に全色定義あり',
      'タイポグラフィは src/themes/typography.ts に全サイズ定義あり',
    ],
    related: ['Design Tokens/Color Palette', 'Design Tokens/Typography'],
  },
  'Guide/Component Development': {
    summary: 'コンポーネント開発ワークフロー。ファイル構成と命名規則。',
    codeContext: [
      'ファイル構成: Component.tsx + Component.stories.tsx をセットで作成',
      'React.FC禁止。const MyComponent = ({ title }: Props) => ... 形式を使う',
      'ディレクトリ: src/components/ui/, src/components/form/',
      'lint: pnpm lint / format: pnpm format / 型チェック: TypeScript strict mode',
    ],
    references: ['https://mui.com/material-ui/getting-started/'],
    related: ['Guide/React Basics'],
  },
  'Guide/Ergonomics': {
    summary:
      '人間工学に基づくUI設計。認知法則、タッチターゲット、アクセシビリティ。',
    codeContext: [
      'タッチターゲット最小44x44px（MUI Button minWidth: 80px, minHeight: 36px）',
      'WCAG コントラスト比: src/themes/colorToken.ts で Light/Dark 両方 AA 準拠',
      'フォーカスリング: MUI デフォルトの :focus-visible スタイルを使用',
    ],
    references: ['https://www.w3.org/WAI/WCAG21/quickref/'],
    related: ['Design Tokens/Accessibility'],
  },
  'Guide/HTML CSS Basics': {
    summary: 'HTML/CSSの基礎。ボックスモデル、Flexbox、Grid、レスポンシブ。',
    codeContext: [
      'MUI Box = div のラッパー。sx={{ display: "flex" }} で Flexbox',
      'MUI Grid v7: <Grid container spacing={2}><Grid size={6}> 形式',
      'ブレークポイント: src/themes/breakpoints.ts で定義',
    ],
    references: [
      'https://mui.com/material-ui/react-box/',
      'https://mui.com/material-ui/react-grid/',
    ],
    related: ['Guide/MUI + Tailwind CSS', 'Layout/Grid System'],
  },
  'Guide/CSS Reference': {
    summary: 'CSS主要プロパティのリファレンス一覧表。',
    codeContext: [
      'MUI sx prop でCSS値を指定: sx={{ p: 2, display: "flex", color: "primary.main" }}',
      'Tailwind: className="flex gap-2 p-4 text-primary"',
    ],
    references: ['https://mui.com/system/properties/'],
    related: ['Guide/HTML CSS Basics'],
  },
  'Guide/React Basics': {
    summary: 'Reactの基礎。コンポーネント、Props、State、JSX。',
    codeContext: [
      '本プロジェクトではReact 19 + TypeScript strict mode',
      'React.FC禁止: interface Props + 通常の関数定義を使う',
      'State管理: useState / useEffect / useCallback',
    ],
    references: ['https://react.dev/learn'],
    related: ['Guide/Component Development'],
  },
  'Guide/AI and Design System': {
    summary: 'AI時代のデザインシステム活用法。',
    codeContext: [
      'AIにはトークン名（primary.main等）を正確に指示する',
      'AI生成コードはStorybookで動作確認してからマージ',
      'このコンシェルジュ自体がAI活用の実例',
    ],
  },

  // --- Design Philosophy ---
  'Design Philosophy/Overview': {
    summary: 'デザインシステムの設計思想。信頼感、革新性、共創のブランド価値。',
    codeContext: [
      'ブランドカラー primary=#0057B8 がブランドの明快さを表現',
      'テーマ構造: src/themes/ 配下に分離（theme.ts, colorToken.ts, typography.ts, breakpoints.ts）',
    ],
    related: ['Design Philosophy/Component Design Guide'],
  },
  'Design Philosophy/Technical Stack': {
    summary: '技術スタックの選定理由。',
    codeContext: [
      'MUI v7: 新Grid API（size prop）、TypeScript完全対応',
      'Tailwind CSS v3: JIT、CSS変数連携、cn()ユーティリティ',
      'Storybook 9: Vite統合、autodocs、interaction testing',
      'package.json の dependencies で正確なバージョンを確認可能',
    ],
    references: [
      'https://mui.com/material-ui/',
      'https://tailwindcss.com/',
      'https://storybook.js.org/',
    ],
  },
  'Design Philosophy/Component Design Guide': {
    summary: 'コンポーネント設計の6原則と応用理論。',
    codeContext: [
      '6原則: 間接化、カプセル化、制約、意味の符号化、合成、慣習',
      'UIステートスタック: Empty/Loading/Error/Partial/Ideal の5状態設計',
      'サイジング: Fill(width:100%)/Hug(width:fit-content)/Fixed(width:300px)',
      '変数型: Boolean(isOpen)→Enum(variant)→自由入力 の優先順位',
    ],
  },

  // --- Design Tokens ---
  'Design Tokens/Token Overview': {
    summary: 'デザイントークンの全体像。MUIテーマとCSS変数の対応一覧。',
    codeContext: [
      'トークン定義元: src/themes/colorToken.ts（createThemeColors関数）',
      'テーマ適用: src/themes/theme.ts で createTheme() に渡す',
      'CSS変数出力: src/index.css の :root / .dark セクション',
      'Tailwind連携: tailwind.config.js の colors で CSS変数を参照',
    ],
    references: ['https://mui.com/material-ui/customization/theming/'],
  },
  'Design Tokens/Color Palette': {
    summary: 'カラーパレット。colorToken.ts で定義された実際の色値を表示。',
    codeContext: [
      '定義ファイル: src/themes/colorToken.ts',
      'Light primary: #0057B8(main) #00458F(dark) #3D82D2(light)',
      'Dark primary: #4DD8E0(main) #2CB8C2(dark) #7AE6EC(light)',
      'グレースケール: grey.50=#fafafa 〜 grey.900=#292929（全11段階）',
      'grey.850=#323232 はカスタム追加（MUI標準にはない）',
      'セマンティック: success=#46ab4a, info=#1dafc2, warning=#eb8117, error=#da3737',
      'ダークモード: createThemeColors(isLight) で Light/Dark を分岐生成',
      'ColorSet型: main, dark, light, lighter, contrastText の5値セット',
    ],
    references: [
      'https://mui.com/material-ui/customization/palette/',
      'https://mui.com/material-ui/customization/color/',
    ],
    related: ['Guide/MUI + Tailwind CSS', 'Design Tokens/Dark Mode'],
  },
  'Design Tokens/Typography': {
    summary: 'タイポグラフィ体系。src/themes/typography.ts で定義。',
    codeContext: [
      '定義ファイル: src/themes/typography.ts',
      'フォント: Inter, "Noto Sans JP", sans-serif',
      'サイズ体系: displayLarge=32px, xxl=22px, xl=20px, lg=18px, ml=16px, md=14px, sm=12px, xs=10px',
      'variant対応: h1=xxl(22px), h4=ml(16px), h5=md(14px), body1=md(14px), body2=sm(12px)',
      'ウェイト: bold=700, medium=500, normal=400',
      '行高: medium=1.5, small=1.25',
    ],
    references: [
      'https://mui.com/material-ui/customization/typography/',
      'https://mui.com/material-ui/react-typography/',
    ],
  },
  'Design Tokens/Spacing': {
    summary: 'スペーシング基準値。MUIの4px単位。',
    codeContext: [
      'MUI: theme.spacing(1)=4px → sx={{ p: 2 }} = 8px',
      'Tailwind: p-1=4px, p-2=8px（MUIと同じ基準）',
      'デフォルトspacingFactor: 4（MUI標準）',
      '余白責任: margin=親が制御 / padding=自コンポーネントが制御',
    ],
    references: ['https://mui.com/material-ui/customization/spacing/'],
  },
  'Design Tokens/Shadows & Elevation': {
    summary: 'MUI Elevation。影の深度で要素階層を表現。',
    codeContext: [
      'MUI: elevation={0-24} で Paper/Card の影を制御',
      'プロジェクト標準: Card=elevation:0(outlined), Dialog=elevation:24',
      'カスタム影: src/themes/theme.ts の shadows 配列',
      'Darkモード: 影ではなくsurface色の明るさで階層を表現',
    ],
    references: [
      'https://mui.com/material-ui/react-paper/',
      'https://mui.com/material-ui/react-card/',
    ],
  },
  'Design Tokens/Breakpoints': {
    summary: 'レスポンシブブレークポイント。src/themes/breakpoints.ts で定義。',
    codeContext: [
      '定義ファイル: src/themes/breakpoints.ts',
      'カスタムブレークポイント: mobile=0, tablet=640, laptop=1024, desktop=1440',
      'MUI標準(xs,sm,md,lg,xl)とは異なる独自定義',
      'Grid: size={{ xs: 12, sm: 6, md: 3 }} でレスポンシブ指定',
    ],
    references: [
      'https://mui.com/material-ui/customization/breakpoints/',
      'https://mui.com/material-ui/react-grid/',
    ],
    related: ['Layout/Grid System'],
  },
  'Design Tokens/Motion': {
    summary: 'アニメーション・トランジション定義。',
    codeContext: [
      'MUI: theme.transitions.duration, theme.transitions.easing',
      'マイクロインタラクション: 150-300ms（ホバー、トグル）',
      'ページ遷移: 300-500ms',
      'prefers-reduced-motion 対応必須',
    ],
    references: ['https://mui.com/material-ui/transitions/'],
  },
  'Design Tokens/Dark Mode': {
    summary: 'ダークモード。CSS変数とMUI ThemeProviderの二重管理。',
    codeContext: [
      'テーマ切替: .storybook/preview.tsx の Decorator で globals.theme を監視',
      'CSS: html[data-theme="dark"] + .dark クラスで Tailwind dark mode を連動',
      'MUI: darkTheme = createTheme({ palette: { mode: "dark", ...colorData } })',
      'カラー定義: colorToken.ts の createThemeColors(false) がダークモード値を生成',
      'コントラスト比: ダークモードでも WCAG AA (4.5:1) 準拠',
    ],
    references: ['https://mui.com/material-ui/customization/dark-mode/'],
    related: ['Design Tokens/Color Palette'],
  },
  'Design Tokens/Accessibility': {
    summary: 'アクセシビリティ対応。WCAG準拠、ARIA、キーボード操作。',
    codeContext: [
      'コントラスト比: colorToken.ts の各色は Light/Dark 両方で 4.5:1 以上',
      'ARIA: MUIコンポーネントが標準でaria属性を出力',
      'フォーカス: MUIのfocusVisibleスタイルを使用',
      'フォーム: MUI TextField は label + htmlFor を自動紐付け',
    ],
    references: [
      'https://mui.com/material-ui/getting-started/accessibility/',
      'https://www.w3.org/WAI/WCAG21/quickref/',
    ],
    related: ['Guide/Ergonomics'],
  },

  // --- Layout ---
  'Layout/Grid System': {
    summary: 'MUI v7 Gridシステム。12カラム、レスポンシブ、ネスト。',
    codeContext: [
      'MUI v7新API: <Grid container spacing={2}><Grid size={{ xs: 12, md: 6 }}>',
      '旧API(item prop)は廃止。size prop で直接カラム数を指定',
      'spacing: spacing={2} = 8px gap（theme.spacing(2)）',
      'ネスト: Grid container 内に更に Grid container を配置可能',
    ],
    references: ['https://mui.com/material-ui/react-grid/'],
    related: ['Design Tokens/Breakpoints', 'Design Tokens/Spacing'],
  },

  // --- 空間（3D） ---
  'Design Philosophy/Spatial Design': {
    summary:
      '空間（3D）の原則。情報の立体（data）と意匠の立体（decor）を分け、既定は平面にする。手段の梯子と描画の段（tier）を定める。',
    codeContext: [
      '指針: foundations/spatial_design.md（原則・人間工学・実装の 3 部構成）',
      '禁止: foundations/prohibited.md の S01–S13（three の境界、既定の立体、高さだけの量、意匠の状態色など）',
      'data は compare（Columns3D）/ shape（ContainerView3D）/ progress（JourneyScene）の 3 つの符号化',
      'tier: off / low / medium / high。判定は resolveRenderTier（src/components/spatial/core/renderTier.ts）',
      '上書き: localStorage の kaze:3d-tier と URL の ?3d=',
    ],
    related: [
      'Design Philosophy/Motion and Depth',
      'Guide/Spatial Interaction',
      'Guide/Spatial Ergonomics',
      'Patterns/Flat and 3D',
    ],
  },
  'Design Philosophy/Motion and Depth': {
    summary:
      '動きと奥行きの考え方。影・重なり・遠近の手がかりを、意味のあるところにだけ使う。',
    codeContext: [
      '値: spatialDecor / spatialDuration / spatialEmphasis（src/themes/spatialTokens.ts）',
      'reduced motion: useSpatialReducedMotion（OS 設定と SpatialSettingsProvider の上書きを合わせる）',
      '視差は 8px まで、意匠の動きは 5 秒で止める',
    ],
    related: ['Design Philosophy/Spatial Design', 'Design Tokens/Motion'],
  },
  'Guide/Spatial Interaction': {
    summary:
      '3D の操作の決まり。入力の対応表、慣性、リセット、協調ジェスチャー、Esc の順序、MoveMode。',
    codeContext: [
      'キー: spatialKeymap（矢印で回転・傾き、+/- で寄る、Home でリセット）',
      '協調ジェスチャー: 埋め込み時は Ctrl/⌘ + ホイールと 2 本指でだけ動かす（useCooperativeGestures）',
      '視点の API は地図と three で共通（SpatialViewApi）。ボタンは ViewControls',
      '慣性: spatialInertia。回転と傾きには慣性を付けない',
    ],
    related: [
      'Guide/Spatial Ergonomics',
      'Components/Spatial/ViewControls',
      'Design Philosophy/Spatial Design',
    ],
  },
  'Guide/Spatial Ergonomics': {
    summary:
      '3D の人間工学。pitch 上限 60°、FOV 36.87° 固定、当たり判定、名札の最小 12px、3D 酔いの対策。',
    codeContext: [
      'カメラ: spatialCamera（fov 36.87、maxPitch 60）。視点は clampCamera で縛る',
      '当たり判定: spatialHit（coarse 44px / fine 24px）と projectedHitRadius',
      '名札: spatialLabel（12px 以上、遠くても縮めない。DOM の Label3D）',
      '酔い: cameraTransitionMs で移動時間を距離に合わせ、reduced motion では 0ms',
    ],
    related: [
      'Guide/Ergonomics',
      'Guide/Spatial Interaction',
      'Patterns/3D Accessibility',
    ],
  },
  'Design Tokens/Spatial': {
    summary:
      '空間（3D）のトークン。カメラ・慣性・入力・当たり判定・名札・照明・材質・tier・世界観。',
    codeContext: [
      '定義: src/themes/spatialTokens.ts（spatialCamera / spatialInertia / spatialHit / spatialLight / spatialMaterial / spatialTier / spatialWorld など）',
      'CSS 変数: createSpatialCssVars（--kaze-3d-*）',
      '照明は 6 テーマ（Kaze / Dracula / Monotone × Light / Dark）ごとに resolveSpatialLighting で決まる',
      'metalness は 0.1 以下。data は無照明（MeshBasicMaterial）の面係数で塗る',
    ],
    related: ['Design Tokens/Map and 3D', 'Design Tokens/Motion'],
  },
  'Design Tokens/Map and 3D': {
    summary:
      '地図と 3D のトークン。地図の既定は平面（真上）で、柱の高さは必ず量を表す。',
    codeContext: [
      '定義: src/themes/mapTokens.ts（mapRoute / mapColumn など）',
      'MapLibre: maxPitch 60、keyboard: false、cooperativeGestures、reduced motion では jumpTo',
      '地図の中に意匠は置かない',
    ],
    related: ['Design Tokens/Spatial', 'Components/Maps/Map3D'],
  },
  'Patterns/Flat and 3D': {
    summary:
      '平面と立体の使い分け。既定は平面で、立体は使う人が選ぶ（ViewModeToggle）。',
    codeContext: [
      '切り替え: ViewModeToggle（平面 / 立体 / 表）。選択は useViewModePreference で viewId ごとに保存',
      '立体はホバー・フォーカスの時点で先読みし、選んだときに lazy で読み込む',
      '単系列の時系列は立体にしない（2D の方が正確に比べられる）',
    ],
    related: [
      'Components/Spatial/ViewModeToggle',
      'Components/Spatial/Columns3D',
      'Design Philosophy/Spatial Design',
    ],
  },
  'Patterns/3D Accessibility': {
    summary:
      '3D のアクセシビリティ。DOM の等価物、キーボード代替、読み上げ 1 回、forced-colors で表へ。',
    codeContext: [
      '等価物: SceneObjectList（表）と summary。SceneFrame の data は flat / items / summary を型で必須にしている',
      '読み上げ: SceneAnnouncer（一連の操作に 1 回だけ）',
      '設定: SpatialPreferences（動き・品質）',
      'forced-colors では立体を出さず表に切り替える',
    ],
    related: [
      'Components/Spatial/SceneObjectList',
      'Components/Spatial/SpatialPreferences',
      'Design Tokens/Accessibility',
    ],
  },
  'Patterns/Decor and Data': {
    summary:
      '意匠の立体と情報の立体を混ぜない。意匠は取り除いても情報が減らない場所に 1 画面 1 つだけ。',
    codeContext: [
      '意匠: DepthStack（CSS 3D）/ DecorStage（LP ヒーローだけ WebGL）/ DepthCard',
      '意匠は aria-hidden・pointer-events: none で、状態色・数値・文字を持たない',
      '置いてはいけない場所: フォーム・表・設定・ダイアログ・地図の中',
    ],
    related: [
      'Components/Spatial/DepthStack',
      'Components/Spatial/DecorStage',
      'Design Philosophy/Spatial Design',
    ],
  },
  'Patterns/3D in Products': {
    summary:
      '風シリーズの各プロダクトでの 3D の使い方と、同時に生かす canvas の予算（2 つまで）。',
    codeContext: [
      '予算: createCanvasBudget（超えたら静止画・平面に戻す）',
      'kaze-eats: 注文追跡の JourneyScene だけが WebGL（tier medium 以上・画面内・idle で遅延読み込み）',
      '初期チャンクに three は 0 バイト（check:3d-bundle）',
    ],
    related: ['Patterns/Flat and 3D', 'Components/Spatial/JourneyScene'],
  },
  'Components/Spatial/Columns3D': {
    summary:
      '行列の柱（compare）。行 × 列の量を、平面・立体・表で見せる。既定は平面。',
    codeContext: [
      "import { Columns3D } from '@/components/spatial'",
      '必須: title / rows / columns / values / unit / viewId',
      '0 は台座、null（欠損）は破線の枠。高さには必ず数値の名札が付く',
    ],
    related: ['Patterns/Flat and 3D', 'Components/Spatial/ViewModeToggle'],
  },
  'Components/Spatial/ContainerView3D': {
    summary:
      '積み付け（shape）。荷台の中の荷物の形と配置を、平面図・立体・表で見せる。',
    codeContext: [
      "import { ContainerView3D } from '@/components/spatial'",
      '必須: title / bay / items / viewId。editable で MoveMode（キーボードと数値入力でも動かせる）',
      '重なり・はみ出しは色だけでなく斜線と文で示す',
    ],
    related: ['Guide/Spatial Interaction', 'Patterns/3D Accessibility'],
  },
  'Components/Spatial/JourneyScene': {
    summary:
      '配達の道のり（progress）。既定は SVG と CSS の遠近で、条件がそろったときだけ WebGL。',
    codeContext: [
      "import { JourneyScene } from '@/components/spatial'",
      '必須: progress / stage / originLabel / destinationLabel / carrier / ariaLabel',
      'allowWebGL があり、tier medium 以上・画面内・idle のときだけ lazy で読み込む',
    ],
    related: ['Patterns/3D in Products', 'Design Philosophy/Spatial Design'],
  },
  'Components/Spatial/DecorStage': {
    summary:
      'WebGL の意匠の器。LP ヒーローだけに置き、条件がそろわなければ DepthStack の静止画。',
    codeContext: [
      "import { DecorStage } from '@/components/spatial'",
      '条件: idle 後・画面内・tier medium 以上・reduced motion でない・Save-Data でない・forced-colors でない',
      '30fps に間引き、5 秒で停止',
    ],
    related: ['Patterns/Decor and Data', 'Components/Spatial/DepthStack'],
  },
  'Components/Spatial/DepthStack': {
    summary: 'CSS 3D の層で描く意匠。404・空の状態・カードの添え絵・帯に使う。',
    codeContext: [
      "import { DepthStack } from '@/components/spatial'",
      'scene: kaze / eats / logistics / neutral / lost / empty、size: hero / band / page / card',
      'aria-hidden。three は使わない',
    ],
    related: ['Patterns/Decor and Data', 'Components/Spatial/DecorStage'],
  },
  'Components/Spatial/DepthCard': {
    summary:
      '浅く浮く・傾くカードの包み（flat / lift / tilt）。中身の意味は変えない。',
    codeContext: [
      "import { DepthCard } from '@/components/spatial'",
      '傾きは fine pointer のときだけ。reduced motion では動かない',
    ],
    related: ['Patterns/Decor and Data'],
  },
  'Components/Spatial/SceneObjectList': {
    summary:
      '立体の中の対象を表で並べる DOM の等価物。読み上げとキーボードの代替経路。',
    codeContext: [
      "import { SceneObjectList } from '@/components/spatial'",
      '必須: title / items（SpatialItem[]）。api を渡すと行の選択で視点が追従する',
    ],
    related: ['Patterns/3D Accessibility'],
  },
  'Components/Spatial/SpatialPreferences': {
    summary: '空間表示の設定（動き・品質）。アプリの設定画面に置く。',
    codeContext: [
      "import { SpatialPreferences } from '@/components/spatial'",
      'SpatialSettingsProvider の中で使う。設定は localStorage に保存される',
    ],
    related: ['Patterns/3D Accessibility', 'Guide/Spatial Ergonomics'],
  },
  'Components/Spatial/ViewControls': {
    summary:
      '視点の操作ボタン。ジェスチャーとキー操作の代わりで、MapLibre の NavigationControl を置き換える。',
    codeContext: [
      "import { ViewControls } from '@/components/spatial'",
      'api に SpatialViewApi を渡す（地図でも three でも同じ）',
    ],
    related: ['Guide/Spatial Interaction'],
  },
  'Components/Spatial/ViewModeToggle': {
    summary: '表示の切り替え（平面 / 立体 / 表）。既定は平面。',
    codeContext: [
      "import { ViewModeToggle } from '@/components/spatial'",
      '立体を選べないときも項目は消さずに aria-disabled にし、理由を出す',
      'onIntent でホバー・フォーカス時に runtime を先読みする',
    ],
    related: ['Patterns/Flat and 3D'],
  },
  'Components/Maps/Map3D': {
    summary:
      '地図の上に量の柱を立てる。既定は平面（真上）で、立体は使う人が選ぶ。',
    codeContext: [
      "import { Map3D } from '@/components/Map3D'",
      'pitch の上限は 60°。NavigationControl ではなく ViewControls を使う',
      '柱には数値の名札と一覧を添える',
    ],
    related: ['Design Tokens/Map and 3D', 'Components/Maps/MapLibre'],
  },
  'Components/Maps/MapLibre': {
    summary: 'MapLibre GL の平面地図。DS のトークンとカメラの制約を当てた器。',
    codeContext: [
      "import { MapLibre } from '@/components/MapLibre'",
      'keyboard: false、cooperativeGestures、maxPitch 60',
    ],
    related: ['Components/Maps/Map3D', 'Design Tokens/Map and 3D'],
  },
}

/**
 * story title から最も適合するガイドエントリを取得
 * 完全一致→前方一致 の順で検索
 */
export const findStoryGuide = (storyTitle: string): StoryGuideEntry | null => {
  // 完全一致
  if (STORY_GUIDE_MAP[storyTitle]) {
    return STORY_GUIDE_MAP[storyTitle]
  }

  // 前方一致（ストーリー名のバリエーション対応）
  for (const [key, entry] of Object.entries(STORY_GUIDE_MAP)) {
    if (storyTitle.startsWith(key)) {
      return entry
    }
  }

  return null
}
