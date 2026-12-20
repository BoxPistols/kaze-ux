import path from 'node:path'

import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

import {
  THREE_DEDUPE,
  THREE_OPTIMIZE_DEPS,
} from '../../scripts/spatial-boundary.mjs'

export default defineConfig(({ mode }) => {
  const isGitHubPages = mode === 'gh-pages'

  return {
    plugins: [
      react({
        jsxImportSource: '@emotion/react',
        babel: {
          plugins: ['@emotion/babel-plugin'],
        },
      }),
    ],
    base: isGitHubPages
      ? '/kaze-ux/sky-kaze/'
      : process.env.VITE_BASE_PATH || '/',
    // manualChunks は使わない（禁止。pnpm check:3d-boundary が止める）。
    // three を 1 チャンクにまとめると、そのチャンクが入口から静的に import され、
    // 初期読み込みに three が乗る。3D は画面単位の動的 import で分割させる
    build: {
      // esbuild の destructuring 降格エラーを回避
      target: 'esnext',
      outDir: isGitHubPages ? '../../gh-pages/sky-kaze' : 'dist',
      emptyOutDir: true,
      sourcemap: !isGitHubPages,
    },
    // build.target は本番ビルドにしか効かない。dev サーバーの依存事前バンドルは
    // optimizeDeps 側の esbuild が担うため、同じ手当てをこちらにも入れる。
    // これが無いと依存の destructuring が降格対象になり `vite` が起動に失敗する
    //
    // three 系は最初から事前バンドルに入れる。遅延読み込みの時点で発見されると
    // dev サーバーが依存を組み直してページを再読み込みし、3D の画面の状態が消える
    optimizeDeps: {
      include: THREE_OPTIMIZE_DEPS,
      esbuildOptions: {
        target: 'esnext',
        supported: { destructuring: true },
      },
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '../../src'),
        '~': path.resolve(__dirname, 'src'),
      },
      // DS（../../src）とアプリのどちらから import されても three を 1 つに寄せる
      dedupe: THREE_DEDUPE,
    },
    server: {
      port: 3003,
    },
    css: {
      postcss: './postcss.config.cjs',
    },
  }
})
