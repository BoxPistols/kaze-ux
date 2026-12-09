type Cell = string | number

/**
 * 1 セルを CSV 用に整える。
 *
 * - カンマ・引用符・改行を含む値は引用符で囲む（引用符は二重にする）
 * - `=` `+` `-` `@` で始まる文字列は、表計算ソフトが数式として実行する。
 *   先頭のタブ・復帰は読み飛ばされて後ろが式として扱われるので、同じく対象にする。
 *   取引先名のような外から来た値がそのまま式になるので、先頭に `'` を
 *   足して文字列にする。数値（負の金額）はそのまま通す
 */
const escapeCell = (cell: Cell): string => {
  if (typeof cell === 'number') return String(cell)
  const safe = /^[=+\-@\t\r]/.test(cell) ? `'${cell}` : cell
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe
}

export const toCsv = (header: string[], rows: Cell[][]): string =>
  [header, ...rows].map((row) => row.map(escapeCell).join(',')).join('\r\n')

/** 保存が始まるのを待ってから URL を破棄するまでの時間 */
const REVOKE_DELAY_MS = 1000

/** ブラウザに保存させる。BOM を付けないと Excel が日本語と ¥ を化かす */
export const downloadCsv = (filename: string, csv: string): void => {
  const blob = new Blob([`﻿${csv}`], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  // 文書に付いていないリンクの click では保存が始まらないブラウザがある
  document.body.appendChild(link)
  link.click()
  link.remove()
  // 保存の開始は非同期。すぐ破棄すると空のファイルになることがある
  setTimeout(() => URL.revokeObjectURL(url), REVOKE_DELAY_MS)
}
