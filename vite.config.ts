// vite.config.ts
import path from 'node:path'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import dts from 'vite-plugin-dts'
import type { PluginOption } from 'vite' // 型をインポート

import {
  THREE_DEDUPE,
  THREE_EXTERNAL,
  THREE_OPTIMIZE_DEPS,
} from './scripts/spatial-boundary.mjs'

export default defineConfig(({ mode }) => {
  // Storybookビルド時はライブラリモードを無効化
  const isStorybook = process.argv.some((arg) => arg.includes('storybook'))
  const isSandbox = mode === 'sandbox' || isStorybook
  // GitHub Pages用ビルド時はベースパスを設定
  const isGitHubPages = mode === 'gh-pages'
  // Webアプリケーションモード（サンドボックスまたはGitHub Pages）
  const isWebApp = isSandbox || isGitHubPages

  // ビルドモードを明確に判定してログ出力
  const buildMode = isGitHubPages ? 'GITHUB PAGES' : (isSandbox ? 'SANDBOX' : 'LIBRARY')
  console.log(`Building in ${buildMode} mode`)

  // プラグインを条件に応じて設定
  const plugins: PluginOption[] = [
    react({
      jsxImportSource: '@emotion/react',
      babel: {
        plugins: ['@emotion/babel-plugin'],
      },
    }),
  ]

  // ライブラリモードの場合のみdtsプラグインを追加（Webアプリモードでは不要）
  if (!isWebApp) {
    plugins.push(
      dts({
        insertTypesEntry: true,
        include: ['src'],
      })
    )
  }

  return {
    plugins,
    // GitHub Pages用のベースパス設定
    // 環境変数 VITE_BASE_PATH が設定されていればそれを使用、なければリポジトリ名
    base: isGitHubPages ? (process.env.VITE_BASE_PATH || '/kaze-ux/') : '/',
    // build.target は本番ビルドにしか効かない。dev サーバーの依存事前バンドルは
    // optimizeDeps 側の esbuild が担うため、同じ手当てをこちらにも入れる
    // three 系は dev の事前バンドルに最初から入れる。初回の遅延読み込みで
    // 発見されると dev サーバーが依存を組み直してページを再読み込みし、
    // 3D の画面を開いた瞬間に状態が消える
    optimizeDeps: {
      include: THREE_OPTIMIZE_DEPS,
      esbuildOptions: {
        target: 'esnext',
        supported: { destructuring: true },
      },
    },
    // manualChunks は使わない（禁止。pnpm check:3d-boundary が止める）。
    // three を 1 チャンクにまとめると、そのチャンクが入口から静的に import され、
    // 初期読み込みに three が乗る（実測で確認済み）。分割は動的 import に任せる
    build: {
      // esbuild の target を esnext に固定して、
      // MUI/framer-motion 等の destructuring が降格でエラーになるのを回避
      target: 'esnext',
      // Webアプリモードとライブラリモードで異なる設定
      ...(isWebApp
        ? {
            // Webアプリモード（サンドボックス/GitHub Pages）: 通常のウェブアプリとしてビルド
            outDir: isGitHubPages ? 'gh-pages' : 'dist',
            emptyOutDir: true,
            sourcemap: !isGitHubPages, // GitHub Pagesではsourcemapを無効化
          }
        : {
            // ライブラリモード: ライブラリとしてビルド
            lib: {
              entry: path.resolve(__dirname, 'src/index.ts'),
              name: 'KazeUX',
              formats: ['es', 'cjs'],
              fileName: (format) => `index.${format === 'es' ? 'es.js' : 'js'}`,
            },
            rollupOptions: {
              // three 系は利用側に持たせる。ライブラリに同梱すると、利用側の
              // three と 2 つのインスタンスになり instanceof と描画が壊れる
              external: [
                'react',
                'react-dom',
                '@mui/material',
                '@mui/icons-material',
                '@emotion/react',
                '@emotion/styled',
                '@mui/system',
                ...THREE_EXTERNAL,
              ],
              output: {
                globals: {
                  react: 'React',
                  'react-dom': 'ReactDOM',
                  '@mui/material': 'MuiMaterial',
                  '@emotion/react': 'emotionReact',
                  '@emotion/styled': 'emotionStyled',
                },
                // CSS を別ファイルとして出力
                assetFileNames: (assetInfo) => {
                  if (assetInfo.name === 'style.css') return 'index.css'
                  return assetInfo.name as string
                },
              },
            },
            outDir: 'dist',
            emptyOutDir: true,
            sourcemap: true,
          }),
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, 'src'),
      },
      // three が 2 つ読み込まれると「Multiple instances of Three.js」の警告と
      // instanceof の失敗が起きる。どこから import されても 1 つに寄せる
      dedupe: THREE_DEDUPE,
    },
    server: {
      open: false,
    },
    css: {
      postcss: './postcss.config.cjs',
    },
  }
})
