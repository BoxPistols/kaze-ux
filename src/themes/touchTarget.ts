/**
 * 押せる範囲の確保。
 *
 * 指で操作する端末（pointer: coarse）では、見た目が小さいボタンでも
 * touchTargets.minimum（44px）の範囲で押せるようにする。見た目の大きさと
 * 並びは変えず、透明な ::after で押せる範囲だけを縦に広げる。
 * マウスで操作する画面では何も変えない（密度を保つ）。
 */
import { touchTargets } from './breakpoints'

/** 指で操作する端末を表すメディアクエリ */
export const COARSE_POINTER_QUERY = '@media (pointer: coarse)'

/**
 * 押せる範囲を広げる部分だけ。対象がすでに position を持つ部品
 * （MUI の ButtonBase 系は relative）に、テーマの styleOverrides から混ぜる。
 * position を上書きしないので、absolute で置かれた閉じるボタン等も壊さない
 */
export const touchTargetAfterSx = {
  [COARSE_POINTER_QUERY]: {
    '&::after': {
      content: '""',
      position: 'absolute',
      left: 0,
      right: 0,
      top: '50%',
      height: `max(100%, ${touchTargets.minimum}px)`,
      transform: 'translateY(-50%)',
    },
  },
} as const

/**
 * MUI の sx に混ぜる。対象は position: relative になる
 * （absolute / fixed で置く要素には touchTargetAfterSx を使う）
 */
export const touchTargetSx = {
  position: 'relative',
  ...touchTargetAfterSx,
} as const

/**
 * Tailwind で同じことをするクラス。Tailwind はソース中の文字列を
 * そのまま拾う（このファイルも走査対象）ので、値（44px）は式にせず書き下す。
 * touchTargets.minimum と食い違わないことはテストで確かめる
 */
export const TOUCH_TARGET_CLASS =
  "relative [@media(pointer:coarse)]:after:absolute [@media(pointer:coarse)]:after:inset-x-0 [@media(pointer:coarse)]:after:top-1/2 [@media(pointer:coarse)]:after:h-[max(100%,44px)] [@media(pointer:coarse)]:after:-translate-y-1/2 [@media(pointer:coarse)]:after:content-['']"
