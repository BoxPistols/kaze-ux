// 「全体を表示」で地図を合わせるときの余白。
// 画面に重なるパネルの分を空けつつ、短い画面でも地図を映す場所を必ず残す

export interface FitPadding {
  top: number
  bottom: number
  left: number
  right: number
}

interface FitPaddingInput {
  /** 地図の幅と高さ（px） */
  width: number
  height: number
  /** これ以上の幅なら右に一覧が出る（px） */
  wideFrom: number
  /** 幅は狭いが操作バーを 2 段に積まない画面（横向きのスマホ） */
  shortLandscape?: boolean
}

/** 上の見出しと左端に拠点を隠させない余白 */
const FIT_PADDING_BASE = { top: 72, left: 48 }
/**
 * 画面幅で変わる余白。PC は右に一覧が、スマホは下に 2 段の操作バーが重なる。
 * 下は操作バーの上に出る案内の分まで空ける
 */
const FIT_PADDING_BY_WIDTH: Record<
  'narrow' | 'wide' | 'shortLandscape',
  { right: number; bottom: number; top?: number }
> = {
  narrow: { right: 48, bottom: 264 },
  wide: { right: 376, bottom: 160 },
  // 一覧は出ず、操作バーは 1 段。高さが無いので、上も名札が切れない最小限にする
  shortLandscape: { top: 56, right: 48, bottom: 92 },
}
/** 余白を引いたあとに最低限残す、地図を映す場所の一辺（px） */
export const FIT_MIN_VIEW = 160

// 余白の合計が収まらないときは、両側を同じ割合で縮める。
// 余白が地図より大きいと MapLibre は fitBounds を何もせずに終えるため
const shrink = (a: number, b: number, size: number): [number, number] => {
  const room = Math.max(0, size - FIT_MIN_VIEW)
  if (a + b <= room) return [a, b]
  const ratio = room / (a + b)
  return [Math.floor(a * ratio), Math.floor(b * ratio)]
}

export const fitPadding = ({
  width,
  height,
  wideFrom,
  shortLandscape = false,
}: FitPaddingInput): FitPadding => {
  const side =
    width >= wideFrom
      ? FIT_PADDING_BY_WIDTH.wide
      : shortLandscape
        ? FIT_PADDING_BY_WIDTH.shortLandscape
        : FIT_PADDING_BY_WIDTH.narrow
  const [top, bottom] = shrink(
    side.top ?? FIT_PADDING_BASE.top,
    side.bottom,
    height
  )
  const [left, right] = shrink(FIT_PADDING_BASE.left, side.right, width)
  return { top, bottom, left, right }
}
