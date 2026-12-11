import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { describe, expect, it } from 'vitest'

/**
 * Storybook の preview-head.html は docs の本文を整えるための CSS を持つ。
 * 範囲を絞らずに書くと、Story の中の部品まで塗り替え、アプリと違う
 * 見た目を「DS の見本」として見せてしまう。実際に次の 3 つが漏れていた:
 *
 * - p:  補足文（MUI FormHelperText）の行間と余白を !important で上書き
 * - ul: MUI List（Menu / Drawer）に上の余白を足す
 * - details / summary: 地図の帰属表示の背景・余白・色を塗り替える
 *
 * 部品が素で使う要素への規則は、docs の本文（.sbdocs-wrapper）に絞る。
 * 見出し（h1〜h4）は Story 内の節見出しも装飾する前提なので対象外とし、
 * 外したい面は根元に sb-unstyled を付ける。
 */
const CSS = readFileSync(
  resolve(__dirname, '../../../../.storybook/preview-head.html'),
  'utf8'
)
  .replace(/^[\s\S]*?<style>/, '')
  .replace(/<\/style>[\s\S]*$/, '')
  // コメントは規則ではない
  .replace(/\/\*[\s\S]*?\*\//g, '')

/** 部品が中身として素で使う要素 */
const COMPONENT_ELEMENTS = [
  'p',
  'ul',
  'ol',
  'li',
  'details',
  'summary',
  'table',
]

/** 書体だけを揃える規則は、部品の見た目（余白・行間・色）を変えない */
const ONLY_FONT_FAMILY = /^\s*(font-family:[^;]+;?\s*)+$/

/** @media の中身も含め、規則ごとに選択子と宣言を取り出す */
const selectors = (): string[] =>
  [...CSS.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
    .filter((m) => !ONLY_FONT_FAMILY.test(m[2]))
    .map((m) => m[1].trim())
    .filter((s) => s.length > 0 && !s.startsWith('@'))
    .flatMap((s) => s.split(/,(?![^(]*\))/).map((part) => part.trim()))

const targetsElement = (selector: string, element: string): boolean =>
  // 選択子の最後の複合（実際に当たる要素）が、その要素名で始まる
  new RegExp(`(^|[\\s>(:])${element}(?=$|[\\s:.[),])`).test(
    selector.split(/\s+(?![^(]*\))/).at(-1) ?? ''
  ) || new RegExp(`^:where\\(\\s*${element}[:\\s)]`).test(selector)

describe('preview-head.html', () => {
  it('部品が素で使う要素への規則は、docs の本文に絞っている', () => {
    const leaks = selectors().filter(
      (selector) =>
        COMPONENT_ELEMENTS.some((el) => targetsElement(selector, el)) &&
        !selector.includes('.sbdocs-wrapper') &&
        // 特定のクラス・id・属性の中だけに効く規則は、部品に漏れない
        !/[.#[][\w-]+/.test(selector.replace(/:not\([^)]*\)/g, ''))
    )
    expect(leaks).toEqual([])
  })

  it('検査が漏れを見つけられる（絞っていない ul の規則を入れると落ちる）', () => {
    const leaky = 'ul { margin-top: 0.25em !important; }'
    const found = [...leaky.matchAll(/([^{}]+)\{[^{}]*\}/g)].map((m) =>
      m[1].trim()
    )
    expect(found.some((s) => targetsElement(s, 'ul'))).toBe(true)
  })
})
