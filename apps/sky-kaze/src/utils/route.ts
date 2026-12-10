/**
 * 経路を「走った区間」と「これから走る区間」に分ける。
 *
 * 地図で 2 つを描き分けると、線を目で追わなくても、車両がどこまで来たか・
 * あとどれだけ残っているかが長さで分かる
 */
import type { LatLng } from '~/data/simulation'

export interface SplitRoute {
  traveled: LatLng[]
  remaining: LatLng[]
}

/**
 * @param progress 経路全体に対する進み具合（0〜1）。走行の再現と同じく、
 *   経路の点の並びに対する割合として扱う。位置から最寄りの線分を探す方法は、
 *   同じ道を往復する経路で行きと帰りを取り違えるので使わない
 */
export const splitRoute = (
  route: LatLng[],
  position: LatLng,
  progress: number
): SplitRoute => {
  if (route.length < 2) return { traveled: [], remaining: [] }

  const clamped = Math.min(1, Math.max(0, progress))
  // いま乗っている線分。終点では最後の線分に留める
  const segment = Math.min(
    route.length - 2,
    Math.floor(clamped * (route.length - 1))
  )

  return {
    traveled: [...route.slice(0, segment + 1), position],
    remaining: [position, ...route.slice(segment + 1)],
  }
}
