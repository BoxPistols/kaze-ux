#!/usr/bin/env node
/**
 * three.js（WebGL）が初期読み込みに漏れていないことを、**依存グラフを辿って**確かめる。
 *
 *   pnpm check:3d-boundary
 *   node scripts/check-3d-boundary.mjs --root <dir>   # fixture 用
 *
 * ## なぜ ESLint と別に要るか
 *
 * ESLint はファイル単位でしか見ない。runtime の外で three を直接 import する
 * ことは止められるが、「入口 → 殻 → runtime のファイルを静的 import」の経路は
 * 1 ファイルずつ見ると全部合法に見える。ここでは入口から静的 import を辿り、
 * three と runtime ディレクトリに届かないことを確かめる（check-ds-core.mjs と同じ方式）。
 *
 * ## 何を検査するか
 *
 * - (a) three の値 import が RUNTIME_DIR の中にしか無い（apps も対象）
 * - (b) 入口から静的な経路で three / RUNTIME_DIR に到達しない
 *       （動的 import の辺は遅延読み込みなので辿らない。型だけの import も辿らない）
 * - (c) lock の中で three・fiber・camera-controls がそれぞれ 1 版だけ
 * - (d) ビルド設定に manualChunks が無い
 * - (e) runtime を指す lazy() に /* @__PURE__ *\/ が付いている
 *
 * 表の単一ソースは scripts/spatial-boundary.mjs（ESLint も同じ表を見る）。
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, resolve, sep } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

import {
  BUILD_CONFIG_FILES,
  ENTRY_FILES,
  isRuntimePackage,
  RUNTIME_DIR,
  SINGLE_VERSION_PACKAGES,
  SPATIAL_BOUNDARY_MESSAGE,
} from './spatial-boundary.mjs'

const DEFAULT_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')

const SOURCE_EXT = /\.(ts|tsx|js|jsx|mjs|cjs)$/
const SKIP_DIRS = new Set([
  'node_modules',
  'dist',
  'storybook-static',
  'gh-pages',
  'coverage',
  '.turbo',
])

/** パス区切りを / にそろえる（Windows でも同じ比較ができるように） */
const toPosix = (p) => p.split(sep).join('/')

/** `apps/*` のような 1 段の glob を展開する */
const expandGlob = (root, pattern) => {
  const parts = pattern.split('/')
  let bases = ['']
  for (const part of parts) {
    const next = []
    for (const base of bases) {
      if (part === '*') {
        const dir = join(root, base)
        if (!existsSync(dir) || !statSync(dir).isDirectory()) continue
        for (const name of readdirSync(dir)) {
          if (SKIP_DIRS.has(name)) continue
          next.push(base ? `${base}/${name}` : name)
        }
      } else {
        next.push(base ? `${base}/${part}` : part)
      }
    }
    bases = next
  }
  return bases.filter((p) => existsSync(join(root, p)))
}

/** ディレクトリ配下のソースを全部拾う */
const walk = (root, dir, out = []) => {
  const abs = join(root, dir)
  if (!existsSync(abs)) return out
  for (const name of readdirSync(abs)) {
    if (SKIP_DIRS.has(name)) continue
    const rel = `${dir}/${name}`
    const st = statSync(join(root, rel))
    if (st.isDirectory()) walk(root, rel, out)
    else if (SOURCE_EXT.test(name) && !name.endsWith('.d.ts')) out.push(rel)
  }
  return out
}

/**
 * コメントを落とす。文字列の中身までは解釈しない。
 * URL（`https://...`）で行末まで消えないよう、`//` の直前が `:` のものは残す。
 * 検査の目的（import 文・manualChunks・lazy の検出）にはこれで足りる。
 */
const stripComments = (source) =>
  source.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/(^|[^:])\/\/.*$/gm, '$1')

/**
 * import / export の参照先を拾う。
 *
 * - kind: 'static' | 'dynamic'
 * - typeOnly: `import type` / `export type` / 全指定子が `type` 付き
 */
const importsOf = (source) => {
  const code = stripComments(source)
  const found = []
  // import ... from 'x' / export ... from 'x'（複数行に対応）
  //
  // 句の中に別の import / export が入らないようにする。このリポジトリは
  // セミコロンを書かないので、`[^;]` だけだと前の文から跨いでしまい、
  // `export type X = Y` の `type` を次の import のものと読み違える
  const fromRe =
    /\b(import|export)\s+(type\s+)?((?:(?!\b(?:import|export)\b)[^'";])*?)\s*\bfrom\s*['"]([^'"]+)['"]/g
  for (const m of code.matchAll(fromRe)) {
    const clause = m[3]
    let typeOnly = Boolean(m[2])
    // import { type A, type B } from 'x' — 指定子が全部 type なら値は入らない
    const braces = clause.match(/^\{([\s\S]*)\}$/)
    if (!typeOnly && braces) {
      const names = braces[1]
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
      if (names.length && names.every((n) => n.startsWith('type '))) {
        typeOnly = true
      }
    }
    found.push({ spec: m[4], kind: 'static', typeOnly })
  }
  // import 'x'（副作用のみ）
  for (const m of code.matchAll(/\bimport\s*['"]([^'"]+)['"]/g)) {
    found.push({ spec: m[1], kind: 'static', typeOnly: false })
  }
  // import('x')（動的）
  for (const m of code.matchAll(/\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g)) {
    found.push({ spec: m[1], kind: 'dynamic', typeOnly: false })
  }
  return found
}

/** 拡張子を省略した参照を実ファイルへ解決する */
const resolveFile = (root, base) => {
  for (const cand of [
    base,
    `${base}.ts`,
    `${base}.tsx`,
    `${base}.js`,
    `${base}.jsx`,
    `${base}.mjs`,
    `${base}/index.ts`,
    `${base}/index.tsx`,
    `${base}/index.js`,
  ]) {
    const abs = join(root, cand)
    if (existsSync(abs) && statSync(abs).isFile()) return toPosix(cand)
  }
  return null
}

/**
 * specifier をリポジトリ内のファイルへ解決する。
 *
 * - 相対: そのまま
 * - `@/`: ルートの src（apps からも同じ。各 tsconfig の paths と一致）
 * - `~/`: そのアプリの src
 * - それ以外の bare: null（node_modules は辿らない）
 */
const resolveSpec = (root, fromFile, spec) => {
  if (spec.startsWith('.')) {
    return resolveFile(root, toPosix(join(dirname(fromFile), spec)))
  }
  if (spec.startsWith('@/')) {
    return resolveFile(root, `src/${spec.slice(2)}`)
  }
  if (spec.startsWith('~/')) {
    const app = fromFile.match(/^apps\/[^/]+/)
    if (!app) return null
    return resolveFile(root, `${app[0]}/src/${spec.slice(2)}`)
  }
  return null
}

const isLocal = (spec) =>
  spec.startsWith('.') || spec.startsWith('@/') || spec.startsWith('~/')

const inRuntimeDir = (file) =>
  file === RUNTIME_DIR || file.startsWith(`${RUNTIME_DIR}/`)

const isTestFile = (file) =>
  /(^|\/)__tests__\//.test(file) || /\.(test|spec)\.[cm]?[jt]sx?$/.test(file)

/** 検査対象のソース: src/** と apps/*\/src/** */
const listSources = (root) => {
  const files = walk(root, 'src')
  for (const app of expandGlob(root, 'apps/*/src')) walk(root, app, files)
  return files
}

/** (a) runtime の外にある three の値 import */
const checkValueImports = (root, files) => {
  const violations = []
  for (const file of files) {
    if (inRuntimeDir(file) || isTestFile(file)) continue
    const source = readFileSync(join(root, file), 'utf8')
    for (const { spec, typeOnly } of importsOf(source)) {
      if (typeOnly || !isRuntimePackage(spec)) continue
      violations.push(
        `(a) ${file}: '${spec}'\n      ${SPATIAL_BOUNDARY_MESSAGE}`
      )
    }
  }
  return violations
}

/** (b) 入口から静的な経路で three / runtime に届くか */
const checkEntryReach = (root) => {
  const entries = ENTRY_FILES.flatMap((p) =>
    p.includes('*') ? expandGlob(root, p) : [p]
  )
  const violations = []
  const missing = entries.filter((f) => !existsSync(join(root, f)))
  const present = entries.filter((f) => existsSync(join(root, f)))
  if (present.length === 0) {
    violations.push(
      `(b) 入口ファイルが 1 つも見つかりません（${ENTRY_FILES.join(', ')}）。検査していないのに緑になるため失敗にします`
    )
    return { violations, visited: 0, entries: present, missing }
  }

  // 親をたどって経路を示せるように、BFS で親を覚える
  const parent = new Map()
  const queue = []
  for (const e of present) {
    parent.set(e, null)
    queue.push(e)
  }
  const pathTo = (file) => {
    const chain = []
    for (let cur = file; cur; cur = parent.get(cur)) chain.unshift(cur)
    return chain.join(' → ')
  }

  while (queue.length) {
    const file = queue.shift()
    if (inRuntimeDir(file)) {
      violations.push(
        `(b) 入口から runtime に静的に届いています\n      ${pathTo(file)}\n      ` +
          '殻から runtime へは lazy(() => import(...)) で繋いでください'
      )
      continue
    }
    if (!SOURCE_EXT.test(file)) continue
    const source = readFileSync(join(root, file), 'utf8')
    for (const { spec, kind, typeOnly } of importsOf(source)) {
      if (kind === 'dynamic' || typeOnly) continue
      if (isRuntimePackage(spec)) {
        violations.push(
          `(b) 入口から '${spec}' に静的に届いています\n      ${pathTo(file)} → ${spec}`
        )
        continue
      }
      if (!isLocal(spec)) continue
      const target = resolveSpec(root, file, spec)
      if (!target || parent.has(target)) continue
      parent.set(target, file)
      queue.push(target)
    }
  }
  return { violations, visited: parent.size, entries: present, missing }
}

/** (c) lock の中で 1 版だけか */
const checkLockVersions = (root) => {
  const lockPath = join(root, 'pnpm-lock.yaml')
  if (!existsSync(lockPath)) {
    return ['(c) pnpm-lock.yaml がありません']
  }
  const lock = readFileSync(lockPath, 'utf8')
  const violations = []
  for (const name of SINGLE_VERSION_PACKAGES) {
    const escaped = name.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')
    // packages: / snapshots: のキー（例: `  three@0.182.0:` / `  '@react-three/fiber@8.18.0(...)':`）
    const re = new RegExp(`^ {2}'?${escaped}@(\\d[^(':\\s]*)`, 'gm')
    const versions = new Set([...lock.matchAll(re)].map((m) => m[1]))
    if (versions.size === 0) {
      violations.push(`(c) lock に ${name} がありません`)
    } else if (versions.size > 1) {
      violations.push(
        `(c) ${name} が ${versions.size} 版に分かれています: ${[...versions].join(', ')}\n      ` +
          '版が分かれると THREE のインスタンスが 2 つになり、instanceof と描画が壊れます'
      )
    }
  }
  return violations
}

/** (d) manualChunks が無いか */
const checkManualChunks = (root) => {
  const violations = []
  const files = BUILD_CONFIG_FILES.flatMap((p) =>
    p.includes('*') ? expandGlob(root, p) : [p]
  ).filter((f) => existsSync(join(root, f)))
  for (const file of files) {
    const code = stripComments(readFileSync(join(root, file), 'utf8'))
    if (/\bmanualChunks\b/.test(code)) {
      violations.push(
        `(d) ${file}: manualChunks があります\n      ` +
          'three を 1 チャンクにまとめると入口から静的に import され、初期読み込みに three が乗ります。' +
          '分割は動的 import に任せてください'
      )
    }
  }
  return violations
}

/** (e) runtime を指す lazy() に @__PURE__ が付いているか */
const checkPureLazy = (root, files) => {
  const violations = []
  const lazyRe =
    /(\/\*\s*[#@]__PURE__\s*\*\/\s*)?\b(?:React\.)?lazy\s*\(\s*(?:async\s*)?\(\s*\)\s*=>\s*\{?\s*(?:return\s+)?import\s*\(\s*['"]([^'"]+)['"]/g
  for (const file of files) {
    if (isTestFile(file)) continue
    // コメントを落とすと @__PURE__ も消えるので、元のソースに当てる
    const source = readFileSync(join(root, file), 'utf8')
    for (const m of source.matchAll(lazyRe)) {
      const spec = m[2]
      const target = isLocal(spec) ? resolveSpec(root, file, spec) : null
      const pointsToRuntime =
        isRuntimePackage(spec) ||
        (target !== null && inRuntimeDir(target)) ||
        /(^|\/)three\//.test(spec)
      if (pointsToRuntime && !m[1]) {
        const line = source.slice(0, m.index).split('\n').length
        violations.push(
          `(e) ${file}:${line}: lazy(() => import('${spec}')) に /* @__PURE__ */ がありません\n      ` +
            '付けないと lazy() の呼び出しが副作用扱いになり、殻が tree-shaking で落ちません'
        )
      }
    }
  }
  return violations
}

/** すべての検査を走らせて結果を返す（テストから直接呼べるように） */
export const runChecks = ({ root = DEFAULT_ROOT } = {}) => {
  const files = listSources(root)
  const reach = checkEntryReach(root)
  const violations = [
    ...checkValueImports(root, files),
    ...reach.violations,
    ...checkLockVersions(root),
    ...checkManualChunks(root),
    ...checkPureLazy(root, files),
  ]
  return {
    violations,
    stats: {
      sources: files.length,
      entries: reach.entries,
      missingEntries: reach.missing,
      reached: reach.visited,
    },
  }
}

const main = () => {
  const rootArg = process.argv.indexOf('--root')
  const root = rootArg >= 0 ? resolve(process.argv[rootArg + 1]) : DEFAULT_ROOT
  const { violations, stats } = runChecks({ root })

  console.log(
    `ソース ${stats.sources} ファイル / 入口 ${stats.entries.length} 件から静的に到達 ${stats.reached} ファイル / ` +
      `runtime: ${RUNTIME_DIR}`
  )
  if (stats.missingEntries.length) {
    console.log(`（存在しない入口: ${stats.missingEntries.join(', ')}）`)
  }

  if (violations.length) {
    console.error(`\n❌ 3D の境界に違反があります (${violations.length} 件)`)
    for (const v of violations) console.error(`   ${v}`)
    process.exit(1)
  }
  console.log(
    '\n✅ three は runtime の中だけにあり、入口から静的には届きません（初期チャンクに three は 0 バイト）'
  )
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(resolve(process.argv[1])).href
) {
  main()
}
