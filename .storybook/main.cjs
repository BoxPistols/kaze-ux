const path = require('path')
const { fileURLToPath } = require('node:url')

const { mergeConfig, loadEnv } = require('vite')

/**
 * preventive: pnpm + Storybook 10 + MDX で addon-docs の MDX loader が
 * `file:///...@storybook/addon-docs/dist/mdx-react-shim.js` のような
 * file:// 絶対 URL で import を emit することがあり、Vite の
 * `vite:import-analysis` がこれを解決できず dev server でクラッシュする
 * (「Failed to fetch dynamically imported module」/「Failed to resolve import」)。
 * build は Rollup 経由で通るので CI 緑のまま dev だけ死ぬ latent bug。
 *
 * 対処: resolveId フックで file:// prefix を fileURLToPath で通常パスに変換。
 * 参考: Matlens (aeros-design-system) 並走診断 2026-04-20。
 */
const fileUrlResolvePlugin = {
  name: 'kaze:resolve-file-url',
  enforce: 'pre',
  resolveId(source) {
    if (typeof source === 'string' && source.startsWith('file://')) {
      return fileURLToPath(source)
    }
    return null
  },
}

const config = {
  // ブラウザのタブに出る名前。未設定だと Storybook は設定ディレクトリ名を
  // 使うので `storybook - Storybook` になる（実際そうなっていた）。
  // 末尾の ` - Storybook` は Storybook 側が付けるので、ここには書かない
  title: 'Kaze UX',
  stories: ['../src/**/*.stories.@(js|jsx|ts|tsx)'],
  addons: [
    '@storybook/addon-a11y',
    '@storybook/addon-links',
    '@storybook/addon-docs',
    '@storybook/addon-mcp',
  ],
  framework: {
    name: '@storybook/react-vite',
    options: {},
  },
  typescript: {
    reactDocgen: false,
    check: false,
  },
  // Manager（サイドバー・ツールバー）に計測スクリプトを注入
  managerHead: (head) => {
    // Vercel の計測。**manager（外枠）にだけ入れる。**
    // ストーリーは iframe の中で描画されるので、preview 側に入れると
    // 1 ストーリー開くたびに iframe の遷移まで数えてしまう。
    // 配信元が Vercel でないとき（ローカル等）は 404 になるだけで無害
    // GA4 は manager 側だけ。測定 ID は src/utils/ga.ts と同じ値で、
    // ずれると片方の面だけ別プロパティに飛ぶので check:ga が突き合わせる
    const gaId = 'G-C017T9T5MS'
    const analytics = [
      `<script defer src="/_vercel/insights/script.js"></script>`,
      `<script defer src="/_vercel/speed-insights/script.js"></script>`,
      `<script async src="https://www.googletagmanager.com/gtag/js?id=${gaId}"></script>`,
      `<script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}gtag('js',new Date());gtag('config','${gaId}')</script>`,
    ].join('')

    return `${analytics}${head}`
  },
  async viteFinal(config, { configType }) {
    // spatial-boundary.mjs は ESM なので動的 import で読む（このファイルは CJS）
    const { THREE_DEDUPE, THREE_OPTIMIZE_DEPS } =
      await import('../scripts/spatial-boundary.mjs')
    // 環境変数を明示的に読み込む（.envファイルから）
    const freshEnv = loadEnv(configType, path.resolve(__dirname, '..'), 'VITE_')

    return mergeConfig(config, {
      plugins: [fileUrlResolvePlugin],
      resolve: {
        alias: {
          '@': path.resolve(__dirname, '../src'),
        },
        // three が 2 つ読み込まれると instanceof と描画が壊れる。1 つに寄せる
        dedupe: THREE_DEDUPE,
      },
      // manualChunks は使わない（禁止。pnpm check:3d-boundary が止める）。
      // three を 1 チャンクにまとめると preview の入口から静的に import され、
      // 3D を使わない story でも three を読み込むことになる
      //
      // esbuild の target を esnext に上げて、
      // Storybook が注入する supported overrides (destructuring 強制降格) を回避
      build: {
        target: 'esnext',
      },
      // build.target は本番ビルドにしか効かない。dev サーバーの依存事前バンドルは
      // optimizeDeps 側の esbuild が担うため、同じ手当てをこちらにも入れる。
      // これが無いと @ai-sdk/gateway 等の destructuring が降格対象になり、
      // `storybook dev` が数千件のエラーで起動に失敗する。
      // @ai-sdk/gateway は addon-mcp ではなく本体依存の ai から来る
      // （`pnpm why @ai-sdk/gateway` で ai 6.x → @ai-sdk/gateway の 1 経路のみ）
      //
      // three 系も最初から事前バンドルに入れる。3D の story を開いた時点で
      // 発見されると、dev サーバーが依存を組み直して preview を再読み込みする
      optimizeDeps: {
        include: THREE_OPTIMIZE_DEPS,
        esbuildOptions: {
          target: 'esnext',
          supported: { destructuring: true },
        },
      },
      // 環境変数をdefineに追加
      //
      // 資格情報は build（configType === 'PRODUCTION'）では常に空にする。
      // define した値はバンドルに平文で焼き込まれ、配信された時点で
      // 無認証の GET で誰でも取得できるため、共有ビルドに載せてはいけない。
      // 環境変数の設定漏れに頼らず、ビルド種別で機械的に落とす。
      // 公開ビルドで AI を動かす場合は VITE_API_BASE のバックエンド経由か、
      // 利用者が自分のキーを入力する運用（設定パネル）を使う。
      define: {
        'import.meta.env.VITE_MAPBOX_ACCESS_TOKEN': JSON.stringify(
          configType === 'PRODUCTION'
            ? ''
            : freshEnv.VITE_MAPBOX_ACCESS_TOKEN || ''
        ),
        'import.meta.env.VITE_OPENAI_API_KEY': JSON.stringify(
          configType === 'PRODUCTION' ? '' : freshEnv.VITE_OPENAI_API_KEY || ''
        ),
        'import.meta.env.VITE_OPENAI_MODEL': JSON.stringify(
          freshEnv.VITE_OPENAI_MODEL || 'gpt-6-luna'
        ),
      },
    })
  },
}

module.exports = config
