import createCache from '@emotion/cache'
import {
  CacheProvider,
  ThemeProvider as EmotionThemeProvider,
} from '@emotion/react'
import { CssBaseline } from '@mui/material'
import { ThemeProvider } from '@mui/material/styles'
import { useEffect, useMemo, useRef } from 'react'
import { useGlobals } from 'storybook/preview-api'

import { SpatialSettingsProvider } from '../src/components/spatial/core/SpatialSettingsProvider'
import { ChatSupport } from '../src/components/ui/ChatSupport/ChatSupport'
import { COLOR_SCHEME_STORAGE_KEY } from '../src/themes/colorToken'
import {
  lightTheme,
  createDarkTheme,
  createLightTheme,
} from '../src/themes/theme'
import { initGa } from '../src/utils/ga'

import type { SpatialMotionSetting } from '../src/components/spatial/core/spatialSettings'
import type { ColorScheme } from '../src/themes/colorToken'
import type { RenderTier } from '../src/types/spatial'
import type { Preview, StoryFn, StoryContext } from '@storybook/react-vite'

import '../src/index.css'

// preview（iframe）側でも GA を初期化する。**イベントだけ送るため。**
//
// ChatSupport はこの iframe の中に描画されるので、ここに gtag が無いと
// `trackEvent` が黙って no-op になり、チャットの行動が 1 件も記録されない。
//
// `initGa` は `send_page_view: false` で構成するので、**ページビューは
// 送らない**。ストーリーごとのページビューは manager（外枠）側が持っており、
// ここで送ると 1 ストーリーにつき 2 件に増える
initGa()
import 'maplibre-gl/dist/maplibre-gl.css'

// MUIのローカルストレージキーを統一
const updateLocalStorage = (mode: string) => {
  localStorage.setItem('mui-mode', mode === 'dark' ? 'dark' : 'light')
  localStorage.removeItem('mui-color-scheme-dark')
  localStorage.removeItem('mui-color-scheme-light')
}

/**
 * テーマセレクタの値からモードとスキームを解析する
 * 形式: "light" | "light-dracula" | "dark-dracula" | "dark-kaze"
 * （light-<scheme> はツールバーには出さないが、URL の globals で指定できる。
 *   check:3d-render が 6 テーマを測るのに使う）
 */
const parseThemeValue = (
  value: string
): { mode: 'light' | 'dark'; scheme: ColorScheme } => {
  if (value.startsWith('dark-')) {
    const scheme = value.replace('dark-', '') as ColorScheme
    return { mode: 'dark', scheme }
  }
  if (value.startsWith('light-')) {
    const scheme = value.replace('light-', '') as ColorScheme
    return { mode: 'light', scheme }
  }
  return { mode: 'light', scheme: 'kaze' }
}

/** ツールバーの「3D の段」。auto は端末から決める（上書きしない） */
const SPATIAL_TIER_VALUES: readonly RenderTier[] = [
  'high',
  'medium',
  'low',
  'off',
]

const parseSpatialTier = (value: unknown): RenderTier | null =>
  SPATIAL_TIER_VALUES.find((tier) => tier === value) ?? null

/** ツールバーの「3D の動き」。system は利用者の設定と OS に従う */
const parseSpatialMotion = (value: unknown): SpatialMotionSetting | null =>
  value === 'reduce' ? 'reduce' : null

const Decorator = (Story: StoryFn, context: StoryContext) => {
  const [globals] = useGlobals()
  const currentPadding = globals.padding || 'standard'

  // ページパラメータで明示的にダークテーマを強制するかチェック
  const forceDarkTheme = context.parameters?.forceDarkTheme === true
  const themeValue = forceDarkTheme ? 'dark-dracula' : globals.theme || 'light'
  const { mode, scheme } = parseThemeValue(themeValue)

  // 初回マウント検知 -- 初回はトランジションなしで即時適用
  const isFirstMount = useRef(true)

  const muiTheme = useMemo(() => {
    if (mode === 'dark') return createDarkTheme(scheme)
    return scheme === 'kaze' ? lightTheme : createLightTheme(scheme)
  }, [mode, scheme])

  // 背景色だけ文字列として取得（useEffectの依存配列にオブジェクト参照を入れない）
  const bgColor = muiTheme.palette.background.default

  useEffect(() => {
    const html = document.documentElement

    // テーマ切替時のみトランジションを有効化（初回マウントはスキップ）
    let timer: ReturnType<typeof setTimeout> | undefined
    if (!isFirstMount.current) {
      html.setAttribute('data-theme-transitioning', '')
      timer = setTimeout(() => {
        html.removeAttribute('data-theme-transitioning')
      }, 350)
    }
    isFirstMount.current = false

    updateLocalStorage(mode)
    localStorage.setItem(COLOR_SCHEME_STORAGE_KEY, scheme)
    html.setAttribute('data-theme', mode)

    if (mode === 'dark') {
      html.classList.add('dark')
    } else {
      html.classList.remove('dark')
    }

    const root = document.getElementById('root')
    if (root) {
      root.style.backgroundColor = bgColor
    }

    return () => {
      if (timer) {
        clearTimeout(timer)
        html.removeAttribute('data-theme-transitioning')
      }
    }
  }, [mode, scheme, bgColor])

  const cache = useMemo(
    () =>
      createCache({
        key: 'css',
        prepend: true,
        stylisPlugins: [],
      }),
    []
  )

  // パディング制御のロジック
  const isFullscreen = context.viewMode === 'story'
  const noPadding =
    context.parameters.noPadding ||
    (isFullscreen && context.parameters.fullscreenNoPadding) ||
    currentPadding === 'none'

  // テーマ切替時にcurrentStoryの参照が変わらないようメモ化
  const storyTitle = context.title
  const storyName = context.name
  const storyDescription = context.parameters?.docs?.description?.component
  // argTypes / args は Controls 操作で頻繁に変わるため useMemo の依存配列には含めない。
  // currentStory の安定性を保ち、ChatSupport 側の不要な再計算を防ぐ。
  // 実際の AI プロンプト注入は feat/chatsupport-split-hooks PR で実装予定。
  const argTypesRef = useRef(context.argTypes)
  const argsRef = useRef(context.args)
  argTypesRef.current = context.argTypes
  argsRef.current = context.args

  const currentStory = useMemo(
    () => ({
      title: storyTitle,
      name: storyName,
      description: storyDescription,
      // argTypes / args は ref 経由で渡すことで、Controls 変化による再レンダリングを回避
      argTypes: argTypesRef.current as Record<string, unknown> | undefined,
      args: argsRef.current as Record<string, unknown> | undefined,
    }),
    [storyTitle, storyName, storyDescription]
  )

  // 専用 Story (ChatSupport のデモ等) が独自に <ChatSupport /> を描画する場合、
  // Decorator 側の ChatSupport と二重レンダリングになるのを防ぐオプトアウト。
  // 使い方: meta の parameters に `disableDecoratorChat: true` を設定する。
  const disableDecoratorChat = context.parameters?.disableDecoratorChat === true

  // 3D の段と動きはツールバーで固定できる。docs では 1 画面に立体が並ぶので、
  // 押すまで WebGL を起動しない（canvas を一度に作らせない）
  const spatialTier = parseSpatialTier(globals.spatialTier)
  const spatialMotion = parseSpatialMotion(globals.spatialMotion)

  return (
    <EmotionThemeProvider theme={muiTheme}>
      <ThemeProvider theme={muiTheme}>
        <CacheProvider value={cache}>
          <CssBaseline />
          <SpatialSettingsProvider
            docsClickToStart={context.viewMode === 'docs'}
            tierOverride={spatialTier}
            motionOverride={spatialMotion}>
            <div
              style={{ padding: noPadding ? 0 : '1rem' }}
              onClick={(e) => {
                // blockLinks が有効なストーリーのみリンク遷移を防止
                if (!context.parameters.blockLinks) return
                const target = (e.target as HTMLElement).closest('a')
                if (target && target.getAttribute('href')) {
                  e.preventDefault()
                }
              }}>
              <Story {...context} />
            </div>
          </SpatialSettingsProvider>
          {context.viewMode !== 'docs' && !disableDecoratorChat && (
            <ChatSupport currentStory={currentStory} />
          )}
        </CacheProvider>
      </ThemeProvider>
    </EmotionThemeProvider>
  )
}

const preview: Preview = {
  parameters: {
    layout: 'fullscreen',
    backgrounds: {
      disable: true,
    },
    controls: {
      matchers: {
        color: /(background|color)$/i,
        date: /Date$/,
      },
    },
    staticDirs: ['../public'],
    assets: {
      prefix: '.',
    },
    docs: {
      toc: { headingSelector: 'h2, h3' },
      autodocs: true,
    },
    // a11y: ページ遷移のたびにaxeが自動実行されるのを防止（パネルから手動実行は可能）
    a11y: {
      test: 'off',
    },

    // カテゴリの順序を制御
    options: {
      storySort: {
        method: 'alphabetical',
        includeNames: true,
        order: [
          // 最初に開くページ。このリポジトリが何をしているかを 1 画面で示す
          'Overview',
          'Guide',
          [
            'AI and Design System',
            'MCP Server',
            'Governance',
            // Storybook 自体の入門。Overview から辿れるので先頭には置かない
            'Getting Started',
            'Introduction',
            'How to Use',
            'MUI + Tailwind CSS',
            'For Designers',
            'Component Development',
            'Ergonomics',
            // 3D の操作と人間工学は Ergonomics の続きとして読む
            'Spatial Interaction',
            'Spatial Ergonomics',
            'HTML CSS Basics',
            'CSS Reference',
            '*',
          ],
          'Design Philosophy',
          ['Overview', 'Technical Stack', 'Spatial Design', '*'],
          'Design Tokens',
          [
            'Token Overview',
            'Color Palette',
            'Typography',
            'Spacing',
            'Shadows & Elevation',
            'Breakpoints',
            'Motion',
            'Map and 3D',
            'Spatial',
            'Iconography',
            'Dark Mode',
            'Accessibility',
            '*',
          ],
          'Layout',
          ['*', ['Docs', '*']],
          'Components',
          [
            'UI',
            ['*', ['Docs', '*']],
            'Form',
            ['*', ['Docs', '*']],
            'Maps',
            ['*', ['Docs', '*']],
            'Spatial',
            ['*', ['Docs', '*']],
            '*',
          ],
          'Patterns',
          ['*', ['Docs', '*']],
          '*',
        ],
      },
    },
  },

  decorators: [Decorator],

  // a11y自動実行をデフォルトで無効化（Toolbarから手動切替可能）
  initialGlobals: {
    a11y: { manual: true },
  },

  globalTypes: {
    theme: {
      name: 'Theme',
      description: 'Light / Dark モード切替',
      defaultValue: 'light',
      toolbar: {
        icon: 'circlehollow',
        items: [
          { value: 'light', title: 'Light' },
          { value: 'dark-dracula', title: 'Dark (Dracula)' },
          { value: 'dark-kaze', title: 'Dark (Kaze)' },
        ],
        dynamicTitle: true,
      },
    },
    spatialTier: {
      name: '3D の段',
      description:
        '立体（WebGL）の描画の段を固定する。auto は端末の力から決める（?3d= と同じ）',
      defaultValue: 'auto',
      toolbar: {
        icon: 'component',
        items: [
          { value: 'auto', title: '3D: auto（端末から決める）' },
          { value: 'high', title: '3D: high' },
          { value: 'medium', title: '3D: medium' },
          { value: 'low', title: '3D: low（意匠は CSS）' },
          { value: 'off', title: '3D: off（平面・静止画）' },
        ],
        dynamicTitle: true,
      },
    },
    spatialMotion: {
      name: '3D の動き',
      description:
        '視点の移動・柱の立ち上がり・意匠の動き。reduce は OS の設定に関わらず動きを省く',
      defaultValue: 'system',
      toolbar: {
        icon: 'play',
        items: [
          { value: 'system', title: '動き: 端末の設定に従う' },
          { value: 'reduce', title: '動き: 減らす' },
        ],
        dynamicTitle: true,
      },
    },
    padding: {
      name: 'パディング',
      description: 'コンテンツ周囲のパディング',
      defaultValue: 'standard',
      toolbar: {
        icon: 'box',
        items: [
          { value: 'none', title: 'パディングなし' },
          { value: 'standard', title: '標準パディング' },
        ],
      },
    },
  },
}

export default preview
export { Decorator }
