#!/usr/bin/env node
/**
 * 文字が部品の**見た目の**中央に来ているかを、描画された画素で検査する。
 *
 *   pnpm check:optical                 既定の Storybook（:6099）を検査
 *   OPTICAL_URL=http://localhost:6007 pnpm check:optical
 *
 * なぜ要るか:
 *
 * MUI の入力欄は、上下の余白を対称にしても文字が下に寄っていた
 * （修正前で 3.5px）。切り欠き（legend）のために枠が上へ 5px 伸びて
 * いたこと、字面が行の中央より下にあることが重なっていた。どちらも
 * ソースの数値からは見えない。**描画された字面**を測るしかない。
 *
 * 測り方:
 *
 * - `Design Tokens/Optical Alignment` の `data-optical` を付けた部品を
 *   4 倍で撮る。入力欄は箱と目に見える枠（fieldset）を合わせた範囲を撮る
 * - 最も多い色を地とし、地から離れた画素を「墨」とする
 * - 幅の 85% 以上が墨の行は枠線・帯とみなし、その内側を箱とする
 * - 箱の上端から字面の上端、字面の下端から箱の下端を比べる
 *
 * 画素の解析はページの canvas で行う（画像処理の依存を足さない）。
 */

import { chromium } from 'playwright'

const BASE = process.env.OPTICAL_URL || 'http://localhost:6099'
const STORY_ID = 'design-tokens-optical-alignment--default'
const SCALE = 4
/** 中央からのずれの上限（px）。これを超えると目で分かる */
const MAX_OFFSET_PX = 1
/** 地との輝度差がこれを超える画素を墨とみなす */
const INK_THRESHOLD = 60
/** 幅のこの割合以上が墨の行は、枠線・帯とみなす */
const RULE_RATIO = 0.85
/** 字面を探す横の範囲（左右の枠・角丸を避ける） */
const INK_COLUMNS = [0.15, 0.85]
/** これ未満しか測れなかったら、面が描画されていないとみなす */
const MIN_TARGETS = 10

/** ページの中で PNG を読み、字面の上下の余白を返す */
const measureInPage = async ({ b64, scale, inkThreshold, ruleRatio, cols }) => {
  const img = new Image()
  img.src = `data:image/png;base64,${b64}`
  await img.decode()
  const canvas = document.createElement('canvas')
  canvas.width = img.width
  canvas.height = img.height
  const ctx = canvas.getContext('2d')
  ctx.drawImage(img, 0, 0)
  const {
    data,
    width: w,
    height: h,
  } = ctx.getImageData(0, 0, img.width, img.height)
  const lum = (x, y) => {
    const i = (y * w + x) * 4
    return 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]
  }
  const freq = new Map()
  for (let y = 0; y < h; y += 2)
    for (let x = 0; x < w; x += 2) {
      const v = Math.round(lum(x, y))
      freq.set(v, (freq.get(v) ?? 0) + 1)
    }
  const bg = [...freq.entries()].sort((a, b) => b[1] - a[1])[0][0]
  const ink = (x, y) => Math.abs(lum(x, y) - bg) > inkThreshold
  const rule = []
  for (let y = 0; y < h; y += 1) {
    let c = 0
    for (let x = 0; x < w; x += 1) if (ink(x, y)) c += 1
    if (c >= w * ruleRatio) rule.push(y)
  }
  const top = Math.max(-1, ...rule.filter((y) => y < h / 2)) + 1
  const bottom = Math.min(h, ...rule.filter((y) => y > h / 2)) - 1
  const rows = []
  for (let y = top; y <= bottom; y += 1) {
    for (let x = Math.floor(w * cols[0]); x < w * cols[1]; x += 1) {
      if (ink(x, y)) {
        rows.push(y)
        break
      }
    }
  }
  if (rows.length === 0) return null
  const gapTop = (rows[0] - top) / scale
  const gapBottom = (bottom - rows[rows.length - 1]) / scale
  return { gapTop, gapBottom, offset: (gapTop - gapBottom) / 2 }
}

const main = async () => {
  const browser = await chromium.launch()
  const page = await (
    await browser.newContext({
      viewport: { width: 1000, height: 1200 },
      deviceScaleFactor: SCALE,
    })
  ).newPage()
  await page.goto(`${BASE}/iframe.html?id=${STORY_ID}&viewMode=story`, {
    waitUntil: 'networkidle',
  })
  await page.waitForSelector('[data-optical]')
  await page.evaluate(() => document.fonts.ready)
  // 押下の波紋・影・動きは字面ではない
  await page.addStyleTag({
    content:
      '.MuiTouchRipple-root{display:none!important} *{box-shadow:none!important;transition:none!important;animation:none!important}',
  })

  const names = await page.$$eval('[data-optical]', (els) =>
    els.map((e) => e.getAttribute('data-optical'))
  )
  const results = []
  for (const name of names) {
    // 入力欄は、目に見える枠（fieldset）と箱を合わせた範囲を撮る。
    // 箱だけを撮ると、箱の外へ伸びた枠が写らず、ずれを見逃す
    const clip = await page.$eval(`[data-optical="${name}"]`, (e) => {
      const root =
        e.querySelector('.MuiInputBase-root, .MuiPickersInputBase-root') ?? e
      const outline = root.querySelector('fieldset')
      const rects = [root, outline]
        .filter(Boolean)
        .map((n) => n.getBoundingClientRect())
      const x = Math.min(...rects.map((r) => r.left))
      const y = Math.min(...rects.map((r) => r.top))
      return {
        x,
        y,
        width: Math.max(...rects.map((r) => r.right)) - x,
        height: Math.max(...rects.map((r) => r.bottom)) - y,
      }
    })
    const shot = await page.screenshot({ clip })
    const m = await page.evaluate(measureInPage, {
      b64: shot.toString('base64'),
      scale: SCALE,
      inkThreshold: INK_THRESHOLD,
      ruleRatio: RULE_RATIO,
      cols: INK_COLUMNS,
    })
    results.push({ name, ...m })
  }
  await browser.close()

  const measured = results.filter((r) => r.offset !== undefined)
  for (const r of results) {
    const line =
      r.offset === undefined
        ? '測れず'
        : `${r.offset >= 0 ? '+' : ''}${r.offset.toFixed(2)}px（上 ${r.gapTop.toFixed(2)} / 下 ${r.gapBottom.toFixed(2)}）`
    console.log(`  ${r.name.padEnd(28)} ${line}`)
  }
  if (measured.length < MIN_TARGETS) {
    console.error(
      `\n測れた部品が ${measured.length} 個しかありません。面が描画されていない可能性があります`
    )
    process.exit(1)
  }
  const bad = measured.filter((r) => Math.abs(r.offset) > MAX_OFFSET_PX)
  if (bad.length > 0) {
    console.error(
      `\n文字が中央から ${MAX_OFFSET_PX}px を超えてずれています（+ は下、- は上）: ${bad.map((r) => r.name).join(', ')}`
    )
    process.exit(1)
  }
  console.log(
    `\n${measured.length} 部品すべて、中央から ${MAX_OFFSET_PX}px 以内`
  )
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
