// @vitest-environment node
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'

import { ESLint } from 'eslint'
import { afterEach, describe, expect, it } from 'vitest'

import { runChecks } from '../check-3d-boundary.mjs'
import { BANNED_DREI_IMPORTS, RUNTIME_DIR } from '../spatial-boundary.mjs'

/**
 * 3D 境界の検査そのものを検査する。
 *
 * 「既知の違反を検出すること」と「正しい構成で誤検出しないこと」の両方を置く。
 * 片方だけだと、何も検出しない実装でも半分は通る。
 */

const SCRIPT = resolve(import.meta.dirname, '../check-3d-boundary.mjs')
const REPO_ROOT = resolve(import.meta.dirname, '../..')

const LOCK_OK = `lockfileVersion: '9.0'

packages:

  '@react-three/fiber@8.18.0':
    resolution: {integrity: sha512-x}

  camera-controls@2.10.1:
    resolution: {integrity: sha512-x}

  three@0.182.0:
    resolution: {integrity: sha512-x}

snapshots:

  '@react-three/fiber@8.18.0(react@18.3.1)(three@0.182.0)':
    dependencies:
      three: 0.182.0

  camera-controls@2.10.1(three@0.182.0):
    dependencies:
      three: 0.182.0

  three@0.182.0: {}
`

/** 正しい構成の最小リポジトリ */
const BASE_FILES = {
  'pnpm-lock.yaml': LOCK_OK,
  'vite.config.ts': `// manualChunks は禁止（コメントの中は数えない）
export const config = { build: { target: 'esnext' } }
`,
  'src/index.ts': `export * from './components/spatial/core'
`,
  'src/main.tsx': `import { Shell } from './components/spatial/core'
export const app = Shell
`,
  'src/components/spatial/core/index.ts': `export { Shell } from './Shell'
`,
  'src/components/spatial/core/Shell.tsx': `import { lazy } from 'react'

import type { Mesh } from 'three'

export type ShellMesh = Mesh

// 殻から runtime へは動的 import だけで繋ぐ
const Scene = /* @__PURE__ */ lazy(() =>
  import('../three/scenes/Scene').then((m) => ({ default: m.Scene }))
)

export const Shell = Scene
`,
  [`${RUNTIME_DIR}/scenes/Scene.tsx`]: `import { Canvas } from '@react-three/fiber'
import { Mesh } from 'three'

export const Scene = () => [Canvas, Mesh]
`,
  'apps/demo/src/main.tsx': `import { Shell } from '@/components/spatial/core'
import { page } from '~/pages/Home'

export const app = [Shell, page]
`,
  'apps/demo/src/pages/Home.tsx': `export const page = 'home'
`,
  '.storybook/preview.tsx': `import '../src/index'
`,
}

const roots = []

/** fixture を作る。overrides の値が null ならそのファイルを消す */
const makeFixture = (overrides = {}) => {
  const root = mkdtempSync(join(tmpdir(), 'kaze-3d-boundary-'))
  roots.push(root)
  const files = { ...BASE_FILES, ...overrides }
  for (const [rel, content] of Object.entries(files)) {
    if (content === null) continue
    const abs = join(root, rel)
    mkdirSync(dirname(abs), { recursive: true })
    writeFileSync(abs, content)
  }
  return root
}

const violationsOf = (overrides) =>
  runChecks({ root: makeFixture(overrides) }).violations

afterEach(() => {
  while (roots.length) rmSync(roots.pop(), { recursive: true, force: true })
})

describe('check-3d-boundary', () => {
  it('正しい構成では違反なし（型だけの import と @__PURE__ 付き lazy は通す）', () => {
    const result = runChecks({ root: makeFixture() })
    expect(result.violations).toEqual([])
    // 入口が全部見つかり、app の入口も展開されている
    expect(result.stats.entries).toContain('apps/demo/src/main.tsx')
    expect(result.stats.reached).toBeGreaterThan(4)
  })

  it('(a) runtime の外で three を値 import したら検出する', () => {
    const v = violationsOf({
      'src/components/spatial/core/Bad.ts': `import { Vector3 } from 'three'
export const v = new Vector3()
`,
    })
    expect(
      v.some((s) => s.startsWith('(a) src/components/spatial/core/Bad.ts'))
    ).toBe(true)
  })

  it('(a) apps の中でも検出する', () => {
    const v = violationsOf({
      'apps/demo/src/pages/Scene.tsx': `import { Canvas } from '@react-three/fiber'
export const c = Canvas
`,
    })
    expect(
      v.some((s) => s.startsWith('(a) apps/demo/src/pages/Scene.tsx'))
    ).toBe(true)
  })

  it('(a) 前の文の `export type` を次の import の type と読み違えない', () => {
    const v = violationsOf({
      'src/components/spatial/core/Tricky.ts': `export type Size = number
import { Mesh } from 'three'
export const m = Mesh
`,
    })
    expect(
      v.some((s) => s.startsWith('(a) src/components/spatial/core/Tricky.ts'))
    ).toBe(true)
  })

  it('(b) 入口から runtime へ静的に届いたら経路付きで検出する', () => {
    const v = violationsOf({
      'src/components/spatial/core/index.ts': `export { Shell } from './Shell'
export { Scene } from '../three/scenes/Scene'
`,
    })
    const hit = v.find((s) => s.startsWith('(b)'))
    expect(hit).toBeDefined()
    expect(hit).toContain('src/index.ts')
    expect(hit).toContain(`${RUNTIME_DIR}/scenes/Scene.tsx`)
  })

  it('(b) アプリの ~/ 経由でも辿る', () => {
    const v = violationsOf({
      'apps/demo/src/pages/Home.tsx': `import { Scene } from '@/components/spatial/three/scenes/Scene'
export const page = Scene
`,
    })
    expect(
      v.some(
        (s) => s.startsWith('(b)') && s.includes('apps/demo/src/pages/Home.tsx')
      )
    ).toBe(true)
  })

  it('(b) 入口が 1 つも無ければ失敗する（黙って緑にしない）', () => {
    const v = violationsOf({
      'src/index.ts': null,
      'src/main.tsx': null,
      'apps/demo/src/main.tsx': null,
      '.storybook/preview.tsx': null,
    })
    expect(v.some((s) => s.startsWith('(b) 入口ファイルが 1 つも'))).toBe(true)
  })

  it('(c) lock で three が 2 版に分かれたら検出する', () => {
    const v = violationsOf({
      'pnpm-lock.yaml': `${LOCK_OK}
  three@0.183.0: {}
`,
    })
    expect(v.some((s) => s.startsWith('(c) three が 2 版'))).toBe(true)
  })

  it('(c) lock に camera-controls が無ければ検出する', () => {
    const v = violationsOf({
      'pnpm-lock.yaml': LOCK_OK.replace(/camera-controls/g, 'other-controls'),
    })
    expect(v.some((s) => s.startsWith('(c) lock に camera-controls'))).toBe(
      true
    )
  })

  it('(d) manualChunks を検出する（apps の設定も見る）', () => {
    const v = violationsOf({
      'apps/demo/vite.config.ts': `export const c = {
  build: { rollupOptions: { output: { manualChunks: { three: ['three'] } } } },
}
`,
    })
    expect(v.some((s) => s.startsWith('(d) apps/demo/vite.config.ts'))).toBe(
      true
    )
  })

  it('(e) runtime を指す lazy() に @__PURE__ が無ければ検出する', () => {
    const v = violationsOf({
      'src/components/spatial/core/Shell.tsx': `import { lazy } from 'react'

const Scene = lazy(() =>
  import('../three/scenes/Scene').then((m) => ({ default: m.Scene }))
)

export const Shell = Scene
`,
    })
    expect(
      v.some((s) => s.startsWith('(e) src/components/spatial/core/Shell.tsx:3'))
    ).toBe(true)
  })

  it('(e) runtime 以外を指す lazy() は対象外', () => {
    const v = violationsOf({
      'apps/demo/src/routes.tsx': `import { lazy } from 'react'
export const Home = lazy(() => import('./pages/Home').then((m) => ({ default: m.page })))
`,
    })
    expect(v).toEqual([])
  })

  it('CLI: fixture の違反では exit 1、正しい構成では exit 0', () => {
    const bad = makeFixture({
      'vite.config.ts': `export const c = { build: { rollupOptions: { output: { manualChunks: () => 'x' } } } }
`,
    })
    const ng = spawnSync(process.execPath, [SCRIPT, '--root', bad], {
      encoding: 'utf8',
    })
    expect(ng.status).toBe(1)
    expect(ng.stderr).toContain('(d) vite.config.ts')

    const ok = spawnSync(process.execPath, [SCRIPT, '--root', makeFixture()], {
      encoding: 'utf8',
    })
    expect(ok.status).toBe(0)
  })

  it('このリポジトリ自身が境界を守っている', () => {
    const { violations, stats } = runChecks({ root: REPO_ROOT })
    expect(violations).toEqual([])
    expect(stats.missingEntries).toEqual([])
  })
})

/**
 * ESLint 側の境界。
 *
 * flat config では同じルールキーを持つ後のブロックが前を上書きする。
 * 3D の制限を素の no-restricted-imports に足すと、apps で ds-first の
 * 制限が黙って消える。print-config で両方が残っていることを確かめる。
 */
describe('eslint の 3D 境界', () => {
  const RESTRICTED = /no-restricted-imports$/

  const lint = async (file, code) => {
    const eslint = new ESLint({ cwd: REPO_ROOT })
    const [result] = await eslint.lintText(code, {
      filePath: join(REPO_ROOT, file),
    })
    return result.messages
      .filter((m) => RESTRICTED.test(m.ruleId ?? ''))
      .map((m) => `${m.ruleId}|${m.message}`)
  }

  it('print-config: apps で ds-first と 3D の制限が両方残っている', () => {
    const res = spawnSync(
      join(REPO_ROOT, 'node_modules/.bin/eslint'),
      ['--print-config', 'apps/saas-dashboard/src/main.tsx'],
      { cwd: REPO_ROOT, encoding: 'utf8' }
    )
    expect(res.status).toBe(0)
    const { rules } = JSON.parse(res.stdout)

    // ds-first（素のキー）: @mui/material の TextField 等が止まったまま
    const dsFirst = rules['no-restricted-imports']
    expect(dsFirst?.[0]).toBe(2)
    const muiNames = dsFirst[1].paths
      .filter((p) => p.name === '@mui/material')
      .flatMap((p) => p.importNames)
    expect(muiNames).toContain('TextField')

    // 3D（@typescript-eslint のキー）: three が止まっている
    const spatial = rules['@typescript-eslint/no-restricted-imports']
    expect(spatial?.[0]).toBe(2)
    expect(spatial[1].paths.map((p) => p.name)).toContain('three')
  }, 30000)

  it('runtime の外: 値 import は止め、型だけの import と動的 import は通す', async () => {
    expect(
      await lint(
        'src/components/spatial/core/Fixture.tsx',
        "import { Mesh } from 'three'\nexport const m = Mesh\n"
      )
    ).toHaveLength(1)
    expect(
      await lint(
        'src/components/spatial/core/Fixture.tsx',
        "import { Canvas } from '@react-three/fiber'\nexport const c = Canvas\n"
      )
    ).toHaveLength(1)
    expect(
      await lint(
        'src/components/spatial/core/Fixture.tsx',
        "import { x } from '../three/scenes/X'\nexport const d = x\n"
      )
    ).toHaveLength(1)
    expect(
      await lint(
        'src/components/spatial/core/Fixture.tsx',
        "import type { Mesh } from 'three'\nexport type M = Mesh\n"
      )
    ).toEqual([])
    expect(
      await lint(
        'src/components/spatial/core/Fixture.tsx',
        "export const load = () => import('../three/scenes/X')\n"
      )
    ).toEqual([])
  }, 30000)

  it('apps: 3D と ds-first の両方で止まる', async () => {
    const messages = await lint(
      'apps/saas-dashboard/src/Fixture.tsx',
      "import { TextField } from '@mui/material'\nimport { Canvas } from '@react-three/fiber'\nexport const f = [TextField, Canvas]\n"
    )
    expect(messages.some((m) => m.startsWith('no-restricted-imports|'))).toBe(
      true
    )
    expect(
      messages.some((m) =>
        m.startsWith('@typescript-eslint/no-restricted-imports|')
      )
    ).toBe(true)
  }, 30000)

  it('runtime の中: three は通し、禁止の drei 部品だけ止める', async () => {
    const file = `${RUNTIME_DIR}/scenes/Fixture.tsx`
    expect(
      await lint(
        file,
        "import { OrbitControls } from '@react-three/drei'\nimport { Mesh } from 'three'\nexport const s = [OrbitControls, Mesh]\n"
      )
    ).toEqual([])
    for (const name of BANNED_DREI_IMPORTS) {
      expect(
        await lint(
          file,
          `import { ${name} } from '@react-three/drei'\nexport const s = ${name}\n`
        )
      ).toHaveLength(1)
    }
  }, 30000)
})
