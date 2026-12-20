import { describe, expect, it } from 'vitest'

import { checkRuleTool } from './check-rule.js'
import { loadRuleDetectors, parseProhibitedRules } from '../utils/loader.js'

/**
 * check_rule が**実際に検査していること**を固定する。
 *
 * 発端は、`AI04`（角丸と片側だけの太いボーダー）が ds-rules.mjs に検出器を
 * 持っているのに、MCP が「違反なし」と返していたこと。check-rule.ts が
 * 独自のパターン一覧を持つ第 2 の正になっていたため、消費側にルールが
 * 届いていなかった。
 *
 * 検出器を単一ソースから読むように直したので、**全部の検出器が MCP 経由で
 * 効くこと**を、既知の違反サンプルで確かめる。サンプルの無い検出器を
 * 足したらこのテストが落ちる（下の網羅テスト）
 */

const run = async (code: string) => {
  const res = await checkRuleTool.handler({ code })
  return res.content[0].text
}

/**
 * ルール ID → そのルールを確実に破るコード片。
 *
 * C01 の検体だけ文字列を分割しているのは、`scripts/check-react-fc.sh` が
 * `.ts` / `.tsx` を grep するだけで、**実使用とテストの検体を区別できない**
 * ため。分割しても `detect` に渡る文字列は同じなので、検査の中身は変わらない。
 * ds-rules.mjs が `stripLiteralsAndComments` で解いたのと同じ問題が、
 * シェル側の検査には残っている
 */
const VIOLATIONS: Record<string, string> = {
  C01: 'const Foo: React' + '.FC<Props> = () => <div />',
  C02: 'const A = () => <Grid item xs={12}>x</Grid>',
  C03: 'export default function Foo() { return null }',
  C06: 'const parse = (input: any) => input',
  C07: 'const ok = () => window.confirm("いいですか")',
  T01: 'const sx = { fontSize: 11 }',
  T02: 'const C = () => <label className="text-xs font-semibold">名前</label>',
  A03: 'const sx = { "&:focus": { outline: none } }',
  A05: 'const C = () => <IconButton onClick={onCopy}><CopyIcon /></IconButton>',
  A06: 'const C = () => <img src={url} width={40} />',
  AI03: 'const C = () => <Card className="rounded-full p-4" />',
  AI04:
    'const C = () => (\n' +
    '  <Card sx={{ borderRadius: 1.5, borderTop: 3, borderTopColor: "primary.main" }} />\n' +
    ')',
  S02: "import { Text, OrbitControls } from '@react-three/drei'",
  S07: 'const map = new maplibregl.Map({ container, maxPitch: 85 })',
  S10: "import { TextGeometry } from 'three/examples/jsm/geometries/TextGeometry.js'",
  S11: "const Scene = lazy(() => import('../three/scenes/ColumnsScene'))",
  S12: "const C = () => <Canvas frameloop='always' />",
  S13: 'map.addControl(new maplibregl.NavigationControl())',
}

/** そのルールを破っていないコード片（誤検出の確認用） */
const CLEAN: Record<string, string> = {
  C01: 'const Foo = ({ a }: Props) => <div>{a}</div>',
  C02: 'const A = () => <Grid size={{ xs: 12 }}>x</Grid>',
  C03: 'export const Foo = () => null',
  C06: 'const parse = (input: string) => input',
  C07: 'const ok = () => setConfirmOpen(true)',
  T01: 'const sx = { fontSize: 12 }',
  T02: 'const C = () => <label className="text-xs font-bold">名前</label>',
  A03: 'const sx = { "&:focus-visible": { outline: none } }',
  A05: "const C = () => <IconButton aria-label='コピー'><CopyIcon /></IconButton>",
  A06: "const C = () => <img src={url} alt='商品の写真' />",
  AI03: 'const C = () => <Card className="rounded-lg p-4" />',
  AI04: 'const C = () => <Card sx={{ borderRadius: 1.5, border: 1 }} />',
  S02: "import { ContactShadows, Html } from '@react-three/drei'",
  S07: 'const map = new maplibregl.Map({ container, maxPitch: 60 })',
  S10: "import { Html } from '@react-three/drei'",
  S11: "const Scene = /* @__PURE__ */ lazy(() => import('../three/scenes/ColumnsScene'))",
  S12: "const C = () => <Canvas frameloop='demand' />",
  S13: 'const C = () => <ViewControls api={api} />',
}

describe('検出器が MCP まで届いている', () => {
  it('検出器を読み込めている（読めないまま「違反なし」を返さない）', async () => {
    const { detectors, source } = await loadRuleDetectors()
    expect(source).not.toBe('none')
    expect(detectors.length).toBeGreaterThan(0)
  })

  it('**すべての検出器に、既知の違反サンプルがある**', async () => {
    // このテストが落ちたら、検出器を足したのにサンプルを書いていない。
    // サンプルの無い検出器は「効いていることを一度も確かめていない」
    const { detectors } = await loadRuleDetectors()
    const missing = detectors
      .map((d) => d.id)
      .filter((id) => !(id in VIOLATIONS))
    expect(missing).toEqual([])
  })

  for (const [id, code] of Object.entries(VIOLATIONS)) {
    it(`${id}: 違反しているコードを検出する`, async () => {
      const text = await run(code)
      expect(text).toContain(`[${id}]`)
      expect(text).toContain('違反を検出')
    })
  }

  for (const [id, code] of Object.entries(CLEAN)) {
    it(`${id}: 違反していないコードを検出しない`, async () => {
      expect(await run(code)).not.toContain(`[${id}]`)
    })
  }
})

describe('違反理由が実際の検出内容と一致している', () => {
  it('報告する ID の説明は prohibited.md から引く（別ルールを混ぜない）', async () => {
    // 以前は A01 を「24x24 未満の操作対象」の ID で
    // 「IconButton の aria-label 欠落」として報告していた
    const rules = parseProhibitedRules()
    const { detectors } = await loadRuleDetectors()
    for (const d of detectors) {
      expect(
        rules.find((r) => r.id === d.id),
        `${d.id} の説明が prohibited.md に無い`
      ).toBeDefined()
    }
  })

  it('該当箇所の行番号を返す（「どこか」が分からないと直せない）', async () => {
    expect(await run(VIOLATIONS.AI04)).toMatch(/\d+ 行目:/)
  })
})

describe('検査していない範囲を明示する', () => {
  it('0 件のときも、検査したルールと検査していないルールを返す', async () => {
    const text = await run('export const Foo = () => null')
    expect(text).toContain('検査したルール:')
    expect(text).toContain('検査していないルール')
  })
})

/**
 * A05 は「読み上げ名がある形」を何通りも取りうる。
 * **既知の違反だけでなく、既知の正解でも確かめる。**
 * ここを怠って、実装済みの 17 箇所を誤検出した
 */
describe('A05 の誤検出（読み上げ名がある形を違反にしない）', () => {
  const OK: Array<[string, string]> = [
    [
      'MUI の Tooltip で包む',
      "const C = () => (<Tooltip title='編集'><IconButton onClick={e}><EditIcon /></IconButton></Tooltip>)",
    ],
    [
      'DS の IconButton の tooltip prop',
      "const C = () => <IconButton tooltip='メモ追加' size='small'><NoteIcon /></IconButton>",
    ],
    [
      'aria-labelledby',
      'const C = () => <IconButton aria-labelledby={labelId}><Icon /></IconButton>',
    ],
    [
      'props 展開（静的には判定できないので見逃す）',
      'const C = () => <IconButton {...rest}><Icon /></IconButton>',
    ],
    [
      'JSDoc の使用例（コメントは数えない）',
      '/**\n * @example\n * <IconButton onClick={x}><Icon /></IconButton>\n */\nexport const C = () => null',
    ],
  ]

  for (const [label, code] of OK) {
    it(`${label}`, async () => {
      expect(await run(code)).not.toContain('[A05]')
    })
  }
})

/**
 * 正しい方針をコメントに書いた文章を、違反として数えない。
 *
 * peer（adlumetra）が同じ型を自分の走査検査に当てたところ、正解サンプル
 * 6 件が全部落ちた。とくに「業界平均は使わない」という**正しい方針を
 * コメントに書いた瞬間に落ちる**検出器だった。
 *
 * こちらも T01 / AI03 / AI04 が同じ状態だったので `stripComments` を通した。
 * 文字列リテラルは残す（`fontSize: '11px'` は本物の違反で、この repo の
 * font-size / border 宣言 812 件のうち 347 件が引用符付き）
 */
describe('コメントに書いた注意書きを違反にしない', () => {
  const OK: Array<[string, string]> = [
    [
      'T01 行コメント',
      '// 12px 未満のフォントサイズは使わない\nexport const x = 1',
    ],
    [
      'T01 ブロックコメント',
      '/** fontSize: 11 のような指定は禁止 */\nexport const x = 1',
    ],
    ['AI03', '// カードに rounded-full を使わない\nexport const x = 1'],
    [
      'AI04',
      '// Card の borderRadius と borderTop: 3 の併用は禁止\nexport const x = 1',
    ],
    ['C01', '// React' + '.FC は使わない\nexport const x = 1'],
    ['A05', '// IconButton には aria-label を付ける\nexport const x = 1'],
  ]

  for (const [label, code] of OK) {
    it(`${label}`, async () => {
      expect(await run(code)).toContain('違反なし')
    })
  }

  it('引用符付きの値は落とさない（文字列リテラルは残す）', async () => {
    expect(await run("const sx = { fontSize: '11px' }")).toContain('[T01]')
  })

  it('文字列中の // をコメントと誤認しない（URL を壊さない）', async () => {
    // 「直前がコロンなら除外」のような手当てでは、URL 以外の // を取り逃す。
    // 文字列の状態を追跡しているので、その後ろの違反も見える
    const code =
      "const u = 'https://example.com/a//b'\nconst sx = { fontSize: 11 }"
    expect(await run(code)).toContain('[T01]')
  })
})

/**
 * 検出器の「検出しない側」を検体で固定する。
 *
 * A03 が両方向に反転していたのに気づけなかった直接の原因は、検体が
 * `outline: none`（引用符なし）の 2 件しか無く、**実際のコードが通る
 * 引用符付きの経路を一度も踏んでいなかった**こと。0 件という結果は
 * 「守れている」ではなく「宣言した範囲で違反がない」でしかない。
 *
 * だから 1 ルールにつき、破っている検体と破っていない検体の両方を置く。
 */
const REGRESSIONS: Array<[string, string, string, boolean]> = [
  // アポストロフィが以降の検査を飲まないこと。
  // `'` を常に文字列の開始とみなしていたため、閉じ側が来ないまま
  // ファイル末尾まで飲み、その先の違反が全部消えていた
  [
    'A06',
    'JSX テキストのアポストロフィが後続の検査を消さない',
    "const t = <p>Don't panic</p>\nconst x = <img src={url} />",
    true,
  ],
  [
    'A06',
    '正規表現リテラル中の引用符が後続の検査を消さない',
    'const re = /["\']/g\nconst x = <img src={url} />',
    true,
  ],

  // A03 は「リングを消した値」だけを見る。
  // 文字列を落とした側で見ていたときは、`outline: '2px solid #0057B8'` も
  // `outline: 'none'` も等しく `outline: ''` になり、**描いたコードが
  // 違反になり、`outline: 0` は見逃されていた**
  [
    'A03',
    'リングを描いている outline は違反にしない',
    "const sx = { '&:focus': { outline: '2px solid #0057B8' } }",
    false,
  ],
  [
    'A03',
    'outline: 0 でリングを消すのも違反にする',
    'const sx = { outline: 0 }',
    true,
  ],
  [
    'A03',
    "引用符付きの outline: 'none' も違反にする",
    "const sx = { outline: 'none' }",
    true,
  ],

  // T01 はコロンの直後に数字を要求していたので、ブレークポイントごとに
  // 値を書く普通の記法を 1 件も返していなかった
  [
    'T01',
    'レスポンシブ記法の中の 12px 未満を見る',
    'const C = () => <Box sx={{ fontSize: { xs: 10, md: 14 } }} />',
    true,
  ],
  [
    'T01',
    'レスポンシブ記法でも 12px 以上なら違反にしない',
    'const C = () => <Box sx={{ fontSize: { xs: 12, md: 14 } }} />',
    false,
  ],
]

describe('検出器の両側を固定する（片側だけの検体で通さない）', () => {
  for (const [id, label, code, shouldDetect] of REGRESSIONS) {
    it(`${id}: ${label}`, async () => {
      const text = await run(code)
      if (shouldDetect) expect(text).toContain(`[${id}]`)
      else expect(text).not.toContain(`[${id}]`)
    })
  }
})

/**
 * T02 は書き方が多い。レビューで取りこぼしを 4 種類指摘された
 * （Tailwind の任意値・レスポンシブ指定・引用符付きの名前・4 桁の値）ので、
 * 書き方ごとに違反と正しい例を確かめる
 */
describe('T02（文字の太さ）の書き方ごとの検出', () => {
  it.each([
    ['sx の数値', 'const sx = { fontWeight: 600 }'],
    ['引用符付きの名前', "const sx = { 'fontWeight': 600 }"],
    ['文字列の値', "const sx = { fontWeight: '500' }"],
    ['4 桁の値', 'const css = `font-weight: 1000;`'],
    [
      'レスポンシブ（オブジェクト）',
      'const sx = { fontWeight: { xs: 600, md: 700 } }',
    ],
    ['レスポンシブ（配列）', 'const sx = { fontWeight: [700, 600] }'],
    ['JSX の prop', 'const C = () => <Typography fontWeight={600} />'],
    [
      'JSX の prop（レスポンシブ）',
      'const C = () => <Box fontWeight={{ xs: 600 }} />',
    ],
    ['Tailwind の名前', 'const C = () => <p className="font-medium" />'],
    ['Tailwind の任意値', 'const C = () => <p className="font-[600]" />'],
    ['bolder', 'const sx = { fontWeight: "bolder" }'],
  ])('%s は違反', async (_, code) => {
    expect(await run(code)).toContain('[T02]')
  })

  it.each([
    ['400 / 700', 'const sx = { fontWeight: 700, b: { fontWeight: 400 } }'],
    [
      'normal / bold',
      "const sx = { fontWeight: 'bold', b: { fontWeight: 'normal' } }",
    ],
    ['引用符付きの 700', "const sx = { 'fontWeight': 700 }"],
    [
      'レスポンシブがすべて 2 値',
      'const sx = { fontWeight: { xs: 400, md: 700 } }',
    ],
    [
      'テーマの参照',
      'const sx = { fontWeight: theme.typography.fontWeightBold }',
    ],
    ['Tailwind の任意値 700', 'const C = () => <p className="font-[700]" />'],
    [
      'font-bold / font-normal',
      'const C = () => <p className="font-bold font-normal" />',
    ],
  ])('%s は違反ではない', async (_, code) => {
    expect(await run(code)).not.toContain('[T02]')
  })
})
