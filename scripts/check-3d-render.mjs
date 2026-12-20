#!/usr/bin/env node
/**
 * ビルドした Storybook を**実際に WebGL で描画して**、3D の約束を確かめる。
 *
 *   pnpm build-storybook && pnpm check:3d-render
 *   node scripts/check-3d-render.mjs --dir <storybook-static>   出力先を差し替える
 *   RENDER_URL=http://localhost:6006 pnpm check:3d-render        配信中のものを使う
 *   pnpm check:3d-render --only theme,lost                       一部だけ回す
 *
 * ヘッドレス Chromium の SwiftShader（ソフトウェアの WebGL）で描く。
 * SwiftShader は tier 判定で low になるので、?3d= と toolbar の globals で
 * tier を high に固定する（GPU の無い CI でも high の経路を通すため）。
 *
 * ## なぜ単体テストと別に要るか
 *
 * jsdom には WebGL が無い。単体テストは three を mock して「殻が正しく
 * 振る舞うか」を見るが、色空間・描画の停止・context の喪失・外部への通信は
 * 本物のブラウザで描かないと分からない（sRGB と線形を取り違えると、
 * 型もテストも通ったまま色だけがずれる）。
 *
 * ## 何を検査するか（どれも 1 件でも外れたら exit 1）
 *
 * - ready: 描けた（data-scene-state=ready）ときに canvas が空でない
 * - idle: 描き終えてから 1 秒、draw 呼び出しが増えない（frameloop=demand）
 * - reduced: 動きを減らすと decor の canvas を作らず、平面と立体の切替が即時
 * - no-webgl: --disable-webgl で、表と理由（role=status）が出る
 * - lost: WEBGL_lose_context で、表と再表示のボタンが出る（押すと戻る）
 * - theme: 6 テーマで、柱の上面の色が平面の色と ΔE2000 ≤ 3、
 *          面（上面・側面）と地のコントラストが 3:1 以上
 * - decor-stop: 意匠が spatialDecor.autoStopMs（5 秒）で止まる
 * - budget: 同時に生きている WebGL の canvas が 2 以下
 * - network: 3D が外部へ通信しない（Storybook の外枠が読むフォントと GA は
 *            tier=off の同じ story で測った基準から差し引く）
 * - console: THREE の警告と deprecated の警告が 0 件
 * - announce: Shift + → で視点を回すと、live region に要約が出る
 */
import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs'
import { createServer } from 'node:http'
import { dirname, extname, join, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

import { chromium } from 'playwright'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const argv = process.argv.slice(2)
const argOf = (name) => {
  const i = argv.indexOf(name)
  return i >= 0 ? argv[i + 1] : undefined
}
const STATIC_DIR = resolve(ROOT, argOf('--dir') ?? 'storybook-static')
const ONLY = argOf('--only') ? new Set(argOf('--only').split(',')) : null

// ---------------------------------------------------------------------------
// 値（トークンの単一ソースから読む）
// ---------------------------------------------------------------------------

/**
 * spatialTokens.ts から数値を読む。このスクリプトは node で直接動かすので
 * TS を import できない。読めなければ黙って既定値にせず失敗させる
 * （値がずれたまま検査が通るのを防ぐ）。
 */
const TOKENS_SRC = readFileSync(
  join(ROOT, 'src/themes/spatialTokens.ts'),
  'utf8'
)
const readToken = (block, key) => {
  const start = TOKENS_SRC.indexOf(`export const ${block} = {`)
  if (start < 0) throw new Error(`spatialTokens.ts に ${block} がありません`)
  const body = TOKENS_SRC.slice(start, TOKENS_SRC.indexOf('} as const', start))
  const m = body.match(new RegExp(`\\b${key}:\\s*([0-9.]+)`))
  if (!m) throw new Error(`spatialTokens.ts の ${block}.${key} を読めません`)
  return Number(m[1])
}
const SHADE = {
  top: readToken('spatialShade', 'top'),
  sideLit: readToken('spatialShade', 'sideLit'),
  sideShade: readToken('spatialShade', 'sideShade'),
}
const AUTO_STOP_MS = readToken('spatialDecor', 'autoStopMs')
const MAX_LIVE = readToken('spatialTier', 'maxLiveContexts')

/** 柱の上面の色と平面の色の差の上限（CIEDE2000） */
const MAX_DELTA_E = 3
/** 面と地のコントラストの下限（WCAG 1.4.11 の非テキスト） */
const MIN_FACE_CONTRAST = 3
/** 色を「描かれている」と数える最小の画素数（縁の混色を拾わない） */
const MIN_PIXELS = 24
/** これ以下の transition は即時とみなす（秒） */
const INSTANT_S = 0.001
/** 静止を確かめる時間（ms） */
const IDLE_MS = 1000

/**
 * 6 テーマ。Storybook の theme の値（toolbar の globals）。
 * preview が描けない組み合わせは、実際に当たったスキームを読んで
 * 「未検査」として名指しする（黙って別のテーマを測らない）。
 */
const THEMES = [
  { value: 'light', mode: 'light', scheme: 'kaze' },
  { value: 'light-dracula', mode: 'light', scheme: 'dracula' },
  { value: 'light-monotone', mode: 'light', scheme: 'monotone' },
  { value: 'dark-kaze', mode: 'dark', scheme: 'kaze' },
  { value: 'dark-dracula', mode: 'dark', scheme: 'dracula' },
  { value: 'dark-monotone', mode: 'dark', scheme: 'monotone' },
]

const STORY = {
  columns: 'components-spatial-columns3d--spatial',
  columnsFlat: 'components-spatial-columns3d--default',
  container: 'components-spatial-containerview3d--spatial',
  journey: 'components-spatial-journeyscene--web-gl',
  decor: 'components-spatial-decorstage--web-gl',
  /** data の立体が 2 つ並ぶページ（同時に生かす枠をちょうど使い切る） */
  pair: 'patterns-flat-and-3d--overview',
}

// ---------------------------------------------------------------------------
// 色の計算
// ---------------------------------------------------------------------------

const parseRgb = (css) => {
  const m = String(css).match(/rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/)
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null
}
const hex = ([r, g, b]) =>
  '#' +
  [r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')
const toLinear = (c) => {
  const v = c / 255
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
}
const toSrgb = (v) =>
  255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055)
/** 無照明の面係数を掛けた色（three は線形で掛けて sRGB で出す） */
const shadeColor = (rgb, k) => rgb.map((c) => toSrgb(toLinear(c) * k))
const luminance = ([r, g, b]) =>
  0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b)
const contrast = (a, b) => {
  const [l1, l2] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (l1 + 0.05) / (l2 + 0.05)
}
const toLab = (rgb) => {
  const [r, g, b] = rgb.map(toLinear)
  const x = (0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047
  const y = 0.2126 * r + 0.7152 * g + 0.0722 * b
  const z = (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883
  const f = (t) => (t > 216 / 24389 ? Math.cbrt(t) : (841 / 108) * t + 4 / 29)
  return [116 * f(y) - 16, 500 * (f(x) - f(y)), 200 * (f(y) - f(z))]
}
/** CIEDE2000 */
export const deltaE2000 = (rgb1, rgb2) => {
  const [L1, a1, b1] = toLab(rgb1)
  const [L2, a2, b2] = toLab(rgb2)
  const rad = Math.PI / 180
  const C1 = Math.hypot(a1, b1)
  const C2 = Math.hypot(a2, b2)
  const Cm = (C1 + C2) / 2
  const G = 0.5 * (1 - Math.sqrt(Cm ** 7 / (Cm ** 7 + 25 ** 7)))
  const ap1 = (1 + G) * a1
  const ap2 = (1 + G) * a2
  const Cp1 = Math.hypot(ap1, b1)
  const Cp2 = Math.hypot(ap2, b2)
  const hue = (b, a) => {
    const h = Math.atan2(b, a) / rad
    return h < 0 ? h + 360 : h
  }
  const hp1 = Cp1 === 0 ? 0 : hue(b1, ap1)
  const hp2 = Cp2 === 0 ? 0 : hue(b2, ap2)
  const dL = L2 - L1
  const dC = Cp2 - Cp1
  let dh = 0
  if (Cp1 * Cp2 !== 0) {
    dh = hp2 - hp1
    if (dh > 180) dh -= 360
    else if (dh < -180) dh += 360
  }
  const dH = 2 * Math.sqrt(Cp1 * Cp2) * Math.sin((dh / 2) * rad)
  const Lm = (L1 + L2) / 2
  const Cpm = (Cp1 + Cp2) / 2
  let hm = hp1 + hp2
  if (Cp1 * Cp2 !== 0) {
    if (Math.abs(hp1 - hp2) > 180) hm += hp1 + hp2 < 360 ? 360 : -360
    hm /= 2
  }
  const T =
    1 -
    0.17 * Math.cos((hm - 30) * rad) +
    0.24 * Math.cos(2 * hm * rad) +
    0.32 * Math.cos((3 * hm + 6) * rad) -
    0.2 * Math.cos((4 * hm - 63) * rad)
  const dTheta = 30 * Math.exp(-(((hm - 275) / 25) ** 2))
  const Rc = 2 * Math.sqrt(Cpm ** 7 / (Cpm ** 7 + 25 ** 7))
  const Sl = 1 + (0.015 * (Lm - 50) ** 2) / Math.sqrt(20 + (Lm - 50) ** 2)
  const Sc = 1 + 0.045 * Cpm
  const Sh = 1 + 0.015 * Cpm * T
  const Rt = -Math.sin(2 * dTheta * rad) * Rc
  return Math.sqrt(
    (dL / Sl) ** 2 +
      (dC / Sc) ** 2 +
      (dH / Sh) ** 2 +
      Rt * (dC / Sc) * (dH / Sh)
  )
}

/** 画素の表から、色に最も近い（ΔE の小さい）描かれた色を探す */
const nearest = (histogram, rgb) => {
  let best = { de: Infinity, rgb: null, count: 0 }
  for (const [r, g, b, count] of histogram) {
    if (count < MIN_PIXELS) continue
    const de = deltaE2000(rgb, [r, g, b])
    if (de < best.de) best = { de, rgb: [r, g, b], count }
  }
  return best
}

// ---------------------------------------------------------------------------
// 配信
// ---------------------------------------------------------------------------

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.json': 'application/json',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.wasm': 'application/wasm',
}

/** storybook-static を配る（背景プロセスを残さないため、同じプロセスで配る） */
const serveStatic = (dir) =>
  new Promise((resolvePromise) => {
    const server = createServer((req, res) => {
      const path = decodeURIComponent(new URL(req.url, 'http://x').pathname)
      let file = resolve(dir, `.${path}`)
      if (!file.startsWith(dir + sep) && file !== dir) {
        res.statusCode = 403
        res.end()
        return
      }
      if (existsSync(file) && statSync(file).isDirectory()) {
        file = join(file, 'index.html')
      }
      if (!existsSync(file)) {
        res.statusCode = 404
        res.end()
        return
      }
      res.setHeader(
        'content-type',
        MIME[extname(file)] ?? 'application/octet-stream'
      )
      createReadStream(file).pipe(res)
    })
    server.listen(0, '127.0.0.1', () => resolvePromise(server))
  })

// ---------------------------------------------------------------------------
// ブラウザでの計測
// ---------------------------------------------------------------------------

/**
 * ページに先に仕込む計器。
 * - draw 呼び出しの回数（WebGL1 / 2 の描画命令をすべて数える）
 * - 作られた WebGL の context（生きている数を数える）
 */
const INSTRUMENT = () => {
  window.__kaze3d = { draws: 0, contexts: [], maxLive: 0 }
  const state = window.__kaze3d
  const names = [
    'drawArrays',
    'drawElements',
    'drawArraysInstanced',
    'drawElementsInstanced',
    'drawRangeElements',
  ]
  for (const Ctor of [
    window.WebGLRenderingContext,
    window.WebGL2RenderingContext,
  ]) {
    if (!Ctor) continue
    for (const name of names) {
      const original = Ctor.prototype[name]
      if (typeof original !== 'function') continue
      Ctor.prototype[name] = function (...args) {
        state.draws += 1
        return original.apply(this, args)
      }
    }
  }
  const live = () =>
    state.contexts.filter((c) => c.canvas.isConnected && !c.gl.isContextLost())
      .length
  const getContext = HTMLCanvasElement.prototype.getContext
  HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
    const gl = getContext.call(this, type, ...rest)
    if (
      gl &&
      /webgl/i.test(String(type)) &&
      !state.contexts.some((c) => c.gl === gl)
    ) {
      state.contexts.push({ canvas: this, gl })
    }
    return gl
  }
  // 生きている数の最大を見張る（作られた瞬間だけでなく、間の重なりも拾う）
  setInterval(() => {
    state.maxLive = Math.max(state.maxLive, live())
  }, 50)
  state.live = live
}

/** 外部（配信元以外）の通信。data: と blob: は数えない */
const isExternal = (url, origin) =>
  !url.startsWith(origin) && !/^(data|blob|about|chrome-extension):/.test(url)

const createRun = async ({ base, browser }) => {
  const console3d = []
  const pageErrors = []
  const consoleErrors = []
  const external = []

  const open = async (
    id,
    {
      theme = 'light',
      tier = 'high',
      reducedMotion = 'no-preference',
      forceSpatial = false,
      viewport,
      scenario = 'normal',
    } = {}
  ) => {
    const context = await browser.newContext({
      viewport: viewport ?? { width: 1200, height: 900 },
      reducedMotion,
    })
    // 外部への通信は記録して止める（CI のネットワークに結果を左右させない）
    await context.route('**/*', (route) => {
      const url = route.request().url()
      if (isExternal(url, base)) {
        external.push({ id, tier, url })
        return route.abort()
      }
      return route.continue()
    })
    const page = await context.newPage()
    page.on('console', (msg) => {
      const text = msg.text()
      if (msg.type() === 'error') {
        consoleErrors.push({ id, text: text.split('\n')[0].slice(0, 160) })
      }
      if (!['warning', 'error'].includes(msg.type())) return
      if (/THREE\.|deprecat/i.test(text)) {
        console3d.push({
          id,
          scenario,
          type: msg.type(),
          text: text.slice(0, 240),
        })
      }
    })
    page.on('pageerror', (err) => {
      pageErrors.push({ id, text: String(err).slice(0, 240) })
    })
    await page.addInitScript(INSTRUMENT)
    if (forceSpatial) {
      // 各 story の表示の既定を「立体」に寄せる（枠の取り合いを起こすため）
      await page.addInitScript(() => {
        const getItem = Storage.prototype.getItem
        Storage.prototype.getItem = function (key) {
          return String(key).startsWith('kaze:view-mode:')
            ? 'spatial'
            : getItem.call(this, key)
        }
      })
    }
    const globals = [`theme:${theme}`, tier ? `spatialTier:${tier}` : null]
      .filter(Boolean)
      .join(';')
    const url =
      `${base}/iframe.html?id=${id}&viewMode=story&globals=${globals}` +
      (tier ? `&3d=${tier}` : '')
    await page.goto(url, { waitUntil: 'load', timeout: 60000 })
    await page.waitForSelector('#storybook-root > *', { timeout: 30000 })
    return { page, close: () => context.close() }
  }

  /** その story で出たエラー（失敗の手がかりとして添える） */
  const errorsOf = (id) =>
    [...new Set(consoleErrors.filter((e) => e.id === id).map((e) => e.text))]
      .filter((t) => !/net::|Failed to load resource/.test(t))
      .slice(0, 2)

  return { open, console3d, pageErrors, external, errorsOf }
}

/** 根の data-scene-state が期待のどれかになるまで待つ */
const waitState = async (page, selector, states, timeout = 30000) => {
  const handle = await page.waitForFunction(
    ([sel, wanted]) => {
      const el = document.querySelector(sel)
      const s = el?.getAttribute('data-scene-state')
      return s && wanted.includes(s) ? s : null
    },
    [selector, states],
    { timeout }
  )
  return handle.jsonValue()
}

/** draw の回数が msQuiet の間変わらなくなるまで待つ（最長 timeout） */
const waitDrawsSettle = async (page, msQuiet = 600, timeout = 12000) => {
  const start = Date.now()
  let last = await page.evaluate(() => window.__kaze3d.draws)
  let quietSince = Date.now()
  while (Date.now() - start < timeout) {
    await page.waitForTimeout(100)
    const now = await page.evaluate(() => window.__kaze3d.draws)
    if (now !== last) {
      last = now
      quietSince = Date.now()
    } else if (Date.now() - quietSince >= msQuiet) {
      return true
    }
  }
  return false
}

/** canvas を撮って画素の表（[r, g, b, 数]）にする。描画バッファを保持しない canvas でも撮れる */
const canvasHistogram = async (page, canvas) => {
  const png = (await canvas.screenshot({ animations: 'disabled' })).toString(
    'base64'
  )
  return page.evaluate(async (data) => {
    const img = new Image()
    img.src = `data:image/png;base64,${data}`
    await img.decode()
    const c = document.createElement('canvas')
    c.width = img.width
    c.height = img.height
    const ctx = c.getContext('2d', { willReadFrequently: true })
    ctx.drawImage(img, 0, 0)
    const px = ctx.getImageData(0, 0, c.width, c.height).data
    const counts = new Map()
    for (let i = 0; i < px.length; i += 4) {
      const key = (px[i] << 16) | (px[i + 1] << 8) | px[i + 2]
      counts.set(key, (counts.get(key) ?? 0) + 1)
    }
    const out = []
    for (const [key, n] of counts) {
      if (n >= 4) out.push([(key >> 16) & 255, (key >> 8) & 255, key & 255, n])
    }
    out.sort((a, b) => b[3] - a[3])
    return { histogram: out, total: c.width * c.height }
  }, png)
}

// ---------------------------------------------------------------------------
// 検査
// ---------------------------------------------------------------------------

const DATA_ROOT = '[data-scene-intent="data"]'
const DECOR_ROOT = '[data-scene-intent="decor"]'
const ANY_ROOT = '[data-scene-intent]'

const results = []
const record = (check, ok, detail) => {
  results.push({ check, ok, detail })
  console.log(`  ${ok ? '✓' : '✗'} [${check}] ${detail}`)
}
const warnings = []

/** ready・空でない・静止 */
const checkReadyAndIdle = async (run) => {
  console.log('\n■ 描けた canvas が空でなく、描き終えたら止まる')
  for (const [label, id, root] of [
    ['Columns3D', STORY.columns, DATA_ROOT],
    ['ContainerView3D', STORY.container, DATA_ROOT],
    ['JourneyScene', STORY.journey, ANY_ROOT],
  ]) {
    const { page, close } = await run.open(id)
    try {
      await waitState(page, root, ['ready'])
      const canvas = page.locator(`${root} canvas`).first()
      await canvas.waitFor({ state: 'visible', timeout: 10000 })
      await waitDrawsSettle(page)
      const { histogram, total } = await canvasHistogram(page, canvas)
      const significant = histogram.filter(([, , , n]) => n >= total * 0.005)
      const dominant = histogram[0]?.[3] / total
      record(
        'ready',
        significant.length >= 2 && dominant < 0.98,
        `${label}: 色 ${significant.length} 種（0.5% 以上）・最多の色 ${(dominant * 100).toFixed(1)}%`
      )
      const before = await page.evaluate(() => window.__kaze3d.draws)
      await page.waitForTimeout(IDLE_MS)
      const after = await page.evaluate(() => window.__kaze3d.draws)
      record(
        'idle',
        after === before && before > 0,
        `${label}: 描画 ${before} 回のあと、${IDLE_MS}ms で +${after - before}`
      )
    } catch (e) {
      const state = await page
        .getAttribute(root, 'data-scene-state')
        .catch(() => null)
      const errors = run.errorsOf(id)
      record(
        'ready',
        false,
        `${label}: ${String(e.message ?? e).split('\n')[0]}（state=${state}）` +
          (errors.length ? `。エラー: ${errors.join(' / ')}` : '')
      )
    } finally {
      await close()
    }
  }
}

/** 意匠が 5 秒で止まる */
const checkDecorStops = async (run) => {
  console.log(`\n■ 意匠は ${AUTO_STOP_MS}ms で止まる`)
  const { page, close } = await run.open(STORY.decor)
  try {
    await waitState(page, DECOR_ROOT, ['ready'])
    const readyAt = Date.now()
    const canvas = page.locator(`${DECOR_ROOT} canvas`).first()
    const { histogram, total } = await canvasHistogram(page, canvas)
    const significant = histogram.filter(([, , , n]) => n >= total * 0.005)
    record(
      'ready',
      significant.length >= 2,
      `DecorStage: 色 ${significant.length} 種（0.5% 以上）`
    )
    const d0 = await page.evaluate(() => window.__kaze3d.draws)
    await page.waitForTimeout(1000)
    const d1 = await page.evaluate(() => window.__kaze3d.draws)
    // 止まった後に 1 秒測る（止まるまでの余裕に 1 秒）
    await page.waitForTimeout(
      Math.max(0, AUTO_STOP_MS + 1000 - (Date.now() - readyAt))
    )
    const s0 = await page.evaluate(() => window.__kaze3d.draws)
    await page.waitForTimeout(IDLE_MS)
    const s1 = await page.evaluate(() => window.__kaze3d.draws)
    record(
      'decor-stop',
      s1 === s0,
      `DecorStage: 動いている間 +${d1 - d0}/s、${AUTO_STOP_MS + 1000}ms 後の ${IDLE_MS}ms で +${s1 - s0}`
    )
    if (d1 === d0) {
      warnings.push(
        'DecorStage: ready の直後から描画が増えていない（動きが無いので、停止の検査は自明に通っている）'
      )
    }
  } catch (e) {
    record(
      'decor-stop',
      false,
      `DecorStage: ${String(e.message ?? e).split('\n')[0]}`
    )
  } finally {
    await close()
  }
}

/** 動きを減らす */
const checkReduced = async (run) => {
  console.log('\n■ 動きを減らすと、意匠の canvas を作らず、切替は即時')
  {
    const { page, close } = await run.open(STORY.decor, {
      reducedMotion: 'reduce',
    })
    try {
      const state = await waitState(
        page,
        DECOR_ROOT,
        ['fallback', 'flat', 'ready'],
        15000
      )
      // idle の後に立体へ替わらないことも見る
      await page.waitForTimeout(3000)
      const canvases = await page.locator(`${DECOR_ROOT} canvas`).count()
      const later = await page.getAttribute(DECOR_ROOT, 'data-scene-state')
      record(
        'reduced',
        canvases === 0 && state !== 'ready' && later !== 'ready',
        `DecorStage: state=${later}、canvas ${canvases} 個`
      )
    } catch (e) {
      record(
        'reduced',
        false,
        `DecorStage: ${String(e.message ?? e).split('\n')[0]}`
      )
    } finally {
      await close()
    }
  }
  for (const reducedMotion of ['reduce', 'no-preference']) {
    const { page, close } = await run.open(STORY.columnsFlat, { reducedMotion })
    try {
      await waitState(page, DATA_ROOT, ['flat'])
      await page.click(`${DATA_ROOT} button[value="spatial"]`)
      await waitState(page, DATA_ROOT, ['ready'])
      const toSpatial = await page.$$eval(
        `${DATA_ROOT} [data-scene-layer]`,
        (els) => els.map((el) => getComputedStyle(el).transitionDuration)
      )
      // 平面へ戻した次のフレームで、平面が不透明になっているか
      const back = await page.evaluate(async (sel) => {
        document.querySelector(`${sel} button[value="flat"]`).click()
        await new Promise((r) =>
          requestAnimationFrame(() => requestAnimationFrame(r))
        )
        const flat = document.querySelector(`${sel} [data-scene-layer="flat"]`)
        return flat ? getComputedStyle(flat).opacity : null
      }, DATA_ROOT)
      // 0.01ms のような「実質ゼロ」も即時とみなす（index.css の reduce が入れる値）
      const instant = toSpatial.every((d) =>
        d.split(',').every((v) => parseFloat(v) <= INSTANT_S)
      )
      if (reducedMotion === 'reduce') {
        record(
          'reduced',
          instant && back === '1',
          `Columns3D: 層の transition ${toSpatial.join(' / ')}、平面へ戻した次のフレームの不透明度 ${back}`
        )
      } else if (instant) {
        // 減らさないときに溶かしていなければ、上の検査は何も見分けていない
        warnings.push(
          'Columns3D: 動きを減らさない設定でも切替が即時だった（reduced の検査が見分けられているか確かめること）'
        )
      }
    } catch (e) {
      record(
        'reduced',
        false,
        `Columns3D(${reducedMotion}): ${String(e.message ?? e).split('\n')[0]}`
      )
    } finally {
      await close()
    }
  }
}

/** WebGL が無効 */
const checkNoWebGL = async (base) => {
  console.log('\n■ --disable-webgl で、表と理由が出る')
  const browser = await chromium.launch({
    args: ['--disable-webgl', '--disable-webgl2'],
  })
  const run = await createRun({ base, browser })
  try {
    for (const [label, id] of [
      ['Columns3D', STORY.columns],
      ['ContainerView3D', STORY.container],
    ]) {
      const { page, close } = await run.open(id)
      try {
        const state = await waitState(page, DATA_ROOT, [
          'fallback',
          'ready',
          'flat',
        ])
        const info = await page.evaluate((sel) => {
          const root = document.querySelector(sel)
          const status = root.querySelector('[role="status"]:not([aria-live])')
          const tables = [...root.querySelectorAll('table')].filter(
            (t) =>
              t.getClientRects().length > 0 &&
              getComputedStyle(t).visibility !== 'hidden'
          )
          return {
            reason: status?.textContent?.trim() ?? '',
            tables: tables.length,
            canvases: root.querySelectorAll('canvas').length,
          }
        }, DATA_ROOT)
        record(
          'no-webgl',
          state === 'fallback' &&
            info.reason.length > 0 &&
            info.tables > 0 &&
            info.canvases === 0,
          `${label}: state=${state}、表 ${info.tables}、canvas ${info.canvases}、理由「${info.reason}」`
        )
      } catch (e) {
        record(
          'no-webgl',
          false,
          `${label}: ${String(e.message ?? e).split('\n')[0]}`
        )
      } finally {
        await close()
      }
    }
  } finally {
    await browser.close()
  }
  return run
}

/** context の喪失 */
const checkContextLost = async (run) => {
  console.log('\n■ context を失うと、表と再表示のボタンが出る')
  const { page, close } = await run.open(STORY.columns, { scenario: 'lost' })
  try {
    await waitState(page, DATA_ROOT, ['ready'])
    const lost = await page.evaluate((sel) => {
      const canvas = document.querySelector(`${sel} canvas`)
      const gl = canvas?.getContext('webgl2') ?? canvas?.getContext('webgl')
      const ext = gl?.getExtension('WEBGL_lose_context')
      if (!ext) return false
      ext.loseContext()
      return true
    }, DATA_ROOT)
    if (!lost) throw new Error('WEBGL_lose_context を取れませんでした')
    const state = await waitState(page, DATA_ROOT, ['lost', 'fallback'], 10000)
    const info = await page.evaluate((sel) => {
      const root = document.querySelector(sel)
      const status = root.querySelector('[role="status"]:not([aria-live])')
      const flat = root.querySelector('[data-scene-layer="flat"]')
      return {
        reason: status?.textContent?.trim() ?? '',
        retry: !!status?.parentElement?.querySelector('button'),
        flatShown: !!flat && getComputedStyle(flat).visibility !== 'hidden',
        table: !!flat?.querySelector('table') || !!root.querySelector('table'),
      }
    }, DATA_ROOT)
    record(
      'lost',
      state === 'lost' &&
        info.retry &&
        info.flatShown &&
        info.table &&
        info.reason.length > 0,
      `Columns3D: state=${state}、平面 ${info.flatShown}、表 ${info.table}、再表示 ${info.retry}、理由「${info.reason}」`
    )
    await page.evaluate((sel) => {
      const status = document.querySelector(
        `${sel} [role="status"]:not([aria-live])`
      )
      status?.parentElement?.querySelector('button')?.click()
    }, DATA_ROOT)
    const again = await waitState(
      page,
      DATA_ROOT,
      ['ready', 'lost', 'fallback'],
      15000
    ).catch(() => 'timeout')
    record(
      'lost',
      again === 'ready',
      `Columns3D: 再表示を押した後 state=${again}`
    )
  } catch (e) {
    record('lost', false, `Columns3D: ${String(e.message ?? e).split('\n')[0]}`)
  } finally {
    await close()
  }
}

/** 6 テーマの色とコントラスト */
const checkThemes = async (run) => {
  console.log(
    `\n■ 6 テーマで、上面の色が平面と ΔE ≤ ${MAX_DELTA_E}、面と地が ${MIN_FACE_CONTRAST}:1 以上`
  )
  for (const theme of THEMES) {
    // 動きを減らして、立ち上がりの途中ではなく最終の姿を測る
    const { page, close } = await run.open(STORY.columns, {
      theme: theme.value,
      reducedMotion: 'reduce',
    })
    try {
      const applied = await page.evaluate(() => ({
        mode: document.documentElement.getAttribute('data-theme'),
        scheme: localStorage.getItem('color-scheme'),
      }))
      if (applied.mode !== theme.mode || applied.scheme !== theme.scheme) {
        warnings.push(
          `theme ${theme.value}: Storybook が描けず ${applied.mode}-${applied.scheme} になった（未検査）。` +
            '.storybook/preview.tsx の parseThemeValue が light-<scheme> を受けると 6 テーマすべてを測れる'
        )
        console.log(
          `  - [theme] ${theme.value}: 未検査（preview が ${applied.mode}-${applied.scheme} を描いた）`
        )
        continue
      }
      await waitState(page, DATA_ROOT, ['ready'])
      await waitDrawsSettle(page)
      // 平面の表の色（同じ sceneTheme から作る）が、立体の上面の期待値
      const cells = await page.$$eval(
        `${DATA_ROOT} [data-columns-flat] tbody td`,
        (tds) =>
          tds.map((td) => ({
            bg: getComputedStyle(td).backgroundColor,
            value: Number((td.textContent ?? '').replace(/[^\d.-]/g, '')),
            text: (td.textContent ?? '').trim(),
          }))
      )
      const canvas = page.locator(`${DATA_ROOT} canvas`).first()
      const { histogram } = await canvasHistogram(page, canvas)
      const ground = histogram[0].slice(0, 3)
      const expected = new Map()
      for (const c of cells) {
        const rgb = parseRgb(c.bg)
        if (!rgb) continue
        const key = hex(rgb)
        const entry = expected.get(key) ?? { rgb, positive: false }
        if (c.text !== '' && c.value > 0) entry.positive = true
        expected.set(key, entry)
      }
      let worstDe = 0
      let worstContrast = Infinity
      const misses = []
      const lowContrast = []
      for (const [key, { rgb, positive }] of expected) {
        const top = nearest(histogram, rgb)
        worstDe = Math.max(worstDe, top.de)
        if (top.de > MAX_DELTA_E) {
          misses.push(
            `${key}（最も近い描画 ${top.rgb ? hex(top.rgb) : 'なし'}、ΔE ${top.de.toFixed(2)}）`
          )
          continue
        }
        if (!positive) continue
        // 面: 上面は描かれた色、側面は面係数を掛けた色（描かれていればそれを使う）
        const faces = [
          ['上面', top.rgb],
          ...['sideLit', 'sideShade'].map((k) => {
            const want = shadeColor(rgb, SHADE[k])
            const got = nearest(histogram, want)
            return [k, got.de <= MAX_DELTA_E ? got.rgb : want]
          }),
        ]
        for (const [name, face] of faces) {
          const ratio = contrast(face, ground)
          worstContrast = Math.min(worstContrast, ratio)
          if (ratio < MIN_FACE_CONTRAST) {
            lowContrast.push(
              `${key} の${name} ${hex(face)} と地 ${hex(ground)}: ${ratio.toFixed(2)}:1`
            )
          }
        }
      }
      record(
        'theme',
        expected.size > 0 && misses.length === 0,
        `${theme.value}: 平面の色 ${expected.size} 種、最大 ΔE ${worstDe.toFixed(2)}` +
          (misses.length ? `。描かれていない色: ${misses.join(' / ')}` : '')
      )
      record(
        'theme',
        Number.isFinite(worstContrast) && lowContrast.length === 0,
        `${theme.value}: 面と地 ${hex(ground)} の最小コントラスト ${Number.isFinite(worstContrast) ? worstContrast.toFixed(2) : '-'}:1` +
          (lowContrast.length ? `。不足: ${lowContrast.join(' / ')}` : '')
      )
    } catch (e) {
      record(
        'theme',
        false,
        `${theme.value}: ${String(e.message ?? e).split('\n')[0]}`
      )
    } finally {
      await close()
    }
  }
}

/** Shift + → で要約を読む */
const checkAnnounce = async (run) => {
  console.log('\n■ Shift + → で、live region に要約が出る')
  const { page, close } = await run.open(STORY.columns)
  try {
    await waitState(page, DATA_ROOT, ['ready'])
    await waitDrawsSettle(page)
    const viewport = page
      .locator(`${DATA_ROOT} [role="group"][tabindex="0"]:has(canvas)`)
      .first()
    await viewport.focus()
    const readLive = () =>
      page.evaluate(
        () =>
          document.activeElement
            ?.querySelector('[aria-live="polite"]')
            ?.textContent?.trim() ?? ''
      )
    const waitChange = (prev, timeout = 5000) =>
      page
        .waitForFunction(
          (p) => {
            const t =
              document.activeElement
                ?.querySelector('[aria-live="polite"]')
                ?.textContent?.trim() ?? ''
            return t && t !== p ? t : null
          },
          prev,
          { timeout }
        )
        .then((h) => h.jsonValue())
        .catch(() => '')
    // 視点の要約は同じ文だと書き換わらない（読み上げも起きない）。先に ] で
    // 選択を読ませて live region の中身を替えてから、Shift + → で要約に戻るかを見る
    const initial = await readLive()
    await page.keyboard.press(']')
    const selected = await waitChange(initial)
    if (!selected) throw new Error('] で選択の読み上げが出ませんでした')
    await page.keyboard.press('Shift+ArrowRight')
    const text = await waitChange(selected)
    record(
      'announce',
      text.length > 0,
      `Columns3D: 選択「${selected}」→ Shift + →「${text || '（出なかった）'}」`
    )
  } catch (e) {
    record(
      'announce',
      false,
      `Columns3D: ${String(e.message ?? e).split('\n')[0]}`
    )
  } finally {
    await close()
  }
}

/** 同時に生きている canvas */
const checkBudget = async (run) => {
  console.log(`\n■ 同時に生きている WebGL の canvas は ${MAX_LIVE} 以下`)
  const { page, close } = await run.open(STORY.pair, { forceSpatial: true })
  try {
    await page.waitForSelector(DATA_ROOT, { timeout: 30000 })
    await page
      .waitForFunction(
        (sel) =>
          [...document.querySelectorAll(sel)].every(
            (el) => el.getAttribute('data-scene-ready') === 'true'
          ),
        DATA_ROOT,
        { timeout: 30000 }
      )
      .catch(() => {})
    await waitDrawsSettle(page)
    const info = await page.evaluate(
      (sel) => ({
        requested: [...document.querySelectorAll(sel)].filter(
          (el) => el.getAttribute('data-scene-state') !== 'flat'
        ).length,
        maxLive: window.__kaze3d.maxLive,
        live: window.__kaze3d.live(),
      }),
      ANY_ROOT
    )
    record(
      'budget',
      info.maxLive <= MAX_LIVE,
      `${STORY.pair}: 立体を求めた ${info.requested} 個、生きている最大 ${info.maxLive}（いま ${info.live}）`
    )
    if (info.requested <= MAX_LIVE) {
      warnings.push(
        `budget: 枠（${MAX_LIVE}）を超えて立体を求める story が無いので、溢れたときの振る舞いは ` +
          'canvasBudget の単体テストに任せている'
      )
    }
  } catch (e) {
    record(
      'budget',
      false,
      `${STORY.pair}: ${String(e.message ?? e).split('\n')[0]}`
    )
  } finally {
    await close()
  }
}

/** 外部への通信: tier=off の基準から増えたものだけを 3D のものと数える */
const checkNetwork = async (run) => {
  console.log('\n■ 3D は外部へ通信しない')
  const baselineHosts = new Set()
  for (const id of [STORY.columns, STORY.decor, STORY.journey]) {
    const mark = run.external.length
    const off = await run.open(id, { tier: 'off' })
    await off.page.waitForTimeout(1500)
    await off.close()
    for (const e of run.external.slice(mark))
      baselineHosts.add(new URL(e.url).host)
  }
  const fromThree = run.external.filter(
    (e) => e.tier !== 'off' && !baselineHosts.has(new URL(e.url).host)
  )
  // 3D の資産（HDR・テクスチャ・模型・フォント）は、ホストに関わらず数える
  const assets = run.external.filter((e) =>
    /\.(hdr|exr|ktx2|basis|glb|gltf|ttf|otf|typeface\.json)(\?|$)/i.test(e.url)
  )
  const bad = [
    ...new Map([...fromThree, ...assets].map((e) => [e.url, e])).values(),
  ]
  record(
    'network',
    bad.length === 0,
    `外部への通信 ${bad.length} 件（Storybook の外枠の基準: ${[...baselineHosts].join(', ') || 'なし'}）` +
      (bad.length
        ? `: ${bad
            .slice(0, 5)
            .map((e) => `${e.id} → ${e.url}`)
            .join(' / ')}`
        : '')
  )
}

const main = async () => {
  let server = null
  let base = process.env.RENDER_URL?.replace(/\/$/, '')
  if (!base) {
    if (!existsSync(join(STATIC_DIR, 'iframe.html'))) {
      console.error(
        `❌ ${STATIC_DIR}/iframe.html がありません。先に pnpm build-storybook を実行してください`
      )
      process.exit(1)
    }
    server = await serveStatic(STATIC_DIR)
    base = `http://127.0.0.1:${server.address().port}`
  }
  // 必要な story があるか（無ければ検査が成立しない）
  const index = await (await fetch(`${base}/index.json`)).json()
  const missing = Object.values(STORY).filter((id) => !index.entries?.[id])
  if (missing.length) {
    console.error(`❌ 検査に使う story がありません: ${missing.join(', ')}`)
    server?.close()
    process.exit(1)
  }

  console.log(`Storybook: ${base}（SwiftShader、tier=high に固定）`)
  console.log(
    `値: 面係数 ${SHADE.top}/${SHADE.sideLit}/${SHADE.sideShade}、意匠の停止 ${AUTO_STOP_MS}ms、canvas の枠 ${MAX_LIVE}`
  )

  const browser = await chromium.launch({
    // GPU の無い環境でも SwiftShader の WebGL を使う（新しい Chromium は明示が要る）
    args: [
      '--enable-unsafe-swiftshader',
      '--use-angle=swiftshader',
      '--ignore-gpu-blocklist',
    ],
  })
  const run = await createRun({ base, browser })
  const want = (name) => !ONLY || ONLY.has(name)
  let noWebGLRun = null
  try {
    // WebGL が使えること自体を確かめる（使えなければ以下はすべて平面で通ってしまう）
    const probe = await browser.newPage()
    const renderer = await probe.evaluate(() => {
      const gl = document.createElement('canvas').getContext('webgl2')
      return gl ? gl.getParameter(gl.RENDERER) : null
    })
    await probe.close()
    if (!renderer) {
      console.error(
        '❌ このブラウザで WebGL2 が使えません。立体の検査が成立しないので中止します'
      )
      process.exit(1)
    }
    console.log(`WebGL: ${renderer}`)

    if (want('ready') || want('idle')) await checkReadyAndIdle(run)
    if (want('decor-stop')) await checkDecorStops(run)
    if (want('reduced')) await checkReduced(run)
    if (want('no-webgl')) noWebGLRun = await checkNoWebGL(base)
    if (want('lost')) await checkContextLost(run)
    if (want('theme')) await checkThemes(run)
    if (want('announce')) await checkAnnounce(run)
    if (want('budget')) await checkBudget(run)
    if (want('network')) await checkNetwork(run)
  } finally {
    await browser.close()
    server?.close()
  }

  if (want('console')) {
    console.log('\n■ THREE の警告と deprecated の警告')
    const all = [...run.console3d, ...(noWebGLRun?.console3d ?? [])]
    // context を検査のために失わせた後の警告は、通常の描画の警告と分けて出す
    const logs = all.filter((l) => l.scenario !== 'lost')
    for (const l of all.filter((x) => x.scenario === 'lost')) {
      warnings.push(`context を失わせた後の警告: [${l.type}] ${l.text}`)
    }
    for (const e of [...run.pageErrors, ...(noWebGLRun?.pageErrors ?? [])]) {
      warnings.push(`ページのエラー（${e.id}）: ${e.text}`)
    }
    record(
      'console',
      logs.length === 0,
      `${logs.length} 件` +
        (logs.length
          ? `: ${logs
              .slice(0, 5)
              .map((l) => `${l.id} [${l.type}] ${l.text}`)
              .join(' / ')}`
          : '')
    )
  }

  if (warnings.length) {
    console.log('\n注意（失敗ではないが、検査の範囲を狭めているもの）:')
    for (const w of warnings) console.log(`  ⚠️  ${w}`)
  }
  const failed = results.filter((r) => !r.ok)
  if (failed.length) {
    console.error(
      `\n❌ 3D の描画の検査に失敗 ${failed.length} 件 / ${results.length} 件`
    )
    for (const f of failed) console.error(`   [${f.check}] ${f.detail}`)
    process.exit(1)
  }
  console.log(`\n✅ 3D の描画の検査 ${results.length} 件すべて通過`)
}

await main()
