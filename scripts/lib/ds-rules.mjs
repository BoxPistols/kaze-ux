/**
 * DS の禁止パターン。**単一ソース。**
 *
 * 見る側が 2 つある。
 * - `scripts/check-ds-rules.mjs`: 違反の検出と、未強制ルールの明示
 * - `foundations/prohibited.md`: 人と AI が読む一覧（表はここから生成する）
 *
 * ## なぜ強制状況まで持つか
 *
 * prohibited.md は 27 ルールを列挙していたが、**どれが実際に守られている
 * のかはどこにも書いていなかった**。実測すると `export default` 禁止
 * (C03) は 33 箇所で破られており、`font-weight` の記述は実際の gate
 * （400/700 のみ）より緩かった。
 *
 * 「書いてあるが守られていない」は、AI にとっては**嘘の仕様**になる。
 * 読んだ AI は従い、コードを読んだ AI は真似る。どちらが正しいか分からない。
 *
 * だから各ルールに「何が強制しているか」を持たせ、検出器があるものは
 * 実際に数える。**強制が無いものは無いと書く。**
 */

/**
 * ソースを走査して、コメントと文字列リテラルを見分ける。
 *
 * `blankLiterals` が真なら文字列の中身を `''` に潰し、偽ならそのまま写す。
 * どちらの利用側も同じ走査を通るので、片方だけ直して食い違うことがない。
 *
 * ## 引用符は「その行で閉じる」まで
 *
 * `'` を見たら常に文字列の開始とみなしていたため、**閉じ側が来ないと
 * ファイル末尾まで飲んでいた**。`<p>Don't panic</p>` を 1 行足すだけで、
 * それ以降の違反が全部消える（実測: A06 が 1 件 → 0 件）。
 *
 * JS の `'` / `"` 文字列は行をまたげない（またせるのは行末の `\` による
 * 継続だけ）。だから**その行で閉じなければ文字列ではない**と決められる。
 * JSX テキストのアポストロフィも、正規表現リテラルの中の引用符も、
 * これで巻き込まれなくなる。被害はその 1 行に閉じる。
 *
 * テンプレートリテラルは行をまたげるので、こちらは従来どおり閉じ側を探す。
 */
const scanLiterals = (src, blankLiterals) => {
  let out = ''
  let i = 0
  const n = src.length
  // 落とした範囲の改行は必ず残す。行数がずれると、報告する行番号が
  // 実ファイルと食い違って調査できなくなる
  const keepNewlines = (from, to) => {
    for (let k = from; k < to && k < n; k++) if (src[k] === '\n') out += '\n'
  }
  while (i < n) {
    const c = src[i]
    const next = src[i + 1]
    if (c === '/' && next === '/') {
      while (i < n && src[i] !== '\n') i++
      continue
    }
    if (c === '/' && next === '*') {
      const start = i
      i += 2
      while (i < n && !(src[i] === '*' && src[i + 1] === '/')) i++
      i += 2
      keepNewlines(start, i)
      continue
    }
    if (c === "'" || c === '"' || c === '`') {
      const end = literalEnd(src, i)
      if (end === null) {
        // その行で閉じなかった。文字列ではないので普通の文字として写す
        out += c
        i++
        continue
      }
      if (blankLiterals) {
        out += "''"
        keepNewlines(i, end)
      } else {
        out += src.slice(i, end)
      }
      i = end
      continue
    }
    out += c
    i++
  }
  return out
}

/**
 * `src[start]` の引用符に対応する閉じ位置の次を返す。閉じていなければ null。
 *
 * `'` / `"` はその行の中だけを見る（行末が `\` なら次の行へ継続する）。
 * バッククォートは行をまたげるので末尾まで探す。
 */
const literalEnd = (src, start) => {
  const quote = src[start]
  const multiline = quote === '`'
  let i = start + 1
  while (i < src.length) {
    const c = src[i]
    if (c === '\\') {
      // 行末の `\` は継続。それ以外は次の 1 文字を読み飛ばす
      i += 2
      continue
    }
    if (c === quote) return i + 1
    if (c === '\n' && !multiline) return null
    i++
  }
  return multiline ? src.length : null
}

/**
 * ソースから文字列リテラルとコメントを取り除く。
 *
 * これをしないと、ルールを説明した文章そのものを違反として数える。
 * 実際 `React.FC` を素朴に grep したら 12 件出たが、全部 FAQ や
 * チャット知識ベースの**解説文**で、実使用は 0 件だった。
 */
export const stripLiteralsAndComments = (src) => scanLiterals(src, true)

/**
 * コメントだけを落とす。**文字列リテラルは残す。**
 *
 * `stripLiteralsAndComments` は文字列の中身も `''` にするので、
 * `fontSize: '11px'` のような**引用符付きの値を見る検出器では使えない**
 * （実測: この repo の font-size / border 宣言 812 件のうち 347 件が
 * 引用符付き。落とすと 43% が見えなくなる）。
 *
 * 一方でコメントを残すと、**正しい方針を書いた文章が違反になる**。
 * 「12px 未満は使わない」と注意書きした行が落ちる、という壊れ方をする。
 * peer から共有された実例では、走査検査の正解サンプル 6 件が全部これで落ちた。
 *
 * URL の `//` をコメントと誤認しないよう、文字列の中かどうかを追跡する。
 * 「直前がコロンなら除外」のような手当てだと、文字列中の他の `//` を取り逃す
 */
export const stripComments = (src) => scanLiterals(src, false)

/** 行番号付きで正規表現に一致する箇所を返す */
const matchLines = (src, re) => {
  const hits = []
  const lines = src.split('\n')
  for (let i = 0; i < lines.length; i++) {
    if (re.test(lines[i])) hits.push({ line: i + 1, text: lines[i].trim() })
    re.lastIndex = 0
  }
  return hits
}

/** コードだけを見る検出器（文字列とコメントを落としてから当てる） */
const codeMatcher = (re) => (src) =>
  matchLines(stripLiteralsAndComments(src), re)

/**
 * フォーカスリングを**消している**値だけを拾う。
 * `none` / `0` / `0px` を、引用符の有無どちらでも見る。
 * `outline: '2px solid ...'` のように**描いている**値には当てない
 */
const RING_REMOVED =
  /\boutline\s*:\s*['"`]?\s*(?:none|0(?:px)?)\s*['"`]?\s*(?:[,;}]|$)/

/**
 * `outline: none` は、フォーカスリングを別途出していれば違反ではない。
 * 近傍に focus-visible の指定があるかまで見る。素朴に数えると 5 件全部を
 * 誤検出した（実際は全部 focus-visible と併用されていた）
 */
const outlineWithoutFocusVisible = (src) => {
  // 文字列を落とした側を見てはいけない。`outline: 'none'` も
  // `outline: '2px solid #0057B8'` も等しく `outline: ''` になるので、
  // **リングを描いたコードが違反になり、消したコードが見逃される**
  // （実測: src/themes/focus.ts のリング定義が誤検出の対象だった）。
  // コメントだけ落とした側で、値そのものを見る
  const codeLines = stripComments(src).split('\n')
  // focus-visible は `'&:focus-visible'` のように**文字列の中**に書かれる。
  // こちらも原文と同じ内容の行を見ればよい
  const rawLines = src.split('\n')
  const hits = []
  for (let i = 0; i < codeLines.length; i++) {
    if (!RING_REMOVED.test(codeLines[i])) continue
    const around = rawLines.slice(Math.max(0, i - 8), i + 10).join('\n')
    if (/focus-?[Vv]isible/.test(around)) continue
    hits.push({ line: i + 1, text: rawLines[i]?.trim() ?? '' })
  }
  return hits
}

/**
 * 角丸と、片側だけの太いボーダーの併用。
 *
 * `rounded-r-lg border-l-4` のような組み合わせは、AI が生成した画面で
 * 頻出する。情報を足していない装飾で、しかも出自が透けて見える。
 *
 * 記法が 2 つあるので両方見る。**className だけを見ていたときは、
 * 同じ形の `sx` を 4 箇所取りこぼした**（3 つの重複した InfoCallout と
 * カード上端のカラーバー）。片方だけの検出は、検出していないのと同じ。
 */
const roundedWithThickSideBorder = (raw) => {
  // コメントを落としてから当てる。「角丸と片側ボーダーの併用は禁止」と
  // 書いた注意書きが違反になる
  const src = stripComments(raw)
  return [
    ...roundedSideBorderInClassName(src),
    ...roundedSideBorderInStyleObject(src),
  ]
}

/** Tailwind: `rounded-*` と `border-{t,r,b,l}-{2以上}` が同居する */
const roundedSideBorderInClassName = (src) => {
  const hits = []
  const lines = src.split('\n')
  for (let i = 0; i < lines.length; i++) {
    // className は複数行に分かれるため、前後 3 行をまとめて見る
    const around = lines.slice(Math.max(0, i - 3), i + 4).join(' ')
    if (!/\brounded(-[a-z]+)?(-[a-z0-9]+)?\b/.test(around)) continue
    if (!/\bborder-(t|r|b|l)-([2-9]|\d{2,})\b/.test(around)) continue
    if (!/\bborder-(t|r|b|l)-([2-9]|\d{2,})\b/.test(lines[i])) continue
    hits.push({ line: i + 1, text: lines[i].trim() })
  }
  return hits
}

/**
 * sx / style / CSS: 片側だけ 2px 以上のボーダーを持つ宣言を見つけ、
 * **それを囲む一番内側のブロック**に角丸があるかを見る。
 *
 * 行の窓ではなくブロックで判定するのが要点。窓で見ると
 * `'& blockquote': { borderLeft: '3px solid' }` が、親の sx が持つ
 * `borderRadius` を拾って誤検出になる（blockquote の左罫は別物）。
 */
const roundedSideBorderInStyleObject = (src) => {
  const sideBorder =
    /border-?(Left|Right|Top|Bottom)(-?Width)?\s*:\s*[`'"]?\s*(\d+)(px)?/gi
  const hits = []

  for (const m of src.matchAll(sideBorder)) {
    const width = Number(m[3])
    if (width < 2) continue

    const block = innermostBlock(src, m.index)
    if (!block) continue
    const radius = block.match(/border-?[Rr]adius\s*:\s*([^,;\n}]+)/)
    if (radius) {
      // 角丸が 0 のものは対象外（`borderRadius: 0` / `'0 0 0 0'`）
      if (/^\s*[`'"]?0(px)?[`'"]?\s*$/.test(radius[1])) continue
    } else if (!isThemeRoundedTag(enclosingJsxTag(src, m.index))) {
      // sx に borderRadius が無くても、MUI の Card / Paper 等は
      // **テーマで角丸になる**。ここを見ないと
      // `<Card sx={{ borderLeft: 4 }}>` が素通りする（実際に素通りしていた）
      continue
    }

    hits.push({
      line: src.slice(0, m.index).split('\n').length,
      text: m[0].trim(),
    })
  }
  return hits
}

/**
 * テーマで角丸が付く MUI の要素。
 *
 * `sx` に `borderRadius` を書かなくても丸くなるので、片側だけ太い
 * ボーダーを足すと AI04 の見た目になる。`Box` は角丸にならないので入れない
 */
const THEME_ROUNDED_TAGS = new Set([
  'Card',
  'Paper',
  'Dialog',
  'Menu',
  'Popover',
  'Accordion',
  'Alert',
  'Chip',
  'TableContainer',
])

const isThemeRoundedTag = (tag) => tag !== null && THEME_ROUNDED_TAGS.has(tag)

/**
 * pos より前にある一番近い JSX の開始タグ名を返す。
 *
 * `sx={{ ... }}` の中から、それが付いている要素を引くための近似。
 * 閉じタグ（`</Card>`）は数えない
 */
const enclosingJsxTag = (src, pos) => {
  const before = src.slice(0, pos)
  let found = null
  for (const m of before.matchAll(/<\s*([A-Z][A-Za-z0-9_]*)/g)) found = m[1]
  return found
}

/** pos を含む一番内側の `{ ... }` を返す。見つからなければ null */
const innermostBlock = (src, pos) => {
  let depth = 0
  let start = -1
  for (let i = pos; i >= 0; i--) {
    if (src[i] === '}') depth++
    else if (src[i] === '{') {
      if (depth === 0) {
        start = i
        break
      }
      depth--
    }
  }
  if (start < 0) return null

  depth = 0
  for (let i = start; i < src.length; i++) {
    if (src[i] === '{') depth++
    else if (src[i] === '}') {
      depth--
      if (depth === 0) return src.slice(start, i + 1)
    }
  }
  return null
}

/**
 * 12px 未満のフォントサイズ（T01）。
 *
 * `check:typo` は実描画を測る本命の検査だが、**リポジトリの中でしか動かない**。
 * MCP はコード片を受け取るだけなので、書かれた値から判る分だけを見る。
 * ルート font-size は 16px 前提（`0.75rem` = 12px が下限）
 */
const fontSizeUnder12px = (raw) => {
  const src = stripComments(raw)
  const hits = []
  const push = (index, text) =>
    hits.push({ line: src.slice(0, index).split('\n').length, text })

  // sx / style: fontSize: 11 / '11px' / '0.7rem'
  for (const m of src.matchAll(
    /font-?[Ss]ize\s*:\s*[`'"]?\s*(\d*\.?\d+)\s*(px|rem|em)?[`'"]?/g
  )) {
    const value = Number(m[1])
    const unit = m[2] ?? 'px'
    const px = unit === 'px' ? value : value * 16
    if (px < 12) push(m.index, m[0].trim())
  }
  // レスポンシブ記法: fontSize: { xs: 10, md: 14 }
  //
  // 上のパターンはコロンの直後に数字を要求するので、`{` で始まるこの形は
  // **1 件も返さない**（実測: この書き方は src と apps で 28 箇所ある）。
  // 「書かれた値しか見ない」という既知の制約ではなく、書かれているのに
  // 解析できていない状態だった。ブレークポイントごとの値を 1 つずつ見る
  for (const m of src.matchAll(/font-?[Ss]ize\s*:\s*\{/g)) {
    const open = m.index + m[0].length - 1
    const close = matchingBrace(src, open)
    if (close === null) continue
    const body = src.slice(open + 1, close)
    for (const v of body.matchAll(
      /([A-Za-z0-9_$]+)\s*:\s*[`'"]?\s*(\d*\.?\d+)\s*(px|rem|em)?[`'"]?/g
    )) {
      const value = Number(v[2])
      const unit = v[3] ?? 'px'
      const px = unit === 'px' ? value : value * 16
      if (px < 12)
        push(open + 1 + v.index, `fontSize.${v[1]}: ${v[2]}${v[3] ?? ''}`)
    }
  }
  // Tailwind の任意値: text-[11px]
  for (const m of src.matchAll(/text-\[(\d*\.?\d+)(px|rem)\]/g)) {
    const px = m[2] === 'px' ? Number(m[1]) : Number(m[1]) * 16
    if (px < 12) push(m.index, m[0])
  }
  return hits
}

/** 文字の太さとして使ってよい値（T02） */
const ALLOWED_FONT_WEIGHTS = new Set(['400', '700', 'normal', 'bold'])

/**
 * Tailwind の太さのクラスのうち、400 / 700 以外になるもの。
 * font-normal（400）と font-bold（700）だけを使う
 */
const TAILWIND_OFF_WEIGHT =
  /(?<![\w-])font-(thin|extralight|light|medium|semibold|extrabold|black)(?![\w-])/g

/**
 * 400 / 700 以外のフォントウェイト（T02）。
 *
 * `check:typo` は実描画を測る本命の検査だが、リポジトリの中でしか動かない。
 * DS を MCP で引いて別リポジトリで UI を組むアプリ（kaze-ec など）は、
 * これまで T02 を確かめる手段が無く、`font-semibold` が全画面で使われていた。
 * 書かれた値から判る分を見る。MUI の既定値（Button の 500 等）はソースに
 * 現れないので、テーマで上書きしたうえで check:typo で測る
 */
const fontWeightNotTwoValues = (raw) => {
  const src = stripComments(raw)
  const hits = []
  const push = (index, text) =>
    hits.push({ line: src.slice(0, index).split('\n').length, text })
  /** 数値（100〜1000）と bolder / lighter を違反とみなす。normal / bold は可 */
  const isOff = (v) =>
    !ALLOWED_FONT_WEIGHTS.has(v) && /^(\d{3,4}|bolder|lighter)$/.test(v)
  /** レスポンシブ指定（{ xs: 600 } / [600, 700]）の中の値を 1 つずつ見る */
  const checkValues = (body, at, label) => {
    for (const v of body.matchAll(
      /[`'"]?(\d{3,4}|[a-z]+)[`'"]?\s*(?=[,}\]\s]|$)/g
    ))
      if (isOff(v[1])) push(at, `${label}: ${v[1]}`)
  }

  // sx / style / CSS: fontWeight: 600 / 'fontWeight': '600' / font-weight: 500
  // / fontWeight: { xs: 600 } / fontWeight: [600, 700]
  for (const m of src.matchAll(/[`'"]?font-?[Ww]eight[`'"]?\s*:\s*/g)) {
    const at = m.index + m[0].length
    const head = src[at]
    if (head === '{') {
      const close = matchingBrace(src, at)
      if (close !== null)
        checkValues(src.slice(at + 1, close), m.index, 'fontWeight')
      continue
    }
    if (head === '[') {
      const close = src.indexOf(']', at)
      if (close > 0)
        checkValues(src.slice(at + 1, close), m.index, 'fontWeight')
      continue
    }
    const v = src.slice(at).match(/^[`'"]?\s*(\d{3,4}|[a-z]+)/)
    if (v && isOff(v[1])) push(m.index, `${m[0].trim()} ${v[1]}`)
  }
  // JSX の prop: fontWeight={600} / fontWeight='600' / fontWeight={{ xs: 600 }}
  for (const m of src.matchAll(/fontWeight=\{\s*\{/g)) {
    const open = m.index + m[0].length - 1
    const close = matchingBrace(src, open)
    if (close !== null)
      checkValues(src.slice(open + 1, close), m.index, 'fontWeight')
  }
  for (const m of src.matchAll(/fontWeight=\{?\s*[`'"]?(\d{3,4})[`'"]?/g)) {
    if (isOff(m[1])) push(m.index, m[0])
  }
  // Tailwind: font-semibold など
  for (const m of src.matchAll(TAILWIND_OFF_WEIGHT)) push(m.index, m[0])
  // Tailwind の任意値: font-[600]
  for (const m of src.matchAll(/(?<![\w-])font-\[(\d{3,4})\]/g)) {
    if (isOff(m[1])) push(m.index, m[0])
  }
  return hits
}

/** `src[open]` の `{` に対応する `}` の位置。閉じていなければ null */
const matchingBrace = (src, open) => {
  let depth = 0
  for (let i = open; i < src.length; i++) {
    if (src[i] === '{') depth++
    else if (src[i] === '}') {
      depth--
      if (depth === 0) return i
    }
  }
  return null
}

/** カードに `rounded-full`（AI03）。角丸トークンを使わず全周を丸めるもの */
const roundedFullOnCard = (raw) => {
  const src = stripComments(raw)
  const hits = []
  const lines = src.split('\n')
  for (let i = 0; i < lines.length; i++) {
    if (!/\brounded-full\b/.test(lines[i])) continue
    // className は複数行に分かれるため、前後 3 行をまとめて見る
    const around = lines.slice(Math.max(0, i - 3), i + 4).join(' ')
    if (!/[Cc]ard/.test(around)) continue
    hits.push({ line: i + 1, text: lines[i].trim() })
  }
  return hits
}

/**
 * JSX の開始タグ本文を取り出す。`<` の位置から、対応する `>` まで。
 *
 * 素朴に `>` を探すと `sx={{ ... }}` の中の比較演算子や、属性値の
 * 文字列に入った `>` で切れる。波括弧の深さと引用符を見る
 */
const jsxOpeningTag = (src, start) => {
  let depth = 0
  let quote = null
  for (let i = start; i < src.length; i++) {
    const c = src[i]
    if (quote) {
      if (c === '\\') i++
      else if (c === quote) quote = null
      continue
    }
    if (c === "'" || c === '"' || c === '`') quote = c
    else if (c === '{') depth++
    else if (c === '}') depth--
    else if (c === '>' && depth === 0) return src.slice(start, i + 1)
  }
  return null
}

/**
 * 指定タグの開始タグを走査し、判定関数が真を返したものを違反にする。
 *
 * **コメントを落としてから当てる。** JSDoc の `@example` に書いた
 * 使用例を違反として数えたため（`iconButton.tsx` の 1 件）。
 * 文字列リテラルも落ちるが、属性名は残るので判定には影響しない
 * （`aria-label='X'` → `aria-label=''`）
 */
const scanJsxTag = (tagRe, isViolation) => (raw) => {
  const src = stripLiteralsAndComments(raw)
  const hits = []
  for (const m of src.matchAll(tagRe)) {
    const tag = jsxOpeningTag(src, m.index)
    if (tag === null || !isViolation(tag, src, m.index)) continue
    hits.push({
      line: src.slice(0, m.index).split('\n').length,
      // 表示は原文から。リテラルを落とした側だと '' だらけで読めない
      text: (jsxOpeningTag(raw, m.index) ?? tag)
        .replace(/\s+/g, ' ')
        .slice(0, 80),
    })
  }
  return hits
}

/**
 * 直前が `<Tooltip title='文字列'>` かどうか。
 *
 * **MUI の Tooltip は、title が文字列なら子に `aria-label` を付ける**
 * （`Tooltip.js` の `nameOrDescProps['aria-label'] = titleIsString ? title : null`、
 * describeChild が false のとき = 既定）。つまり Tooltip で包んだ
 * IconButton には読み上げ名がある。
 *
 * ここを見ないと 17 箇所を誤検出した。**検出器は既知の違反と既知の正解の
 * 両方で確かめてから信じる。**
 *
 * `title={<ReactNode>}` は aria-label にならない（open 時の
 * aria-labelledby だけ）ので、文字列リテラルのときに限る
 */
const wrappedInLabelingTooltip = (src, pos) => {
  // 直前の数行だけ見る。JSX の入れ子を厳密に追わないぶん、
  // 遠くの Tooltip を拾わないよう窓を狭くする
  const before = src.slice(0, pos)
  const window = before.split('\n').slice(-6).join('\n')
  const idx = window.lastIndexOf('<Tooltip')
  if (idx < 0) return false
  const tag = jsxOpeningTag(window, idx)
  if (tag === null) return false
  // title の値は問わない。MUI は title が文字列のとき aria-label にする
  // （実行時にしか分からない値もあるので、静的には区別しない）。
  // 取りこぼす方向の判断で、理由は docs/known-gaps.md に書いた
  return /\btitle\s*=/.test(tag)
}

/**
 * アイコンだけのボタンに読み上げ名が無い（A05）。
 *
 * 見た目はアイコンなので、名前を持たないと読み上げでは
 * 「ボタン」としか言われない。何のボタンか分からない。
 *
 * `aria-label` / `aria-labelledby` / `title` のどれかがあれば足りる。
 * **展開が動的な場合（`{...props}`）は判定できないので見逃す。**
 * 誤検出で信用を落とすより、取りこぼしを known-gaps に書くほうを選ぶ
 */
const iconButtonWithoutLabel = scanJsxTag(
  /<IconButton\b/g,
  (tag, src, pos) =>
    !/aria-label\b/.test(tag) &&
    !/aria-labelledby\b/.test(tag) &&
    !/\btitle\s*=/.test(tag) &&
    // DS の IconButton は tooltip を aria-label に流す
    // （iconButton.tsx: `const accessibleLabel = ariaLabel || tooltip`）
    !/\btooltip\s*=/.test(tag) &&
    !/\{\s*\.\.\./.test(tag) &&
    !wrappedInLabelingTooltip(src, pos)
)

/**
 * img に alt が無い（A06）。
 *
 * `alt=""` は装飾画像の正しい書き方なので違反にしない。
 * **属性の有無だけを見る**
 */
const imgWithoutAlt = scanJsxTag(
  /<img\b/g,
  (tag) => !/\balt\s*=/.test(tag) && !/\{\s*\.\.\./.test(tag)
)

// ---------------------------------------------------------------------------
// 空間（3D）の検出器
//
// **どれも「どのファイルに書いても違反」になるものだけを検出する。**
// この関数は check:rules のほか、MCP の check_rule（コード片だけを受け取る）と
// Plugin の PostToolUse hook（パスを渡さない）からも、そのまま呼ばれる。
// 「runtime の外で three を import する」（S01）のように**場所で正誤が変わる
// もの**をここで検出すると、runtime の中を編集するたびに hook が差し戻す。
// それは ESLint と check:3d-boundary（パスを知っている側）に任せる。
//
// このファイルは MCP の同梱物として単独で配られる（sync-mcp-data.mjs）。
// 他のモジュールを import すると同梱先で読めなくなるので、表もここに持つ。
// 単一ソース（scripts/spatial-boundary.mjs）との一致は check:rules が確かめる。
// ---------------------------------------------------------------------------

/**
 * drei のうち使わない部品（S02）。
 * `scripts/spatial-boundary.mjs` の `BANNED_DREI_IMPORTS` と同じ並び。
 * 食い違えば `pnpm check:rules` が落ちる
 */
export const SPATIAL_BANNED_DREI = [
  'Text',
  'Text3D',
  'Environment',
  'Stage',
  'Cloud',
  'Clouds',
  'useKTX2',
  'MatcapTexture',
  'useMatcapTexture',
  'NormalTexture',
  'useNormalTexture',
  'useDetectGPU',
]

/** 行番号付きで位置を返す */
const lineOf = (src, index) => src.slice(0, index).split('\n').length

/**
 * `@react-three/drei` から禁止部品を import している（S02）。
 * 名前付き import の中を 1 つずつ見る（`Text as Label` の別名も拾う）
 */
const bannedDreiImport = (raw) => {
  const src = stripComments(raw)
  const hits = []
  for (const m of src.matchAll(
    /import\s+(type\s+)?\{([^}]*)\}\s*from\s*['"`]@react-three\/drei['"`]/g
  )) {
    // 型だけの import は実行時に何も取りに行かない
    if (m[1]) continue
    for (const spec of m[2].split(',')) {
      const name = spec
        .trim()
        .replace(/^type\s+/, '')
        .split(/\s+as\s+/)[0]
        .trim()
      if (SPATIAL_BANNED_DREI.includes(name))
        hits.push({ line: lineOf(src, m.index), text: `drei の ${name}` })
    }
  }
  return hits
}

/** 視点の上限（S07）。spatialCamera.pitch.max と fovRange の値 */
const SPATIAL_MAX_PITCH = 60
const SPATIAL_FOV_RANGE = { min: 30, max: 45 }

/**
 * 視点の上限を超える指定（S07）。書かれた数値から判るものだけを見る。
 *
 * - `maxPitch` が 60 を超える（MapLibre の既定は 60、上限は 85）
 * - `fov` が 30〜45 の外（`fov={50}` / `fov: 75` のように名前付きで書いたもの。
 *   `new PerspectiveCamera(75)` の位置引数は拾わない）
 * - `autoRotate`（OrbitControls の自動回転）を有効にする
 *
 * `pitch: 90` のような**名前付きの視点**は拾わない。shape の正射影の
 * front / side は 90 で正しい（spatialTokens.preset）
 */
const cameraBeyondLimits = (raw) => {
  const src = stripComments(raw)
  const hits = []
  for (const m of src.matchAll(
    /\bmaxPitch\s*[:=]\s*\{?\s*['"`]?(\d+(?:\.\d+)?)/g
  )) {
    if (Number(m[1]) > SPATIAL_MAX_PITCH)
      hits.push({ line: lineOf(src, m.index), text: m[0].trim() })
  }
  for (const m of src.matchAll(/\bfov\s*[:=]\s*\{?\s*['"`]?(\d+(?:\.\d+)?)/g)) {
    const v = Number(m[1])
    if (v < SPATIAL_FOV_RANGE.min || v > SPATIAL_FOV_RANGE.max)
      hits.push({ line: lineOf(src, m.index), text: m[0].trim() })
  }
  for (const m of src.matchAll(/\bautoRotate\b(\s*[:=]\s*\{?\s*(\w+))?/g)) {
    // `autoRotate={false}` / `autoRotate: false` は止めている
    if (m[2] === 'false') continue
    hits.push({ line: lineOf(src, m.index), text: m[0].trim() })
  }
  return hits
}

/**
 * 文字を WebGL の中に描く（S10）。drei の Text / Text3D は S02 で拾うので、
 * ここでは three 本体の文字の形状と書体の読み込みを見る
 */
const textInsideWebGL = codeMatcher(
  /\b(TextGeometry|TextBufferGeometry|FontLoader|TTFLoader)\b/
)

/**
 * three の遅延読み込みに `@__PURE__` が無い、または manualChunks を使う（S11）。
 *
 * `@__PURE__` はコメントなので、コメントを落とした側では見えない。
 * 行は保たれるので、`lazy(` のある行とその前の行を原文で見る
 */
const lazyWithoutPureOrManualChunks = (raw) => {
  const src = stripComments(raw)
  const rawLines = raw.split('\n')
  const hits = []
  for (const m of src.matchAll(
    /\blazy\s*\(\s*(?:async\s*)?\(\s*\)\s*=>\s*import\s*\(\s*(['"`])([^'"`]+)\1/g
  )) {
    // runtime（.../three/...）を指すものだけ。three パッケージそのものも含む
    if (!/(^|\/)three(\/|$)/.test(m[2])) continue
    const line = lineOf(src, m.index)
    const near = rawLines.slice(Math.max(0, line - 2), line).join('\n')
    if (/@__PURE__|#__PURE__/.test(near)) continue
    hits.push({
      line,
      text: `lazy(() => import('${m[2]}')) に @__PURE__ が無い`,
    })
  }
  // 文字列を落とした側で数える（行は保たれるが桁はずれるので、行もこちらで出す）
  const code = stripLiteralsAndComments(raw)
  for (const m of code.matchAll(/\bmanualChunks\b/g))
    hits.push({ line: lineOf(code, m.index), text: 'manualChunks' })
  return hits
}

/** 描画を止めない（S12）。frameloop は 'demand' か 'never' */
const frameloopAlways = (raw) => {
  const src = stripComments(raw)
  const hits = []
  for (const m of src.matchAll(
    /\b(frameloop\s*[:=]\s*\{?\s*|setFrameloop\s*\(\s*)['"`]always['"`]/g
  ))
    hits.push({ line: lineOf(src, m.index), text: m[0].trim() })
  return hits
}

/**
 * ライブラリ既定の視点操作 UI（S13）。DS の ViewControls と見た目・キー割り当て・
 * 押せる大きさが揃わない
 */
const libraryNavigationControl = codeMatcher(/\bNavigationControl\b/)

/**
 * ルール一覧。
 *
 * - `enforcedBy`: 何が破綻を止めるか。`null` は**止めるものが無い**
 * - `detect`: ソースから数える関数。無いものは機械的に測れない
 * - `scope`: `check:rules` が検出器を当てるファイル（リポジトリからの glob）。
 *   無ければ既定の対象（src と apps のソース）。既定の外（vite の設定など）を
 *   見たいときに使う。MCP と hook はパスを持たないので scope を見ない。
 *   **だから検出器は「どこに書いても違反」のものだけにする**（上の注記）
 */
export const DS_RULES = [
  // --- コンポーネント ---
  {
    id: 'C01',
    category: 'コンポーネント',
    forbidden: '`React.FC` / `FC` / `FunctionComponent`',
    instead: 'plain function + typed props',
    enforcedBy: '.husky/pre-commit',
    detect: codeMatcher(/\bReact\.FC\b|\bFunctionComponent\b|:\s*FC</),
  },
  {
    id: 'C02',
    category: 'コンポーネント',
    forbidden: '`<Grid item xs={12}>`（MUI v6 以前の API）',
    instead: '`<Grid size={{ xs: 12 }}>`',
    enforcedBy: 'check:rules（CI）/ check_rule（MCP）',
    detect: codeMatcher(/<Grid\s+item\b/),
  },
  {
    id: 'C03',
    category: 'コンポーネント',
    forbidden: '`export default`',
    instead: '`export const` で named export',
    enforcedBy: 'ESLint `kaze/named-exports-only`（error）',
    detect: codeMatcher(/^export default\b/),
  },
  {
    id: 'C04',
    category: 'コンポーネント',
    forbidden: 'セミコロン',
    instead: 'Prettier 設定で省略',
    enforcedBy: 'prettier（pre-commit / CI）',
    detect: null,
  },
  {
    id: 'C05',
    category: 'コンポーネント',
    forbidden: 'ダブルクォート（文字列）',
    instead: 'シングルクォート',
    enforcedBy: 'prettier（pre-commit / CI）',
    detect: null,
  },
  {
    id: 'C06',
    category: 'コンポーネント',
    forbidden: '`any` 型',
    instead: '具体的な型（strict mode）',
    enforcedBy: 'CI（quality-check.yml の grep）',
    detect: codeMatcher(/:\s*any\b/),
  },
  {
    id: 'C07',
    category: 'コンポーネント',
    forbidden: '`window.confirm()` / `window.alert()`',
    instead: '`ConfirmDialog`',
    enforcedBy: 'check:rules（CI）/ check_rule（MCP）',
    detect: codeMatcher(/window\.(confirm|alert)\s*\(/),
  },
  {
    id: 'C08',
    category: 'コンポーネント',
    forbidden: 'アプリから MUI の UI 部品を直 import（DS に同等品があるもの）',
    instead: 'DS の同等品（対応表は `scripts/ds-equivalents.mjs`）',
    enforcedBy: 'ESLint `kaze/ds-first`（error）',
    detect: null,
  },

  // --- カラー ---
  {
    id: 'K01',
    category: 'カラー',
    forbidden: 'ハードコードした色値',
    instead: '`primary.main` 等のトークン参照 / `--color-*`',
    enforcedBy: null,
    detect: null,
  },
  {
    id: 'K02',
    category: 'カラー',
    forbidden: '面の色を文字色に流用する（`primary.main` を文字に使う等）',
    instead: '前景用の `primary.textContrast` / `--color-primary-ink`',
    enforcedBy: 'check:a11y（実描画のコントラスト測定）',
    detect: null,
  },
  {
    id: 'K03',
    category: 'カラー',
    forbidden: '`--color-*` を index.css に手打ちする',
    instead: 'テーマから生成（`createCssVars`）',
    enforcedBy: 'app-themes.test.ts',
    detect: null,
  },

  // --- タイポグラフィ ---
  {
    id: 'T01',
    category: 'タイポグラフィ',
    forbidden: '12px 未満のフォントサイズ',
    instead: '最小 12px',
    enforcedBy: 'check:typo（実描画の測定） / check_rule（書かれた値）',
    detect: fontSizeUnder12px,
  },
  {
    id: 'T02',
    category: 'タイポグラフィ',
    forbidden: '400 / 700 以外のフォントウェイト',
    instead: '400 か 700。中間のウェイトは使わない',
    enforcedBy: 'check:typo（実描画の測定） / check_rule（書かれた値）',
    detect: fontWeightNotTwoValues,
  },

  // --- アクセシビリティ ---
  {
    id: 'A01',
    category: 'アクセシビリティ',
    forbidden: '24x24 未満の操作対象',
    instead: 'WCAG 2.2 SC 2.5.8。inline-flex + minHeight で確保',
    enforcedBy: 'check:a11y（実描画の寸法測定）',
    detect: null,
  },
  {
    id: 'A02',
    category: 'アクセシビリティ',
    forbidden: '本文で 4.5:1 未満のコントラスト',
    instead: '淡い面に置くなら `textContrast` 系',
    enforcedBy: 'check:a11y（3 テーマで測定）',
    detect: null,
  },
  {
    id: 'A03',
    category: 'アクセシビリティ',
    forbidden: '`outline: none` でフォーカスリングを消す',
    instead: '`focus-visible` で出し直す',
    enforcedBy: 'check:rules（CI）/ check_rule（MCP）',
    detect: outlineWithoutFocusVisible,
  },
  {
    id: 'A04',
    category: 'アクセシビリティ',
    forbidden: '色だけで状態を伝える',
    instead: 'アイコン・テキストを併用',
    enforcedBy: null,
    detect: null,
  },
  {
    id: 'A05',
    category: 'アクセシビリティ',
    forbidden: 'アイコンだけのボタンに読み上げ名が無い',
    instead: 'aria-label / aria-labelledby / title のいずれかを付ける',
    enforcedBy: 'check:rules（CI）/ check_rule（MCP）',
    detect: iconButtonWithoutLabel,
  },
  {
    id: 'A06',
    category: 'アクセシビリティ',
    forbidden: '`<img>` に alt が無い',
    instead: '内容を説明する alt。装飾なら `alt=""`',
    enforcedBy: 'check:rules（CI）/ check_rule（MCP）',
    detect: imgWithoutAlt,
  },

  // --- AI 生成で出やすいもの ---
  {
    id: 'AI01',
    category: 'AI 生成',
    forbidden: 'カード上部の意味の無いカラーバー装飾',
    instead: '置かない',
    enforcedBy: null,
    detect: null,
  },
  {
    id: 'AI02',
    category: 'AI 生成',
    forbidden: '過度なグラデーション背景 / 紫・ピンク系',
    instead: 'ブランドはブルー系',
    enforcedBy: null,
    detect: null,
  },
  {
    id: 'AI03',
    category: 'AI 生成',
    forbidden: 'カードに `rounded-full`',
    instead: 'テーマの borderRadius トークン',
    enforcedBy: 'check_rule',
    detect: roundedFullOnCard,
  },
  {
    id: 'AI04',
    category: 'AI 生成',
    forbidden: '角丸と、片側だけの太い（2px 以上）ボーダーの併用',
    instead: '全周を細い線で囲むか、面の色で区別する',
    enforcedBy: 'check:rules（CI）/ check_rule（MCP）',
    detect: roundedWithThickSideBorder,
  },

  // --- 空間（3D） ---
  // 考え方と値は foundations/spatial_design.md（値の表は spatialTokens から生成）
  {
    id: 'S01',
    category: '空間（3D）',
    forbidden:
      '`three` / `@react-three/*` / `camera-controls` を `src/components/spatial/three` の外で値として import する',
    instead:
      'DS の空間部品（`SceneFrame` / `Columns3D` / `JourneyScene` / `DecorStage` 等）を使う。殻から runtime へは `/* @__PURE__ */ lazy(() => import(...))` だけで繋ぐ',
    enforcedBy:
      'ESLint `kaze/spatial-runtime-boundary`（error）/ check:3d-boundary（apps も対象）/ check:3d-bundle（初期チャンク 0 バイト）',
    detect: null,
  },
  {
    id: 'S02',
    category: '空間（3D）',
    forbidden:
      'drei の `Text` / `Text3D` / `Environment` / `Stage` / `Cloud(s)` / `useKTX2` / `Matcap` / `NormalTexture` / `useDetectGPU`（外部の資産を取りに行く・文字を canvas に焼く）',
    instead:
      '文字は DOM（`Label3D`）、光は `KazeLighting`、tier は DS の判定（`useRenderTier`）',
    enforcedBy:
      'ESLint `kaze/spatial-no-banned-drei`（error）/ check:rules（CI）/ check_rule（MCP）/ check:3d-render（外部通信 0 件）',
    detect: bannedDreiImport,
  },
  {
    id: 'S03',
    category: '空間（3D）',
    forbidden:
      '情報の立体（`intent: data`）の既定を立体にする / DOM の等価物（表・一覧・要約）を持たない',
    instead:
      '既定は平面。立体は使う人が選ぶ。`SceneFrame` の data は `flat` / `items` / `summary` を必須にしている',
    enforcedBy:
      '等価物: `SceneFrame` の型（tsc）。既定の立体: 止めるものなし（レビュー）',
    detect: null,
  },
  {
    id: 'S04',
    category: '空間（3D）',
    forbidden: '高さ（奥行き・大きさ）だけで量を示す',
    instead:
      '数値を名札と表に必ず添える。0 は台座、欠損は破線の枠で区別する（`Columns3D` / `useMapColumns` は自動で付ける）',
    enforcedBy: null,
    detect: null,
  },
  {
    id: 'S05',
    category: '空間（3D）',
    forbidden:
      '意匠（`intent: decor`）に状態色（成功・警告・エラー・情報・紅）・数値・文字・フォーカス・読み上げ名を持たせる',
    instead:
      '意匠は墨・和紙・浅葱と primary の淡色だけ。`aria-hidden` / `pointer-events: none` / tabIndex なし',
    enforcedBy:
      '`DecorStage` / `DepthStack` の型（色・children・ラベルの prop が無い。tsc）/ decor 部品のテスト（禁止色・aria-hidden）',
    detect: null,
  },
  {
    id: 'S06',
    category: '空間（3D）',
    forbidden:
      '作業面（フォーム・表・設定・ダイアログ・地図の中）に意匠を置く / 焦点になる意匠を 1 viewport に 2 つ以上置く',
    instead:
      '置いてよい場所の表（`foundations/design_philosophy.md`「空間（3D）の構造」）に限る',
    enforcedBy:
      'canvasBudget（WebGL の意匠は同時に 1 つ。超えたら静止画に戻す）。置き場所は止めるものなし（レビュー）',
    detect: null,
  },
  {
    id: 'S07',
    category: '空間（3D）',
    forbidden:
      'pitch 60° 超 / FOV を 36.87° から変える（30〜45° の外）/ ロール / 回転と傾きの慣性 / 情報の立体の自動回転',
    instead:
      '`spatialCamera` / `spatialInertia` を参照し、視点は `clampCamera` で縛る',
    enforcedBy:
      '`clampCamera`・`cameraReducer`（DS 部品の中）/ check:rules（書かれた maxPitch・fov・autoRotate）/ check_rule（MCP）',
    detect: cameraBeyondLimits,
  },
  {
    id: 'S08',
    category: '空間（3D）',
    forbidden:
      '`prefers-reduced-motion` のときに視点の移動・慣性・視差・柱の立ち上がり・意匠の動きを残す',
    instead:
      '`spatialDuration(kind, reduced)` で 0ms にし、結果へ直接切り替える。高さ・陰影・遮蔽は残す',
    enforcedBy:
      'check:3d-render（reduced で意匠の canvas が無く、切替が即時か）。自前の実装は止めるものなし',
    detect: null,
  },
  {
    id: 'S09',
    category: '空間（3D）',
    forbidden:
      'ページに埋め込んだ 3D が修飾キーなしのホイール・1 本指のドラッグを奪う（スクロールの乗っ取り）',
    instead:
      '協調ジェスチャー（`SceneViewport` の既定）。Ctrl/⌘ + ホイールと 2 本指でだけ動かす',
    enforcedBy: null,
    detect: null,
  },
  {
    id: 'S10',
    category: '空間（3D）',
    forbidden:
      '文字を WebGL の中に描く（`TextGeometry` / `FontLoader` / テクスチャに焼いた文字）',
    instead:
      '名札は DOM のビルボード（`Label3D`）。12px 以上で、遠くても縮めない',
    enforcedBy: 'check:rules（CI）/ check_rule（MCP）/ S02 の ESLint',
    detect: textInsideWebGL,
  },
  {
    id: 'S11',
    category: '空間（3D）',
    forbidden:
      '`manualChunks` で three をまとめる / runtime を静的に、または `@__PURE__` 無しの `lazy()` で読む',
    instead:
      "`/* @__PURE__ */ lazy(() => import('../three/scenes/X').then((m) => ({ default: m.X })))`",
    enforcedBy:
      'check:3d-boundary（manualChunks・PURE の無い lazy・静的な経路）/ check:3d-bundle / check:rules（CI）/ check_rule（MCP）',
    detect: lazyWithoutPureOrManualChunks,
    scope: [
      'src/**',
      'apps/*/src/**',
      'vite.config.ts',
      'apps/*/vite.config.ts',
      '.storybook/main.cjs',
    ],
  },
  {
    id: 'S12',
    category: '空間（3D）',
    forbidden: "`frameloop='always'`（操作が無くても描き続ける）",
    instead:
      "`frameloop='demand'` と `invalidate()`。意匠は 30fps に間引き、5 秒で `'never'`",
    enforcedBy:
      'check:rules（CI）/ check_rule（MCP）/ check:3d-render（静止中に draw が増えない）',
    detect: frameloopAlways,
  },
  {
    id: 'S13',
    category: '空間（3D）',
    forbidden:
      'アプリに視点・時間・色の直値を持つ / ライブラリ既定の操作 UI（MapLibre の `NavigationControl`）を置く / ロゴを立体にする',
    instead:
      '`spatialTokens` / `mapTokens` を参照し、`ViewControls` を置く。ロゴは平面のまま、世界観は基本立体（`spatialWorld`）で出す',
    enforcedBy:
      '`NavigationControl`: check:rules（CI）/ check_rule（MCP）。直値とロゴ: 止めるものなし（レビュー）',
    detect: libraryNavigationControl,
  },
]

/** 検出器を持つルールだけ */
export const DETECTABLE_RULES = DS_RULES.filter((r) => r.detect)

/** 止めるものが無いルール */
export const UNENFORCED_RULES = DS_RULES.filter((r) => !r.enforcedBy)
