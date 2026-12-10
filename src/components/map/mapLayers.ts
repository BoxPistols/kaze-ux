/**
 * 地図に「経路」と「量を示す柱」を描くための共通の層。
 *
 * 線の太さ・濃さ・破線の流れは地図トークン（mapTokens.ts）に従うので、
 * アプリは色（状態の色）と形（GeoJSON）だけを渡せばよい。
 *
 * 経路の地物は properties.color、柱の地物は properties.color と
 * properties.height（m）を持たせる。
 */
import {
  mapColumn,
  mapMotion,
  mapRoute,
  mapRouteDashFrames,
} from '@/themes/mapTokens'

import type maplibregl from 'maplibre-gl'

const EMPTY_COLLECTION = { type: 'FeatureCollection' as const, features: [] }

/** 経路の層とデータ源の名前。prefix を変えれば 1 枚の地図に複数組置ける */
export const routeLayerIds = (prefix = 'routes') =>
  ({
    traveledSource: `${prefix}-traveled`,
    remainingSource: `${prefix}-remaining`,
    remainingLine: `${prefix}-remaining-line`,
    traveledGlow: `${prefix}-traveled-glow`,
    traveledLine: `${prefix}-traveled-line`,
  }) as const

/**
 * 経路の層を足す。重なりは下から「残り（淡い破線）→ にじみ → 済み（濃い実線）」。
 * 済んだ区間が残りより手前に見える
 */
export const addRouteLayers = (map: maplibregl.Map, prefix = 'routes') => {
  const ids = routeLayerIds(prefix)
  for (const id of [ids.traveledSource, ids.remainingSource]) {
    map.addSource(id, { type: 'geojson', data: EMPTY_COLLECTION })
  }
  map.addLayer({
    id: ids.remainingLine,
    type: 'line',
    source: ids.remainingSource,
    layout: { 'line-cap': 'butt', 'line-join': 'round' },
    paint: {
      'line-color': ['get', 'color'],
      'line-width': mapRoute.remaining.width,
      'line-opacity': mapRoute.remaining.opacity,
      'line-dasharray': mapRouteDashFrames[0],
    },
  })
  map.addLayer({
    id: ids.traveledGlow,
    type: 'line',
    source: ids.traveledSource,
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: {
      'line-color': ['get', 'color'],
      'line-width': mapRoute.glow.width,
      'line-opacity': mapRoute.glow.opacity,
      'line-blur': mapRoute.glow.blur,
    },
  })
  map.addLayer({
    id: ids.traveledLine,
    type: 'line',
    source: ids.traveledSource,
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: {
      'line-color': ['get', 'color'],
      'line-width': mapRoute.traveled.width,
      'line-opacity': mapRoute.traveled.opacity,
    },
  })
  return ids
}

/**
 * 残りの経路の破線を、進む向きへ流す。戻り値を呼ぶと止まる。
 * 動いているのは実際に進んでいるものだけにするため、止まっている間と
 * 動きを減らす設定のときは呼ばない
 */
export const startRouteFlow = (map: maplibregl.Map, prefix = 'routes') => {
  const { remainingLine } = routeLayerIds(prefix)
  let frame = 0
  const timer = setInterval(() => {
    // 地図の作り直しの途中など、層がまだ無い間は何もしない
    if (!map.getLayer(remainingLine)) return
    frame = (frame + 1) % mapRouteDashFrames.length
    map.setPaintProperty(
      remainingLine,
      'line-dasharray',
      mapRouteDashFrames[frame]
    )
  }, mapMotion.dashFrame)
  return () => clearInterval(timer)
}

/**
 * 量を高さで示す柱の層を足す。高さは地物の properties.height で渡す。
 * 真上からでは高さが見えないので、立体表示のときだけ高さを持たせる
 */
export const addColumnLayer = (map: maplibregl.Map, id = 'columns') => {
  map.addSource(id, { type: 'geojson', data: EMPTY_COLLECTION })
  map.addLayer({
    id,
    type: 'fill-extrusion',
    source: id,
    paint: {
      'fill-extrusion-color': ['get', 'color'],
      'fill-extrusion-height': ['get', 'height'],
      'fill-extrusion-opacity': mapColumn.opacity,
    },
  })
  return id
}
