/**
 * 拠点を「柱」で描くための形と高さ。
 *
 * 立体表示にしたとき、拠点に保管中の荷物の数を柱の高さで示す。
 * 数字を読み比べなくても、どの拠点に荷物が溜まっているかが高さで分かる
 */
import type { Hub, Shipment } from '~/data/logistics'

import { isClosed } from '~/utils/shipment'

/** 柱の半径（km）。全国を見渡す縮尺でも形が分かる太さ */
export const HUB_COLUMN_RADIUS_KM = 6

/** 荷物が 0 件でも拠点の位置が分かるように残す、台座の高さ（m） */
export const HUB_COLUMN_BASE_M = 3000

/** 荷物 1 件ぶんの高さ（m） */
export const HUB_COLUMN_STEP_M = 9000

const KM_PER_DEGREE_LAT = 110.574
const KM_PER_DEGREE_LNG_AT_EQUATOR = 111.32

/** 拠点ごとの、保管中（まだ閉じていない）の荷物の数 */
export const hubLoads = (shipments: Shipment[]): Map<string, number> => {
  const loads = new Map<string, number>()
  for (const s of shipments) {
    if (isClosed(s)) continue
    loads.set(s.currentHub, (loads.get(s.currentHub) ?? 0) + 1)
  }
  return loads
}

/** 保管中の荷物の数から柱の高さ（m）を決める */
export const hubColumnHeight = (count: number): number =>
  HUB_COLUMN_BASE_M + Math.max(0, count) * HUB_COLUMN_STEP_M

/**
 * 拠点を中心にした六角形の輪郭（[経度, 緯度] の並び。始点と終点は同じ）。
 * 経度 1 度の長さは緯度で変わるので、緯度に合わせて横幅を補正する
 */
export const hubColumnRing = (
  hub: Pick<Hub, 'latitude' | 'longitude'>,
  radiusKm: number = HUB_COLUMN_RADIUS_KM
): [number, number][] => {
  const dLat = radiusKm / KM_PER_DEGREE_LAT
  const dLng =
    radiusKm /
    (KM_PER_DEGREE_LNG_AT_EQUATOR * Math.cos((hub.latitude * Math.PI) / 180))
  const ring: [number, number][] = []
  for (let i = 0; i < 6; i++) {
    const angle = (Math.PI / 3) * i
    ring.push([
      hub.longitude + dLng * Math.cos(angle),
      hub.latitude + dLat * Math.sin(angle),
    ])
  }
  ring.push(ring[0])
  return ring
}
