/**
 * 画面には出さず、読み上げにだけ渡す文字の sx。
 * display: none は読み上げからも消えるので使わない
 */
// sx の width: 1 は 100% の意味になるので、px を文字列で書く
export const VISUALLY_HIDDEN_SX = {
  position: 'absolute',
  width: '1px',
  height: '1px',
  overflow: 'hidden',
  clipPath: 'inset(50%)',
  whiteSpace: 'nowrap',
} as const
