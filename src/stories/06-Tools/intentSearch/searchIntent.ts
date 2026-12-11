import { INTENT_CATALOG } from './intentCatalog'

import type { IntentEntry } from './intentCatalog'

/** 検索対象の部品。`metadata/components.json` の 1 件から要る分だけ */
export interface SearchableComponent {
  name: string
  story: string
  description?: string
}

export interface IntentMatch {
  entry: IntentEntry
  score: number
}

export interface ComponentMatch {
  component: SearchableComponent
  score: number
}

export interface IntentSearchResult {
  /** 「やりたいこと」として解釈できたもの（点の高い順） */
  intents: IntentMatch[]
  /** 部品の名前・説明に直接当たったもの */
  components: ComponentMatch[]
}

/** これ未満の点は、たまたま字が重なっただけとみなして捨てる */
const MIN_INTENT_SCORE = 1
const MIN_COMPONENT_SCORE = 1
const MAX_INTENTS = 4
const MAX_COMPONENTS = 6
/** キーワードの一致は、文の重なりより確かな手がかりなので重くする */
const KEYWORD_WEIGHT = 2
const OVERLAP_WEIGHT = 3
const NAME_HIT_SCORE = 6
/** 重なりの満点（OVERLAP_WEIGHT）と部分一致を足しても届かない点 */
const EXACT_NAME_SCORE = 100
const MAX_KEYWORD_LENGTH = 4
/** 先頭の候補の点に対して、これ未満の割合の候補は出さない */
const RELATIVE_CUTOFF = 0.6

/** 全角英数・大文字小文字・空白と記号の揺れをならす */
export const normalize = (text: string): string =>
  text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\s、。，．,.!?！？・「」()（）]/g, '')

/** 隣り合う 2 文字の組。日本語は分かち書きが無いので、語ではなく字の並びで比べる */
const bigrams = (text: string): Set<string> => {
  const result = new Set<string>()
  for (let i = 0; i < text.length - 1; i += 1) {
    result.add(text.slice(i, i + 2))
  }
  return result
}

/** 問いの字の並びのうち、相手にも現れる割合（0〜1） */
const overlap = (query: Set<string>, target: Set<string>): number => {
  if (query.size === 0) return 0
  let hit = 0
  query.forEach((gram) => {
    if (target.has(gram)) hit += 1
  })
  return hit / query.size
}

const scoreIntent = (
  query: string,
  queryGrams: Set<string>,
  entry: IntentEntry
): number => {
  const keywordScore = entry.keywords.reduce((sum, keyword) => {
    const key = normalize(keyword)
    if (!query.includes(key)) return sum
    // 当たった語の数を主に数える。長い語 1 つが、短い語 2 つに勝たないように
    // 長さは半分までしか足さない
    return (
      sum +
      1 +
      Math.min(key.length, MAX_KEYWORD_LENGTH) / (MAX_KEYWORD_LENGTH * 2)
    )
  }, 0)
  const text = normalize(`${entry.intent}${entry.keywords.join('')}`)
  return (
    keywordScore * KEYWORD_WEIGHT +
    overlap(queryGrams, bigrams(text)) * OVERLAP_WEIGHT
  )
}

const scoreComponent = (
  query: string,
  queryGrams: Set<string>,
  component: SearchableComponent
): number => {
  const name = normalize(component.name)
  // 1 文字の問いで全部品が当たるのを避ける
  const nameHit =
    query.length >= 2 && (query.includes(name) || name.includes(query))
  // 名前をそのまま打ったなら、それが答え。部分一致（Button と
  // ButtonGroup など）や説明文の重なりより必ず上に置く
  const exactHit = query === name
  const description = normalize(component.description ?? '')
  return (
    (exactHit ? EXACT_NAME_SCORE : 0) +
    (nameHit ? NAME_HIT_SCORE : 0) +
    overlap(queryGrams, bigrams(description)) * OVERLAP_WEIGHT
  )
}

/**
 * やりたいことの文から、使う部品の候補を返す。
 * 通信も AI も使わない。辞書（intentCatalog）と部品メタデータだけで決まる。
 */
export const searchIntent = (
  rawQuery: string,
  components: SearchableComponent[],
  catalog: IntentEntry[] = INTENT_CATALOG
): IntentSearchResult => {
  const query = normalize(rawQuery)
  if (query.length === 0) return { intents: [], components: [] }
  const queryGrams = bigrams(query)

  const intents = catalog
    .map((entry) => ({ entry, score: scoreIntent(query, queryGrams, entry) }))
    .filter((match) => match.score >= MIN_INTENT_SCORE)
    .sort((a, b) => b.score - a.score)
    // 先頭から大きく離れた候補は、1 語が偶然当たっただけのことが多い
    .filter((match, _, all) => match.score >= all[0].score * RELATIVE_CUTOFF)
    .slice(0, MAX_INTENTS)

  const matched = components
    .map((component) => ({
      component,
      score: scoreComponent(query, queryGrams, component),
    }))
    .filter((match) => match.score >= MIN_COMPONENT_SCORE)
    .sort((a, b) => b.score - a.score)
    .slice(0, MAX_COMPONENTS)

  return { intents, components: matched }
}
