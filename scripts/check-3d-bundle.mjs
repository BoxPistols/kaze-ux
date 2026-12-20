#!/usr/bin/env node
/**
 * **ビルドした成果物（dist）**で、three.js が初期読み込みに乗っていないこと・
 * 3D 画面の追加読み込みが予算の中にあることを確かめる。
 *
 *   pnpm check:3d-bundle                     LP（dist）と 3 アプリ（apps/X/dist）
 *   pnpm check:3d-bundle --combined dist     vercel-build の 1 オリジン構成
 *                                            （dist / dist/saas / dist/kaze-eats / dist/sky-kaze）
 *   pnpm check:3d-bundle --target lp=<dir>   面ごとに出力先を差し替える（複数可）
 *   pnpm check:3d-bundle --json              結果を JSON で出す
 *
 * ## なぜ check:3d-boundary と別に要るか
 *
 * check:3d-boundary はソースの import を辿る。実際にどのチャンクに何が入るかは
 * バンドラが決めるので、ソースが正しくても成果物で崩れることがある
 * （manualChunks で three を 1 チャンクにまとめると、そのチャンクが入口から
 * 静的に import される。実測で確認済み）。ここでは index.html から
 * 実際に読まれるファイルを辿って確かめる。
 *
 * ## 何を検査するか
 *
 * - (a) 初期チャンク（index.html の module script と modulepreload、そこから
 *       静的 import で届くもの）に WebGLRenderer と `THREE.` の痕跡が 0 件
 * - (b) modulepreload に three を含むチャンクが無い（先読みは初期読み込みと同じ）
 * - (c) 3D 画面の追加読み込み（three に届く動的 import の先と、そこから静的に
 *       届くチャンクのうち初期チャンクでないもの）の gzip が
 *       BUDGET_WARN_KB を超えたら警告、BUDGET_FAIL_KB を超えたら失敗。
 *       three を含むチャンク 1 つ単位でも同じ予算で測る
 * - (d) 面ごとに許した scene 以外から three に届かない。
 *       kaze-eats は注文追跡の JourneyScene3D だけが WebGL を使う
 *       （それ以外の面と低性能端末は SVG / CSS の遠近で描く）
 * - (e) 出力先が無い・index.html が無い・入口のファイルが見つからないときは失敗
 *       （検査していないのに緑になるのを防ぐ）
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { basename, dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { gzipSync } from 'node:zlib'

const DEFAULT_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')

/** 3D 画面の追加読み込みの予算（gzip, KB）。tech の決定値 */
export const BUDGET_WARN_KB = 260
export const BUDGET_FAIL_KB = 300

/**
 * three が入っている痕跡。minify しても残る文字列だけを使う
 * （WebGLRenderer はクラス名として、`THREE.` は警告文の接頭辞として残る）
 */
const THREE_TRACES = [/WebGLRenderer/, /THREE\./]

/**
 * 面ごとの設定。
 * scenes は three に届いてよい動的 import の先（ファイル名の接頭辞）。
 * null は制限なし（境界と予算だけを見る）。
 */
export const SURFACES = [
  { name: 'lp', dir: 'dist', combined: '', scenes: null },
  {
    name: 'saas-dashboard',
    dir: 'apps/saas-dashboard/dist',
    combined: 'saas',
    scenes: null,
  },
  {
    name: 'kaze-eats',
    dir: 'apps/kaze-eats/dist',
    combined: 'kaze-eats',
    // 計画からの変更: kaze-eats は注文追跡の Journey だけ WebGL を使う
    scenes: ['JourneyScene3D'],
  },
  {
    name: 'sky-kaze',
    dir: 'apps/sky-kaze/dist',
    combined: 'sky-kaze',
    scenes: null,
  },
]

const kb = (bytes) => Math.round((bytes / 1024) * 10) / 10

/** 外部の URL（http: / data: など）か */
const isExternal = (href) =>
  /^[a-z][a-z0-9+.-]*:/i.test(href) || href.startsWith('//')

/**
 * index.html の参照を dist の中のファイルに解決する。
 * アプリは /saas/ のようなベースパスでビルドされるので、先頭の段を
 * 1 つずつ落としながら実在するものを探す。
 */
const resolveHref = (distDir, href) => {
  const clean = href.split(/[?#]/)[0]
  if (!clean || isExternal(clean)) return null
  if (!clean.startsWith('/')) {
    const p = join(distDir, clean)
    return existsSync(p) ? p : null
  }
  const parts = clean.split('/').filter(Boolean)
  for (let i = 0; i < parts.length; i++) {
    const p = join(distDir, ...parts.slice(i))
    if (existsSync(p) && statSync(p).isFile()) return p
  }
  return null
}

/** index.html から module script と modulepreload の参照を取り出す */
export const parseIndexHtml = (html) => {
  const scripts = []
  const preloads = []
  for (const m of html.matchAll(/<script\b[^>]*>/gi)) {
    const tag = m[0]
    if (!/type\s*=\s*["']module["']/i.test(tag)) continue
    const src = tag.match(/\bsrc\s*=\s*["']([^"']+)["']/i)
    if (src) scripts.push(src[1])
  }
  for (const m of html.matchAll(/<link\b[^>]*>/gi)) {
    const tag = m[0]
    if (!/rel\s*=\s*["']modulepreload["']/i.test(tag)) continue
    const href = tag.match(/\bhref\s*=\s*["']([^"']+)["']/i)
    if (href) preloads.push(href[1])
  }
  return { scripts, preloads }
}

/**
 * ビルドされた ESM から import を取り出す。
 * - 静的: `import{a as b}from"./x.js"` / `import"./x.js"` / `export*from"./x.js"`
 * - 動的: `import("./x.js")`
 * 文字列の中身までは解析しない（minify 後のチャンクは相対の .js だけを指す）。
 */
export const parseChunkImports = (code) => {
  const staticSpecs = new Set()
  const dynamicSpecs = new Set()
  const staticRe =
    /(?:^|[^\w$.])(?:import|export)\s*(?:[\w$]+\s*,?\s*)?(?:\*\s*as\s*[\w$]+|\*|\{[^}]*\})?\s*(?:from)?\s*["'](\.{1,2}\/[^"']+\.js)["']/g
  for (const m of code.matchAll(staticRe)) staticSpecs.add(m[1])
  for (const m of code.matchAll(
    /(?:^|[^\w$.])import\s*\(\s*["'](\.{1,2}\/[^"']+\.js)["']\s*\)/g
  )) {
    dynamicSpecs.add(m[1])
  }
  return { staticSpecs: [...staticSpecs], dynamicSpecs: [...dynamicSpecs] }
}

/** three の痕跡があるか */
export const hasThreeTrace = (code) => THREE_TRACES.some((re) => re.test(code))

/** .js を読み、import の辺と痕跡を持つ表を作る（読んだものは覚えておく） */
const createGraph = () => {
  const cache = new Map()
  const load = (file) => {
    if (cache.has(file)) return cache.get(file)
    const code = readFileSync(file, 'utf8')
    const { staticSpecs, dynamicSpecs } = parseChunkImports(code)
    const resolveSpec = (spec) => {
      const p = resolve(dirname(file), spec)
      return existsSync(p) ? p : null
    }
    const node = {
      file,
      bytes: Buffer.byteLength(code),
      gzip: gzipSync(code).length,
      three: hasThreeTrace(code),
      statics: staticSpecs.map(resolveSpec).filter(Boolean),
      dynamics: dynamicSpecs.map(resolveSpec).filter(Boolean),
      unresolved: [...staticSpecs, ...dynamicSpecs].filter(
        (s) => !resolveSpec(s)
      ),
    }
    cache.set(file, node)
    return node
  }
  /** 静的 import だけで届くファイル（start を含む） */
  const staticClosure = (starts) => {
    const seen = new Set()
    const stack = [...starts]
    while (stack.length) {
      const f = stack.pop()
      if (seen.has(f)) continue
      seen.add(f)
      for (const next of load(f).statics) stack.push(next)
    }
    return seen
  }
  return { load, staticClosure }
}

/** dist の .js をすべて列挙する */
const listJs = (dir) => {
  const out = []
  const walk = (d) => {
    for (const name of readdirSync(d)) {
      const p = join(d, name)
      const st = statSync(p)
      if (st.isDirectory()) walk(p)
      else if (name.endsWith('.js')) out.push(p)
    }
  }
  walk(dir)
  return out
}

/** scene 名の接頭辞に合うか（Vite のチャンク名は `名前-hash.js`） */
const matchesScene = (file, scenes) =>
  scenes.some((s) => basename(file).startsWith(`${s}-`))

/** 1 つの面を検査する */
export const checkSurface = ({ name, dir, scenes = null }) => {
  const errors = []
  const warnings = []
  const result = {
    name,
    dir,
    initial: [],
    threeChunks: [],
    scenes: [],
    errors,
    warnings,
  }

  // (e) 出力が無ければ検査できない
  const indexHtml = join(dir, 'index.html')
  if (!existsSync(dir) || !existsSync(indexHtml)) {
    errors.push(
      `(e) ${dir}/index.html がありません。先にビルドしてください（検査せずに通すことはしません）`
    )
    return result
  }
  const html = readFileSync(indexHtml, 'utf8')
  const { scripts, preloads } = parseIndexHtml(html)
  const entryFiles = []
  for (const href of scripts) {
    const p = resolveHref(dir, href)
    if (p) entryFiles.push(p)
    else errors.push(`(e) 入口 ${href} が ${dir} の中に見つかりません`)
  }
  const preloadFiles = []
  for (const href of preloads) {
    const p = resolveHref(dir, href)
    if (p) preloadFiles.push(p)
    else errors.push(`(e) modulepreload ${href} が ${dir} の中に見つかりません`)
  }
  if (entryFiles.length === 0) {
    errors.push(`(e) ${dir}/index.html に module script がありません`)
    return result
  }

  const graph = createGraph()
  const rel = (f) => relative(dir, f)

  // (a) 初期チャンク: 入口と modulepreload から静的に届くもの
  const initial = graph.staticClosure([...entryFiles, ...preloadFiles])
  result.initial = [...initial].map(rel).sort()
  for (const f of initial) {
    const node = graph.load(f)
    if (node.three) {
      errors.push(
        `(a) 初期チャンク ${rel(f)} に three の痕跡（WebGLRenderer / THREE.）があります。` +
          '殻から runtime へは /* @__PURE__ */ lazy(() => import(...)) だけで繋いでください'
      )
    }
    for (const spec of node.unresolved) {
      errors.push(`(e) ${rel(f)} の import ${spec} が解決できません`)
    }
  }

  // (b) modulepreload に three を含むチャンクが無い
  for (const f of graph.staticClosure(preloadFiles)) {
    if (graph.load(f).three) {
      errors.push(
        `(b) modulepreload が three を含む ${rel(f)} を先読みしています（初期読み込みに乗るのと同じ）`
      )
    }
  }

  // three を含むチャンク（1 つ単位の予算）
  const all = listJs(dir)
  for (const f of all) {
    const node = graph.load(f)
    if (!node.three) continue
    result.threeChunks.push({
      file: rel(f),
      bytes: node.bytes,
      gzip: node.gzip,
    })
  }

  // (c)(d) 3D 画面の追加読み込み: three に届く動的 import の先ごと。
  // 「追加」は、その import を呼ぶチャンク（遅延ページなど）とその静的な依存が
  // 読み込み済みである前提で数える。呼ぶ側が複数あれば、いちばん重い場合を採る
  const importers = new Map()
  for (const f of all) {
    for (const d of graph.load(f).dynamics) {
      const list = importers.get(d) ?? []
      list.push(f)
      importers.set(d, list)
    }
  }
  const threeReachedBy = new Map()
  for (const [root, callers] of importers) {
    const closure = graph.staticClosure([root])
    const threeFiles = [...closure].filter((f) => graph.load(f).three)
    if (threeFiles.length === 0) continue
    let worst = { gzip: -1, files: [], via: '' }
    for (const caller of callers) {
      const loaded = graph.staticClosure([caller])
      const extra = [...closure].filter(
        (f) => !initial.has(f) && !loaded.has(f)
      )
      const gzip = extra.reduce((sum, f) => sum + graph.load(f).gzip, 0)
      if (gzip > worst.gzip) worst = { gzip, files: extra, via: caller }
    }
    result.scenes.push({
      root: rel(root),
      via: rel(worst.via),
      files: worst.files.map(rel).sort(),
      gzip: worst.gzip,
    })
    for (const t of threeFiles) {
      const list = threeReachedBy.get(t) ?? []
      list.push(root)
      threeReachedBy.set(t, list)
    }
  }

  const budget = (label, gzip) => {
    if (gzip > BUDGET_FAIL_KB * 1024) {
      errors.push(
        `(c) ${label} が gzip ${kb(gzip)}KB で、失敗の予算 ${BUDGET_FAIL_KB}KB を超えています`
      )
    } else if (gzip > BUDGET_WARN_KB * 1024) {
      warnings.push(
        `(c) ${label} が gzip ${kb(gzip)}KB で、警告の予算 ${BUDGET_WARN_KB}KB を超えています`
      )
    }
  }
  for (const c of result.threeChunks) budget(`three を含む ${c.file}`, c.gzip)
  for (const s of result.scenes)
    budget(`3D 画面 ${s.root} の追加読み込み`, s.gzip)

  // (d) 許した scene 以外から three に届かない
  if (scenes) {
    for (const s of result.scenes) {
      if (!matchesScene(join(dir, s.root), scenes)) {
        errors.push(
          `(d) ${name} では ${scenes.join(' / ')} だけが three を読めます。` +
            `${s.root} の動的 import から three に届いています`
        )
      }
    }
    for (const c of result.threeChunks) {
      const roots = threeReachedBy.get(join(dir, c.file)) ?? []
      if (roots.length === 0) {
        errors.push(
          `(d) ${name} の ${c.file} は three を含みますが、どの動的 import からも届きません`
        )
      }
    }
  }

  // three を含むのに、どの動的 import からも届かないチャンクは不明な読み込み
  for (const c of result.threeChunks) {
    const abs = join(dir, c.file)
    if (!threeReachedBy.has(abs) && !initial.has(abs)) {
      warnings.push(
        `${c.file} は three を含みますが、動的 import からの経路が見つかりませんでした（使われていない可能性）`
      )
    }
  }

  return result
}

/** 引数から検査する面を決める */
export const resolveSurfaces = (argv, root = DEFAULT_ROOT) => {
  const combinedAt = argv.indexOf('--combined')
  const combined =
    combinedAt >= 0 ? resolve(root, argv[combinedAt + 1] ?? 'dist') : null
  const overrides = new Map()
  argv.forEach((a, i) => {
    if (a !== '--target') return
    const [key, ...rest] = String(argv[i + 1] ?? '').split('=')
    if (key && rest.length) overrides.set(key, resolve(root, rest.join('=')))
  })
  const onlyAt = argv.indexOf('--only')
  const only =
    onlyAt >= 0 ? new Set(String(argv[onlyAt + 1] ?? '').split(',')) : null
  return SURFACES.filter((s) => !only || only.has(s.name)).map((s) => ({
    ...s,
    dir:
      overrides.get(s.name) ??
      (combined ? join(combined, s.combined) : resolve(root, s.dir)),
  }))
}

/** すべての面を検査する（テストから直接呼べるように） */
export const runChecks = (surfaces) => surfaces.map((s) => checkSurface(s))

const main = () => {
  const argv = process.argv.slice(2)
  const surfaces = resolveSurfaces(argv)
  const results = runChecks(surfaces)

  if (argv.includes('--json')) {
    console.log(JSON.stringify(results, null, 2))
  } else {
    for (const r of results) {
      console.log(`\n■ ${r.name}  (${relative(DEFAULT_ROOT, r.dir) || '.'})`)
      if (r.initial.length) {
        const leaked = r.errors.filter((e) => e.startsWith('(a)')).length
        console.log(
          `  初期チャンク ${r.initial.length} 件: three の痕跡 ${leaked} 件`
        )
      }
      for (const c of r.threeChunks) {
        console.log(`  three を含む ${c.file}: gzip ${kb(c.gzip)}KB`)
      }
      for (const s of r.scenes) {
        console.log(
          `  3D 画面 ${s.root}: 追加読み込み gzip ${kb(s.gzip)}KB（${s.files.length} ファイル、呼び出し元 ${s.via}）`
        )
      }
      if (r.threeChunks.length === 0 && r.errors.length === 0) {
        console.log('  three を含むチャンクはありません')
      }
      for (const w of r.warnings) console.log(`  ⚠️  ${w}`)
    }
  }

  const errors = results.flatMap((r) => r.errors.map((e) => `[${r.name}] ${e}`))
  if (errors.length) {
    console.error(
      `\n❌ 3D の成果物の検査に違反があります (${errors.length} 件)`
    )
    for (const e of errors) console.error(`   ${e}`)
    process.exit(1)
  }
  console.log(
    `\n✅ 初期チャンクに three は 0 バイト。3D 画面の追加読み込みは ${BUDGET_FAIL_KB}KB（gzip）以内`
  )
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(resolve(process.argv[1])).href
) {
  main()
}
