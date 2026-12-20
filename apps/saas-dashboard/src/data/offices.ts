/**
 * 拠点のデモデータ。
 *
 * 拠点ごとの色は持たない。3 拠点に色で分ける意味は無く、名札と一覧の
 * 名前で見分ける（色は意味のあるところにだけ置く）。地図は DS の
 * data の色（sceneTheme）1 色で描く
 */

export type Office = {
  id: string
  name: string
  address: string
  /** 在籍人数（地図の柱の高さ） */
  employees: number
  lat: number
  lng: number
}

export const offices: Office[] = [
  {
    id: 'tokyo',
    name: 'Tokyo HQ',
    address: 'Shibuya, Tokyo',
    employees: 45,
    lat: 35.658,
    lng: 139.7016,
  },
  {
    id: 'osaka',
    name: 'Osaka Office',
    address: 'Umeda, Osaka',
    employees: 20,
    lat: 34.7055,
    lng: 135.4983,
  },
  {
    id: 'fukuoka',
    name: 'Fukuoka Office',
    address: 'Hakata, Fukuoka',
    employees: 12,
    lat: 33.5902,
    lng: 130.4207,
  },
]

/** 全拠点の在籍人数の合計 */
export const totalEmployees = (list: readonly Office[] = offices) =>
  list.reduce((sum, o) => sum + o.employees, 0)

/** 全拠点が収まる中心（経緯度の範囲の中点） */
export const officesCenter = (
  list: readonly Office[] = offices
): { lat: number; lng: number } => {
  if (list.length === 0) return { lat: 35.6809591, lng: 139.7673068 }
  const lats = list.map((o) => o.lat)
  const lngs = list.map((o) => o.lng)
  return {
    lat: (Math.min(...lats) + Math.max(...lats)) / 2,
    lng: (Math.min(...lngs) + Math.max(...lngs)) / 2,
  }
}
