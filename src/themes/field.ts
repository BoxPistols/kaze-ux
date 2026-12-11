/**
 * 入力欄の寸法の単一ソース。
 *
 * MUI の入力欄は「行の高さ + 上下の内側余白」で高さが決まり、部品ごとに
 * 余白の値が違う（TextField / Select / Autocomplete / DatePicker でばらばら）。
 * 部品の側で余白を上書きして揃えると、数字は合っても見た目がずれる。
 *
 * ここでは逆に **高さを先に決め、文字は箱の中央に置く**。上下の余白を
 * 足し算で合わせないので、入れ子の構造が違う部品でも同じ位置に文字が来る。
 */
export const FIELD_HEIGHT = {
  small: 36,
  medium: 40,
} as const

/** 複数行の入力欄と、複数選択（チップが並ぶ欄）の上下の内側余白 */
export const FIELD_BLOCK_PADDING = 8

/** チップが並ぶ欄（Autocomplete）の上下の内側余白 */
export const FIELD_CHIP_BLOCK_PADDING = 2

/**
 * 文字の光学補正（px）。
 *
 * 箱の中央に行を置いても、Inter + Noto Sans JP の字面は行の中央より下に
 * あるため、目には下寄りに見える（実測: 漢字の上 11.75px / 下 9.75px）。
 * 数字ではなく見た目を揃えるため、input の文字をこの分だけ上へ送る。
 * フォントを替えたら測り直すこと。
 */
export const FIELD_OPTICAL_NUDGE = 1

/** ラベルと枠、枠と補足文（helper text）の間隔（px）。上下で同じ値にする */
export const FIELD_TEXT_GAP = 4

/**
 * 補足文の行の高さ。MUI 既定の 1.2 は、日本語が折り返すと行どうしが
 * 詰まって読みにくい
 */
export const FIELD_HELPER_LINE_HEIGHT = 1.5

/**
 * ラベルの行の高さ。MUI の InputLabel が持つ値（body1 由来）。
 * InputLabel を使わずにラベルを組む部品（日付ピッカー等）もこれに揃える。
 * 揃えないと、隣の欄と枠の上端が 2px ずれる
 */
export const FIELD_LABEL_LINE_HEIGHT = '1.4375em'
