/**
 * 画面幅の区切りと、画面幅や操作方法から決まる寸法。
 *
 * 区切りの値はこのファイルにだけ書く。MUI・Tailwind・手書きの
 * メディアクエリに渡す形は、どれも breakpointValues から組み立てる。
 */

/**
 * 区切りの下限（px）。各区分は、自分の値から次の値の手前まで。
 * 狭い順に並べる（次の区切りを並び順で探すため）
 */
export const breakpointValues = {
  /** 片手で持つ端末。1 列に積む */
  mobile: 0,
  /** タブレットと、幅を狭めたウィンドウ。2 列まで */
  tablet: 768,
  /** ノートPC。ナビゲーションと本文を並べる */
  laptop: 1366,
  /** 広い画面。補助の列を足すか、余白を広げる */
  desktop: 1920,
} as const

export type BreakpointKey = keyof typeof breakpointValues
export type BreakpointValue = (typeof breakpointValues)[BreakpointKey]

/**
 * 隣り合う区分の境目に空ける隙間。MUI の `step` と同じく 1/100 px 単位。
 * 表示倍率によっては幅が小数になり、整数で区切るとどちらの区分にも
 * 入らない幅が残る。両方が同時に当たることも防ぐ
 */
const BOUNDARY_STEP = 5

/** from 以上 until 未満の幅に当たるメディアクエリ。省いた側は制限しない */
const widthQuery = ({ from, until }: { from?: number; until?: number }) => {
  // 0px 未満の画面は無い。負の値を書かず、必ず外れる条件にする
  if (until !== undefined && until <= 0) return '@media not all'

  const conditions = [
    from !== undefined && `(min-width: ${from}px)`,
    until !== undefined && `(max-width: ${until - BOUNDARY_STEP / 100}px)`,
  ].filter(Boolean)
  return `@media ${conditions.join(' and ')}`
}

/** 1 つ広い区分の下限。最も広い区分では undefined */
const nextLowerBound = (key: BreakpointKey): number | undefined =>
  Object.values(breakpointValues).find((value) => value > breakpointValues[key])

/** 区分の名前で書くメディアクエリ。範囲の数え方は MUI の theme.breakpoints と同じ */
export const mediaQueries = {
  /** key の下限以上 */
  up: (key: BreakpointKey) => widthQuery({ from: breakpointValues[key] }),
  /** key の下限未満（key 自身は含まない） */
  down: (key: BreakpointKey) => widthQuery({ until: breakpointValues[key] }),
  /** start の下限以上、end の下限未満 */
  between: (start: BreakpointKey, end: BreakpointKey) =>
    widthQuery({ from: breakpointValues[start], until: breakpointValues[end] }),
  /** key の区分だけ */
  only: (key: BreakpointKey) =>
    widthQuery({ from: breakpointValues[key], until: nextLowerBound(key) }),
}

/**
 * MUI の createTheme に渡す形。
 *
 * MUI の部品は内部で xs〜xl を参照するので、独自の名前に置き換えず併記する。
 * sm だけは対応する区分が無いため、Tailwind の sm（640px）に合わせる
 */
export const muiBreakpoints = {
  values: {
    xs: breakpointValues.mobile,
    sm: 640,
    md: breakpointValues.tablet,
    lg: breakpointValues.laptop,
    xl: breakpointValues.desktop,
    ...breakpointValues,
  },
  unit: 'px',
  step: BOUNDARY_STEP,
}

/** Tailwind の screens に渡す形。mobile は接頭辞なしのクラスが受け持つ */
export const tailwindBreakpoints = {
  tablet: `${breakpointValues.tablet}px`,
  laptop: `${breakpointValues.laptop}px`,
  desktop: `${breakpointValues.desktop}px`,
}

/** 指で押す範囲の一辺（px） */
export const touchTargets = {
  /** 下限。WCAG 2.5.5 (Target Size, Enhanced) の 44px */
  minimum: 44,
  /** ふだん使う大きさ。Material Design の 48dp に合わせる */
  recommended: 48,
  /** 画面の主な操作や、取り消せない操作 */
  critical: 56,
}

export type ContainerMaxWidthVariant = 'standard' | 'narrow' | 'wide' | 'full'
export type ContainerMaxWidthValue = number | string
export type ContainerMaxWidth = Record<
  ContainerMaxWidthVariant,
  ContainerMaxWidthValue
>

/** 本文を置く領域の最大幅。数値は px */
export const containerMaxWidth: ContainerMaxWidth = {
  /** 一覧や詳細など、ふつうのページ。laptop の幅でも左右に余白が残る */
  standard: 1280,
  /** 記事や入力フォーム。1 行が長くなりすぎない幅で止める */
  narrow: 960,
  /** 列の多い表や、カードを並べる画面 */
  wide: 1600,
  /** 地図やエディタなど、画面の端まで使う物 */
  full: '100%',
}

export const getContainerMaxWidth = (
  variant: ContainerMaxWidthVariant = 'standard'
): ContainerMaxWidthValue => containerMaxWidth[variant]

const baseFontSizes = { xs: 12, sm: 13, base: 14, lg: 16, xl: 18, '2xl': 20 }

/**
 * 区分ごとの文字の大きさ（px）。
 * タブレットは机に置くなど目から離して使うことがあるので、一段大きくする
 */
export const responsiveFontSizes = {
  mobile: { ...baseFontSizes },
  tablet: { xs: 13, sm: 14, base: 15, lg: 17, xl: 19, '2xl': 22 },
  desktop: { ...baseFontSizes },
}

/** テーマに足すレイアウトの寸法。theme.layout で引く */
type ThemeLayout = { containerMaxWidth: ContainerMaxWidth }

declare module '@mui/material/styles' {
  interface BreakpointOverrides {
    mobile: true
    tablet: true
    laptop: true
    desktop: true
  }

  interface Theme {
    layout: ThemeLayout
  }

  interface ThemeOptions {
    layout?: Partial<ThemeLayout>
  }
}
