/**
 * foundations/spatial_design.md の「値の表」を `src/themes/spatialTokens.ts` から生成する。
 *
 *   pnpm export-spatial-doc
 *
 * ## なぜ生成にするか
 *
 * 3D の指針は数値が多い（pitch の上限、FOV、慣性、当たり判定、tier ごとの
 * 解像度…）。文章に数値を手で書くと、トークンを直したときに文書だけが
 * 古いまま残る。読んだ AI は文書の値で書き、コードを読んだ AI は
 * トークンの値で書く。どちらが正しいのか判断できない。
 *
 * だから文章（なぜそうするか）は手で書き、値の表だけをここで作る。
 * 文書の中の次の区間だけを書き換え、ほかは触らない。
 *
 *   <!-- spatial:generated:<名前> -->
 *   （ここが生成物）
 *   <!-- /spatial:generated:<名前> -->
 *
 * 区間の名前は SECTIONS のキーと 1 対 1。文書から区間が消えても、
 * 知らない区間が増えても失敗させる（黙って表が欠けないように）。
 * 2 回続けて実行しても差分が出ないこと（鮮度チェックが CI で見る）。
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { format, resolveConfig } from 'prettier'

import {
  SOFTWARE_RENDERER_PATTERN,
  TIER_OVERRIDE_KEY,
  TIER_OVERRIDE_PARAM,
  createSpatialCssVars,
  spatialBreakpoint,
  spatialCamera,
  spatialDecor,
  spatialDepth,
  spatialDuration,
  spatialEmphasis,
  spatialHit,
  spatialInertia,
  spatialInput,
  spatialKeymap,
  spatialLabel,
  spatialLight,
  spatialMaterial,
  spatialMotion,
  spatialShade,
  spatialShadow,
  spatialTier,
  spatialWorld,
} from '../src/themes/spatialTokens'

import type { SpatialDurationKind } from '../src/themes/spatialTokens'

const ROOT = resolve(import.meta.dirname, '..')
const OUT = resolve(ROOT, 'foundations', 'spatial_design.md')

/** 表のセルに置く値。`|` は表の区切りと衝突するので逃がす */
const cell = (v: unknown): string => {
  const text = (() => {
    if (v === null) return 'null'
    if (v instanceof RegExp) return String(v)
    if (typeof v === 'string') return `'${v}'`
    if (Array.isArray(v)) return v.map((x) => cell(x).slice(1, -1)).join(', ')
    if (isPlainObject(v))
      return `{ ${Object.entries(v)
        .map(([k, x]) => `${k}: ${cell(x).slice(1, -1)}`)
        .join(', ')} }`
    if (typeof v === 'number' && !Number.isInteger(v))
      return String(Number(v.toFixed(6)))
    return String(v)
  })()
  return `\`${text.replace(/\|/g, '\\|')}\``
}

const isPlainObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' &&
  v !== null &&
  !Array.isArray(v) &&
  !(v instanceof RegExp)

/** 入れ子のオブジェクトを「パス = 値」の行に開く */
const flatten = (obj: unknown, prefix: string): Array<[string, string]> => {
  if (!isPlainObject(obj)) return [[prefix, cell(obj)]]
  return Object.entries(obj).flatMap(([k, v]) => flatten(v, `${prefix}.${k}`))
}

/** 2 列の表（トークン / 値） */
const tokenTable = (...groups: Array<[string, unknown]>): string[] => [
  '| トークン / Token | 値 / Value |',
  '| --- | --- |',
  ...groups
    .flatMap(([name, obj]) => flatten(obj, name))
    .map(([path, value]) => `| \`${path}\` | ${value} |`),
]

/** 行と列を持つ表 */
const matrix = (
  corner: string,
  columns: string[],
  rows: Array<[string, unknown[]]>
): string[] => [
  `| ${corner} | ${columns.join(' | ')} |`,
  `| --- | ${columns.map(() => '---').join(' | ')} |`,
  ...rows.map(
    ([head, values]) =>
      `| ${head} | ${values.map((v) => (v === undefined ? '—' : cell(v))).join(' | ')} |`
  ),
]

const DURATION_KINDS: SpatialDurationKind[] = [
  'focus',
  'reset',
  'tilt',
  'rise',
  'riseStagger',
  'sink',
  'flatten',
  'follow',
  'flyMax',
  'crossfade',
  'journeyIntro',
]

const POINTER_SLOTS = [
  'primaryDrag',
  'secondaryDrag',
  'modifiedPrimaryDrag',
  'wheel',
  'touchOne',
  'touchTwo',
] as const

const TIER_NAMES = ['high', 'medium', 'low', 'off'] as const

/**
 * 冒頭の裁定。案どうしで値が食い違ったものを、どの値に決めたか。
 * 値はトークンから引くので、トークンを直せば裁定の表も追従する
 */
const RULINGS: Array<[string, string, unknown]> = [
  [
    '見下ろす角度の上限 / Max pitch（°）',
    'spatialCamera.pitch.max',
    spatialCamera.pitch.max,
  ],
  [
    '縦の画角（固定）/ Vertical FOV, fixed（°）',
    'spatialCamera.fov',
    spatialCamera.fov,
  ],
  ['ロール / Roll（°）', 'spatialCamera.roll', spatialCamera.roll],
  [
    '回転の慣性 / Rotate inertia',
    'spatialInertia.rotate',
    spatialInertia.rotate,
  ],
  ['傾きの慣性 / Pitch inertia', 'spatialInertia.pitch', spatialInertia.pitch],
  [
    '金属感の上限 / Max metalness',
    'spatialMaterial.maxMetalness',
    spatialMaterial.maxMetalness,
  ],
  [
    'ポインタ視差の上限 / Pointer parallax（px）',
    'spatialDecor.parallax.pointerPx',
    spatialDecor.parallax.pointerPx,
  ],
  [
    '意匠の動きを止めるまで / Decor auto-stop（ms）',
    'spatialDecor.autoStopMs',
    spatialDecor.autoStopMs,
  ],
  [
    '焦点になる意匠の数 / Focal decor per viewport',
    'spatialDecor.maxPerViewport',
    spatialDecor.maxPerViewport,
  ],
  [
    '同時に生かす canvas / Live WebGL contexts',
    'spatialTier.maxLiveContexts',
    spatialTier.maxLiveContexts,
  ],
  [
    'data の既定の視点 / Default data view',
    'spatialCamera.preset.top',
    spatialCamera.preset.top,
  ],
  [
    '比べる・形を見る投影 / Projection for compare・shape',
    'spatialCamera.projection.compare',
    spatialCamera.projection.compare,
  ],
  [
    'data のトーンマッピング / Tone mapping for data',
    'spatialLight.toneMapping.data',
    spatialLight.toneMapping.data,
  ],
]

/** 区間の名前 → 中身（行の配列） */
const SECTIONS: Record<string, () => string[]> = {
  /** 冒頭: 裁定 */
  rulings: () => [
    '| 裁定 / Ruling | トークン / Token | 値 / Value |',
    '| --- | --- | --- |',
    ...RULINGS.map(
      ([what, path, value]) => `| ${what} | \`${path}\` | ${cell(value)} |`
    ),
  ],
  /** 第 1 部: 入力の割り当て */
  input: () => {
    const { bindings, ...rest } = spatialInput
    const embedded: Partial<Record<string, string>> = bindings.embedded
    return [
      ...matrix(
        '入力 / Input',
        ['map', 'orbit', 'embedded（上書き）'],
        POINTER_SLOTS.map((slot) => [
          `\`${slot}\``,
          [bindings.map[slot], bindings.orbit[slot], embedded[slot]],
        ])
      ),
      '',
      ...tokenTable(['spatialInput', rest]),
      '',
      ...tokenTable(['spatialKeymap', spatialKeymap]),
    ]
  },
  /** 第 1 部: 視点の動き・慣性 */
  motion: () =>
    tokenTable(
      ['spatialMotion', spatialMotion],
      ['spatialInertia', spatialInertia]
    ),
  /** 第 1 部: 強調と当たり判定 */
  emphasis: () =>
    tokenTable(
      ['spatialEmphasis', spatialEmphasis],
      ['spatialHit', spatialHit]
    ),
  /** 第 2 部: カメラの制約 */
  camera: () => tokenTable(['spatialCamera', spatialCamera]),
  /** 第 2 部: 名札 */
  label: () => tokenTable(['spatialLabel', spatialLabel]),
  /** 第 2 部: reduced motion で 0 になる値 */
  reduced: () => {
    const normal = createSpatialCssVars(false)
    const reduced = createSpatialCssVars(true)
    return [
      ...matrix(
        '時間 / Duration（ms）',
        ['通常 / Default', 'reduced'],
        DURATION_KINDS.map((k) => [
          `\`spatialDuration('${k}')\``,
          [spatialDuration(k, false), spatialDuration(k, true)],
        ])
      ),
      '',
      '| CSS 変数 / CSS variable | 通常 / Default | reduced |',
      '| --- | --- | --- |',
      ...Object.keys(normal).map(
        (name) => `| \`${name}\` | \`${normal[name]}\` | \`${reduced[name]}\` |`
      ),
    ]
  },
  /** 第 2 部: 描画の段と電池 */
  tier: () => [
    ...matrix(
      'tier',
      ['dprMax', 'antialias', 'data', 'decor'],
      TIER_NAMES.map((t) => {
        const tier = spatialTier.tiers[t]
        return [
          `\`${t}\``,
          [tier.dprMax, tier.antialias, tier.data, tier.decor],
        ]
      })
    ),
    '',
    ...tokenTable(
      ['spatialTier.downgrade', spatialTier.downgrade],
      ['spatialTier.maxLiveContexts', spatialTier.maxLiveContexts],
      ['spatialShadow.cast.mapSize', spatialShadow.cast.mapSize],
      ['spatialBreakpoint', spatialBreakpoint],
      ['SOFTWARE_RENDERER_PATTERN', SOFTWARE_RENDERER_PATTERN],
      ['TIER_OVERRIDE_KEY', TIER_OVERRIDE_KEY],
      ['TIER_OVERRIDE_PARAM', TIER_OVERRIDE_PARAM]
    ),
  ],
  /** 第 3 部: data の面係数・decor の光・影・材質 */
  light: () =>
    tokenTable(
      ['spatialShade', spatialShade],
      ['spatialLight', spatialLight],
      ['spatialShadow', spatialShadow],
      ['spatialMaterial', spatialMaterial]
    ),
  /** 第 3 部: 奥行きの階層・意匠 */
  depth: () =>
    tokenTable(['spatialDepth', spatialDepth], ['spatialDecor', spatialDecor]),
  /** 第 3 部: 世界観の基本立体 */
  world: () => tokenTable(['spatialWorld', spatialWorld]),
}

const BLOCK =
  /<!-- spatial:generated:([\w-]+) -->[\s\S]*?<!-- \/spatial:generated:\1 -->/g

const main = async () => {
  if (!existsSync(OUT)) {
    console.error(`❌ ${OUT} がありません`)
    process.exit(1)
  }
  const src = readFileSync(OUT, 'utf-8')

  const found = [...src.matchAll(BLOCK)].map((m) => m[1])
  const unknown = found.filter((n) => !(n in SECTIONS))
  const missing = Object.keys(SECTIONS).filter((n) => !found.includes(n))
  const duplicated = found.filter((n, i) => found.indexOf(n) !== i)
  if (unknown.length || missing.length || duplicated.length) {
    console.error(
      '❌ spatial_design.md の生成区間が SECTIONS と一致しません' +
        (unknown.length ? `\n   知らない区間: ${unknown.join(', ')}` : '') +
        (missing.length ? `\n   無い区間: ${missing.join(', ')}` : '') +
        (duplicated.length ? `\n   重複: ${duplicated.join(', ')}` : '')
    )
    process.exit(1)
  }

  const next = src.replace(BLOCK, (_, name: string) =>
    [
      `<!-- spatial:generated:${name} -->`,
      '',
      '_生成物 / Generated — `src/themes/spatialTokens.ts` から `pnpm export-spatial-doc` で作る。手で編集しない。_',
      '',
      ...SECTIONS[name](),
      '',
      `<!-- /spatial:generated:${name} -->`,
    ].join('\n')
  )

  const formatted = await format(next, {
    ...(await resolveConfig(OUT)),
    parser: 'markdown',
  })
  if (formatted === src) {
    console.log(
      `foundations/spatial_design.md: 変更なし（${found.length} 区間）`
    )
    return
  }
  writeFileSync(OUT, formatted, 'utf-8')
  console.log(
    `foundations/spatial_design.md を更新: ${found.length} 区間（${found.join(', ')}）`
  )
}

await main()
