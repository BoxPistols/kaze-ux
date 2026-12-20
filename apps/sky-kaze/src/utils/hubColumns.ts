/**
 * 拠点を「柱」で描くための形と高さ。
 *
 * 立体表示にしたとき、拠点に保管中の荷物の数を柱の高さで示す。
 * 数字を読み比べなくても、どの拠点に荷物が溜まっているかが高さで分かる。
 * 寸法の単一ソースは DS の mapColumn.footprint、形は DS の columnRing に委ねる
 */
import { columnHeight, columnRing } from '@/components/map/mapColumns'
import { mapColumn } from '@/themes/mapTokens'

import type { Hub, Shipment } from '~/data/logistics'

import { isClosed } from '~/utils/shipment'

/** 柱の半径（km）。全国を見渡す縮尺でも形が分かる太さ */
export const HUB_COLUMN_RADIUS_KM = mapColumn.footprint.radiusKm

/** 荷物が 0 件でも拠点の位置が分かるように残す、台座の高さ（m） */
export const HUB_COLUMN_BASE_M = mapColumn.footprint.baseM

/** 荷物 1 件ぶんの高さ（m） */
export const HUB_COLUMN_STEP_M = mapColumn.footprint.stepM

/** 六角形（拠点の柱の足もと） */
const HUB_COLUMN_SIDES = 6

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
  columnHeight(count, mapColumn.footprint) ?? HUB_COLUMN_BASE_M

/**
 * 拠点を中心にした六角形の輪郭（[経度, 緯度] の並び。始点と終点は同じ）。
 * 経度 1 度の長さは緯度で変わるので、緯度に合わせて横幅を補正する（DS の columnRing）
 */
export const hubColumnRing = (
  hub: Pick<Hub, 'latitude' | 'longitude'>,
  radiusKm: number = HUB_COLUMN_RADIUS_KM
): [number, number][] =>
  columnRing([hub.longitude, hub.latitude], radiusKm, HUB_COLUMN_SIDES)
