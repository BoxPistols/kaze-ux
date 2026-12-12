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

/** @media の中身も含め、規則ごとに選択子を取り出す（書体だけの規則は除く） */
const selectorsOf = (css: string): string[] =>
  [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
    .filter((m) => !ONLY_FONT_FAMILY.test(m[2]))
    .map((m) => m[1].trim())
    .filter((s) => s.length > 0 && !s.startsWith('@'))
    .flatMap((s) => s.split(/,(?![^(]*\))/).map((part) => part.trim()))

const targetsElement = (selector: string, element: string): boolean =>
  // 選択子の最後の複合（実際に当たる要素）が、その要素名で始まる
  new RegExp(`(^|[\\s>(:])${element}(?=$|[\\s:.[),])`).test(
    selector.split(/\s+(?![^(]*\))/).at(-1) ?? ''
  ) || new RegExp(`^:where\\(\\s*${element}[:\\s)]`).test(selector)

/**
 * 部品へ漏れる選択子を返す。
 *
 * - docs の本文（.sbdocs-wrapper）に絞った規則でも、埋め込みの Story
 *   （.docs-story）を外していなければ、docs ページの Story に漏れる
 * - docs 以外の特定のクラス・id・属性の中だけに効く規則は、部品に漏れない
 */
const findLeaks = (css: string): string[] =>
  selectorsOf(css).filter((selector) => {
    if (!COMPONENT_ELEMENTS.some((el) => targetsElement(selector, el)))
      return false
    if (selector.includes('.sbdocs-wrapper'))
      // `.docs-story` の有無ではなく、その子孫（`.docs-story *` や
      // `.docs-story p`）を外しているかを見る。`:not(.docs-story)` は
      // 埋め込みの Story の中身を外さない
      // さらに、それが :not(...) の中にあること。`.sbdocs-wrapper .docs-story ul`
      // は逆に、埋め込みの Story の中だけに効く
      return !/:not\([^)]*\.docs-story\s+[\w*][^)]*\)/.test(selector)
    return !/[.#[][\w-]+/.test(selector.replace(/:not\([^)]*\)/g, ''))
  })

describe('preview-head.html', () => {
  it('部品が素で使う要素への規則は、docs の本文に絞り、埋め込みの Story を外している', () => {
    expect(findLeaks(CSS)).toEqual([])
  })

  it.each([
    ['絞っていない', 'ul { margin-top: 0.25em !important; }', ['ul']],
    [
      'docs に絞ったが、埋め込みの Story を外していない',
      '.sbdocs-wrapper ul { margin-top: 0.25em !important; }',
      ['.sbdocs-wrapper ul'],
    ],
    [
      '埋め込みの Story を外したつもりで、子孫を外していない',
      '.sbdocs-wrapper ul:not(.docs-story) { margin-top: 0.25em; }',
      ['.sbdocs-wrapper ul:not(.docs-story)'],
    ],
    [
      '埋め込みの Story を外さず、逆にその中を指している',
      '.sbdocs-wrapper .docs-story ul { margin-top: 0.25em; }',
      ['.sbdocs-wrapper .docs-story ul'],
    ],
    [
      'docs に絞り、埋め込みの Story を外している',
      '.sbdocs-wrapper ul:not(.docs-story *) { margin-top: 0.25em; }',
      [],
    ],
    ['書体だけを揃える', 'p { font-family: Inter !important; }', []],
    ['特定のクラスの中だけ', '.link-item p { margin: 0; }', []],
  ])('検査の判定: %s', (_, css, expected) => {
    expect(findLeaks(css)).toEqual(expected)
  })
})
