// For more info, see https://github.com/storybookjs/eslint-plugin-storybook#configuration-flat-config-format

import eslint from '@eslint/js'
import eslintConfigPrettier from 'eslint-config-prettier'
import * as eslintPluginImport from 'eslint-plugin-import'
import eslintPluginReact from 'eslint-plugin-react'
import eslintPluginReactHooks from 'eslint-plugin-react-hooks'
import eslintPluginTailwindCSS from 'eslint-plugin-tailwindcss'
import eslintPluginUnusedImports from 'eslint-plugin-unused-imports'
import tseslint from 'typescript-eslint'

import {
  DS_CORE_FORBIDDEN_PATTERNS,
  DS_CORE_MODULES,
  DS_CORE_VIOLATION_MESSAGE,
} from './scripts/ds-core.mjs'
import {
  DS_EQUIVALENT,
  RESTRICTED_MUI_IMPORTS,
} from './scripts/ds-equivalents.mjs'
import {
  BANNED_DREI_IMPORTS,
  BANNED_DREI_MESSAGE,
  RUNTIME_DIR,
  RUNTIME_PACKAGES,
  SPATIAL_BOUNDARY_MESSAGE,
} from './scripts/spatial-boundary.mjs'

/** 使わないと分かっている名前は `_` で始める。JS と TS の両方の規則で同じ扱いにする */
const UNUSED_VARS_OPTIONS = {
  vars: 'all',
  varsIgnorePattern: '^_',
  args: 'after-used',
  argsIgnorePattern: '^_',
}

/** 書かれていたら必ず誤りか古い書き方だと言い切れるもの */
const ALWAYS_WRONG_RULES = [
  'no-debugger',
  'no-empty',
  'no-constant-condition',
  'no-duplicate-case',
  'no-fallthrough',
  'no-var',
  'prefer-const',
  'no-prototype-builtins',
]

/**
 * 部品の型注釈に使わせない型。`FC` と `React.FC` は構文木の形が違うので、
 * 1 つの型につき、名前だけの参照と React 経由の参照の 2 つを止める
 */
const BANNED_COMPONENT_TYPES = [
  { type: 'FC', bareName: 'React.FC' },
  { type: 'FunctionComponent', bareName: 'FunctionComponent' },
]

const bannedComponentTypeMessage = (name) =>
  `🚨 ${name} の使用は禁止されています。代わりに通常の関数定義とprops型定義を使用してください。See CODING_RULES.md for details.`

const BANNED_COMPONENT_TYPE_SELECTORS = BANNED_COMPONENT_TYPES.flatMap(
  ({ type, bareName }) => [
    {
      selector: `TSTypeReference[typeName.name='${type}']`,
      message: bannedComponentTypeMessage(bareName),
    },
    {
      selector: `TSTypeReference[typeName.left.name='React'][typeName.right.name='${type}']`,
      message: bannedComponentTypeMessage(`React.${type}`),
    },
  ]
)

/** 外部のうち、並びの先頭か末尾へ寄せるもの */
const pinExternal = (pattern, position) => ({
  pattern,
  group: 'external',
  position,
})

/** import の並び。外から順に、外部・自前（@/）・相対パス・型 */
const IMPORT_ORDER_OPTIONS = {
  groups: [
    'builtin',
    'external',
    'internal',
    ['parent', 'sibling'],
    'index',
    'object',
    'type',
  ],
  pathGroups: [
    pinExternal('@mui/icons-material/**', 'before'),
    pinExternal('@mui/material', 'after'),
    pinExternal('react', 'after'),
    { pattern: '@/**', group: 'internal', position: 'after' },
  ],
  distinctGroup: false,
  'newlines-between': 'always',
  alphabetize: { order: 'asc', caseInsensitive: true },
}

export default tseslint.config({
  ignores: [
    '**/node_modules',
    '**/.turbo',
    '**/dist',
    '**/.next',
    '**/storybook-static',
    '*.d.ts',
    '*.config.js',
    '*.config.ts',
    '**/public',
    '**/test-reports',
    '.git',
    '.vscode',
    '.idea',
    '.DS_Store',
    'pnpm-lock.yaml',
    'pnpm-debug.log',
    'routeTree.gen.ts',
    '**/gql',
    '.schema',
    '**/.env*',
    "~/.continue",
    // テストファイルを完全に除外
    '**/__tests__/**/*',
    '**/*.test.ts',
    '**/*.test.tsx',
    '**/test/**/*',
    '**/src/test/**/*'
  ],
}, {
  languageOptions: {
    parser: tseslint.parser,
    parserOptions: {
      ecmaVersion: 2020,
      sourceType: 'module',
      ecmaFeatures: { jsx: true },
    },
    // globals は書かない。未定義の名前は no-undef ではなく型検査が見つける
  },
  plugins: {
    import: eslintPluginImport,
    'unused-imports': eslintPluginUnusedImports,
    react: eslintPluginReact,
    'react-hooks': eslintPluginReactHooks,
    tailwindcss: eslintPluginTailwindCSS,
  },
  settings: {
    react: {
      version: 'detect',
    },
  },
  rules: {
    'import/order': ['error', IMPORT_ORDER_OPTIONS],
    'unused-imports/no-unused-imports': 'error',
    'unused-imports/no-unused-vars': ['error', UNUSED_VARS_OPTIONS],
    ...Object.fromEntries(ALWAYS_WRONG_RULES.map((rule) => [rule, 'error'])),
  },
}, {
  files: ['**/*.ts', '**/*.tsx'],
  extends: [
    tseslint.configs.strict,
    eslintPluginReact.configs.flat.recommended,
    eslintPluginReact.configs.flat['jsx-runtime'],
  ],
  rules: {
    ...eslintPluginReactHooks.configs.recommended.rules,
    '@typescript-eslint/no-unused-vars': ['error', UNUSED_VARS_OPTIONS],
    // CLAUDE.md は any を禁止と書いている。warn のままだと lint に
    // --max-warnings が無い限り一度も落ちないので、宣言に合わせて error にする
    '@typescript-eslint/no-explicit-any': 'error',
    '@typescript-eslint/no-non-null-assertion': 'error',
    '@typescript-eslint/no-extra-non-null-assertion': 'warn',
    '@typescript-eslint/no-namespace': ['error', { allowDeclarations: true }],
    'react/display-name': 'off',
    'no-restricted-syntax': ['error', ...BANNED_COMPONENT_TYPE_SELECTORS],
  },
}, {
  // プロダクト側から MUI を直に取らせない（DS に同等品があるものだけ）
  //
  // 対象はアプリと LP だけ。DS 本体 (src/components) は MUI を包む側なので
  // 当然 MUI を import する。Storybook の story も比較のために直に使う。
  //
  // 一覧は scripts/ds-equivalents.mjs が単一ソース。計測 (pnpm ds:adoption)
  // と同じ表を見るので、片方だけ更新されて食い違うことがない。
  name: 'kaze/ds-first',
  files: ['apps/*/src/**/*.{ts,tsx}', 'src/pages/**/*.{ts,tsx}'],
  rules: {
    'no-restricted-imports': [
      'error',
      {
        // 名前ごとに 1 エントリにする。まとめて 1 つの message にすると
        // 対応表 20 件分が毎回出て、肝心の置き換え先が読み取れない
        paths: RESTRICTED_MUI_IMPORTS.map((name) => ({
          name: '@mui/material',
          importNames: [name],
          message: `DS の ${DS_EQUIVALENT[name]} を使ってください。レイアウト原始要素 (Box / Grid / Stack / Typography 等) は対象外です。`,
        })),
      },
    ],
  },
}, {
  // named export で統一する（禁止パターン C03）
  //
  // 書いてあるだけで止めるものが無く、**33 箇所で破られていた**。同じ部品が
  // default と named の両方で取れると、AI が生成するコードの import 形式が
  // 揃わない。ルールを残すなら止める仕組みを付ける。
  //
  // story の `export default meta` は Storybook の仕様なので対象外。
  name: 'kaze/named-exports-only',
  files: [
    'src/components/**/*.{ts,tsx}',
    'src/themes/**/*.{ts,tsx}',
    'src/layouts/**/*.{ts,tsx}',
    'src/utils/**/*.{ts,tsx}',
    'apps/*/src/**/*.{ts,tsx}',
  ],
  ignores: ['**/*.stories.{ts,tsx}', '**/*.config.{ts,tsx}'],
  rules: {
    'import/no-default-export': 'error',
  },
}, {
  // DS コア層に UI ライブラリを持ち込ませない
  //
  // 「MUI があってもなくても使えるデザインシステム」にするための境界線。
  // 部品 10,321 行を一度に剥がすのは無理なので、外から使いたい層
  // （トークン・色の計算・タイポグラフィ）だけ先に線を引いて固定する。
  //
  // 一覧は scripts/ds-core.mjs が単一ソース。同じ表を
  // coreDependencies.test.ts も見ており、そちらは依存グラフを辿るので
  // 「コア以外のファイル経由で MUI が入る」経路も塞ぐ。
  name: 'kaze/ds-core-no-ui-library',
  files: DS_CORE_MODULES,
  rules: {
    'no-restricted-imports': [
      'error',
      {
        patterns: DS_CORE_FORBIDDEN_PATTERNS.map((group) => ({
          group: [group],
          message: DS_CORE_VIOLATION_MESSAGE,
        })),
      },
    ],
  },
}, {
  // three.js を runtime の外で値として import させない（3D の二層構成）
  //
  // three を import してよいのは src/components/spatial/three だけ。DOM の殻と
  // アプリは /* @__PURE__ */ lazy(() => import(...)) で遅延読み込みする。
  // これが崩れると初期チャンクに three（gzip で約 150KB）が乗る。
  //
  // **キーを @typescript-eslint/no-restricted-imports に分けている。**
  // flat config では同じルールキーを持つ後のブロックが前のブロックの設定を
  // 丸ごと上書きする。ds-first（apps/*/src）と ds-core は素の
  // no-restricted-imports を使っているので、同じキーにすると apps で
  // DS ファーストの制限が黙って消える。型だけの import は実行時に消えるので許す。
  //
  // 単一ソースは scripts/spatial-boundary.mjs。依存グラフを辿る検査
  // （pnpm check:3d-boundary）も同じ表を見る。
  name: 'kaze/spatial-runtime-boundary',
  files: ['src/**/*.{ts,tsx}', 'apps/*/src/**/*.{ts,tsx}'],
  ignores: [`${RUNTIME_DIR}/**`],
  rules: {
    '@typescript-eslint/no-restricted-imports': [
      'error',
      {
        // `three` のような 1 語の gitignore 形式は '../three/x' にも当たるので、
        // 1 語のものは paths（完全一致）、`/*` を含むものは patterns に振り分ける
        paths: RUNTIME_PACKAGES.filter((p) => !p.includes('*')).map((name) => ({
          name,
          message: SPATIAL_BOUNDARY_MESSAGE,
          allowTypeImports: true,
        })),
        patterns: [
          {
            group: RUNTIME_PACKAGES.filter((p) => p.includes('*')),
            message: SPATIAL_BOUNDARY_MESSAGE,
            allowTypeImports: true,
          },
          {
            // runtime のファイルを殻から静的に import するのも同じ違反
            // （'../three/scenes/X' / '@/components/spatial/three/...'）
            regex: '^(\\.{1,2}/|@/|~/)(.*/)?three(/|$)',
            message: SPATIAL_BOUNDARY_MESSAGE,
            allowTypeImports: true,
          },
        ],
      },
    ],
  },
}, {
  // runtime の中でも、外部ネットワークの資産を取りに行く drei 部品は使わない
  // （CDN の HDR / テクスチャ / フォント / GPU ベンチマーク表）
  name: 'kaze/spatial-no-banned-drei',
  files: [`${RUNTIME_DIR}/**/*.{ts,tsx}`],
  rules: {
    '@typescript-eslint/no-restricted-imports': [
      'error',
      {
        paths: [
          {
            name: '@react-three/drei',
            importNames: BANNED_DREI_IMPORTS,
            message: BANNED_DREI_MESSAGE,
          },
        ],
        patterns: [
          {
            group: ['@react-three/drei/*'],
            importNames: BANNED_DREI_IMPORTS,
            message: BANNED_DREI_MESSAGE,
          },
        ],
      },
    ],
  },
}, {
  // R3F の JSX は three のプロパティ（args・geometry・intensity など）を取るので、
  // DOM の属性名で判定する react/no-unknown-property は runtime では誤検出になる
  name: 'kaze/spatial-r3f-jsx',
  files: [`${RUNTIME_DIR}/**/*.tsx`],
  rules: {
    'react/no-unknown-property': 'off',
  },
}, {
  name: 'eslint-config-prettier',
  ...eslintConfigPrettier,
});
