import { describe, expect, it } from 'vitest'

import metadata from '../../../../../metadata/components.json'
import { INTENT_CATALOG } from '../intentCatalog'
import { normalize, searchIntent } from '../searchIntent'

import type { SearchableComponent } from '../searchIntent'

const COMPONENTS = Object.values(metadata.components) as SearchableComponent[]
const NAMES = new Set(COMPONENTS.map((c) => c.name))

const topIntent = (query: string) =>
  searchIntent(query, COMPONENTS).intents[0]?.entry.id

describe('intentCatalog', () => {
  it('辞書が指す部品は、すべてメタデータに実在する', () => {
    const missing = INTENT_CATALOG.flatMap((entry) =>
      entry.components.filter((name) => !NAMES.has(name))
    )
    expect(missing).toEqual([])
  })

  it('どの部品にも、少なくとも 1 つの意図から辿り着ける', () => {
    const reachable = new Set(INTENT_CATALOG.flatMap((e) => e.components))
    const orphans = [...NAMES].filter((name) => !reachable.has(name))
    expect(orphans).toEqual([])
  })

  it('id が重複していない', () => {
    const ids = INTENT_CATALOG.map((entry) => entry.id)
    expect(new Set(ids).size).toBe(ids.length)
  })
})

describe('searchIntent', () => {
  it.each([
    ['ユーザーに削除していいか確認したい', 'confirm-destructive'],
    ['保存できたことを知らせたい', 'notify-result'],
    ['納期の日付を選ばせたい', 'pick-date'],
    ['データが0件のときの表示', 'empty'],
    ['一覧を並べ替えたり検索したい', 'list-data'],
    ['読み込み中の表示', 'loading-screen'],
    ['配送の状態を見せたい', 'show-status'],
    ['申し込みの手順を段階に分けたい', 'steps'],
  ])('「%s」→ %s', (query, expected) => {
    expect(topIntent(query)).toBe(expected)
  })

  it('部品名を直接打てば、その部品が先頭に来る', () => {
    const { components } = searchIntent('StatCard', COMPONENTS)
    expect(components[0]?.component.name).toBe('StatCard')
  })

  it('名前が完全に一致した部品は、部分一致の部品より上に来る', () => {
    const { components } = searchIntent('button', COMPONENTS)
    expect(components[0]?.component.name).toBe('Button')
    expect(components.length).toBeGreaterThan(1)
  })

  it('全角・大文字の揺れを吸収する', () => {
    expect(normalize('ＫＰＩ を 見せたい。')).toBe('kpiを見せたい')
  })

  it('空の問いと無関係な問いには何も返さない', () => {
    expect(searchIntent('  ', COMPONENTS)).toEqual({
      intents: [],
      components: [],
    })
    expect(searchIntent('qzxv', COMPONENTS).intents).toEqual([])
  })
})
