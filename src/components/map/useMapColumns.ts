/**
 * 地図に「量を高さで示す柱」と数値の名札を置く hook
 *
 * - 層は addColumnLayer で足す（不透明度は mapColumn）
 * - 立体表示のときだけ高さを持たせ、spatialMotion.rise で立ち上げる
 *   （沈むときは sink。動きを減らす設定では 0ms で結果へ切り替える）
 * - 名札には必ず数値を出す（欠損は「—」）。名札は読み上げない
 *   （同じ情報は SceneObjectList が表で持つ）
 */
import { useEffect, useRef } from 'react'

import { kazeTokens } from '@/themes/kazeTokens'
import { mapMarker } from '@/themes/mapTokens'
import { cssEasingFn } from '@/themes/spatialMath'
import { spatialDuration } from '@/themes/spatialTokens'

import {
  columnFeatures,
  formatColumnValue,
  type ColumnFootprint,
  type MapColumnItem,
} from './mapColumns'
import { addColumnLayer } from './mapLayers'

import type { MapLibreModule } from './useKazeMap'
import type * as MapLibre from 'maplibre-gl'

/** 名札の色。地図の上に載るのでテーマのパレットから渡す */
export interface ColumnLabelPalette {
  surface: string
  onSurface: string
  edge: string
}

export interface UseMapColumnsOptions {
  map: MapLibre.Map | null
  lib: MapLibreModule | null
  items: readonly MapColumnItem[]
  /** 立体表示か。false のときは高さを 0 にする（真上からは高さが見えない） */
  raised: boolean
  reducedMotion: boolean
  /** 柱の色の既定（item.color が無いとき） */
  color: string
  labelPalette: ColumnLabelPalette
  /** 層の名前 */
  id?: string
  footprint?: ColumnFootprint
}

type GeoJSONData = Parameters<MapLibre.GeoJSONSource['setData']>[0]

const easeKaze = cssEasingFn(kazeTokens.motion.ease.kaze)

/**
 * style を読み終えてから呼ぶ。
 *
 * isStyleLoaded() はタイルの読み込み中も偽を返すので、style.load を過ぎた後に
 * 呼ばれると、来ない style.load を待ち続けて層が一度も足されない（実機で確認）。
 * そこでまず試し、style がまだなら（addLayer が投げる）style.load / load / idle の
 * どれかで試し直す。
 */
const STYLE_READY_EVENTS = ['style.load', 'load', 'idle'] as const

const whenStyleReady = (map: MapLibre.Map, fn: () => void) => {
  let done = false
  const tryRun = () => {
    if (done) return
    try {
      fn()
      done = true
    } catch {
      // style がまだ読み込まれていない。次の合図で試し直す
    }
  }
  if (map.isStyleLoaded()) {
    fn()
    return () => {}
  }
  const onReady = () => {
    tryRun()
    if (done) off()
  }
  const off = () => {
    STYLE_READY_EVENTS.forEach((type) => map.off(type, onReady))
  }
  tryRun()
  if (done) return () => {}
  STYLE_READY_EVENTS.forEach((type) => map.on(type, onReady))
  return off
}

/** 名札の DOM。呼ぶ側の文字列は textContent で入れる */
export const createColumnLabel = (
  item: MapColumnItem,
  palette: ColumnLabelPalette
): HTMLDivElement => {
  const el = document.createElement('div')
  el.setAttribute('aria-hidden', 'true')
  el.dataset.columnId = item.id
  el.style.cssText = `
    pointer-events:none;white-space:nowrap;
    font-size:${mapMarker.labelFontSize}px;font-weight:700;line-height:1.4;
    padding:1px 6px;border-radius:4px;border:1px solid;
    font-variant-numeric:tabular-nums;
  `
  el.style.background = palette.surface
  el.style.color = palette.onSurface
  el.style.borderColor = palette.edge
  el.textContent = `${item.label} ${formatColumnValue(item)}`
  return el
}

export const useMapColumns = ({
  map,
  lib,
  items,
  raised,
  reducedMotion,
  color,
  labelPalette,
  id = 'kaze-columns',
  footprint,
}: UseMapColumnsOptions): void => {
  const progressRef = useRef(raised ? 1 : 0)
  const readyRef = useRef(false)
  const itemsRef = useRef(items)
  itemsRef.current = items
  const styleRef = useRef({ color, footprint })
  styleRef.current = { color, footprint }

  const paint = (target: MapLibre.Map, progress: number) => {
    const source = target.getSource(id) as MapLibre.GeoJSONSource | undefined
    source?.setData(
      columnFeatures(itemsRef.current, {
        progress,
        color: styleRef.current.color,
        footprint: styleRef.current.footprint,
      }) as unknown as GeoJSONData
    )
  }

  // 層を 1 度だけ足す
  useEffect(() => {
    if (!map) return
    readyRef.current = false
    return whenStyleReady(map, () => {
      if (!map.getLayer(id)) addColumnLayer(map, id)
      readyRef.current = true
      paint(map, progressRef.current)
    })
    // paint は ref だけを読む
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, id])

  // 対象と色が変わったら描き直す
  useEffect(() => {
    if (map && readyRef.current) paint(map, progressRef.current)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, items, color, footprint])

  // 立ち上がり・沈み
  useEffect(() => {
    if (!map) return
    const from = progressRef.current
    const to = raised ? 1 : 0
    if (from === to) return
    const duration = spatialDuration(raised ? 'rise' : 'sink', reducedMotion)
    if (duration <= 0 || typeof requestAnimationFrame !== 'function') {
      progressRef.current = to
      if (readyRef.current) paint(map, to)
      return
    }
    let frame = 0
    const start = performance.now()
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / duration)
      progressRef.current = from + (to - from) * easeKaze(t)
      if (readyRef.current) paint(map, progressRef.current)
      if (t < 1) frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
    return () => {
      cancelAnimationFrame(frame)
      // 途中で止めたら結果へ揃える（半端な高さを残さない）
      progressRef.current = to
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, raised, reducedMotion])

  // 数値の名札（色は値で比べる。毎回作る object で作り直さない）
  const { surface, onSurface, edge } = labelPalette
  useEffect(() => {
    if (!map || !lib) return
    const palette = { surface, onSurface, edge }
    const markers = items
      .filter((item) => item.position)
      .map((item) => {
        const element = createColumnLabel(item, palette)
        const marker = new lib.Marker({ element, anchor: 'bottom' })
          .setLngLat([item.position[0], item.position[1]])
          .addTo(map)
        // MapLibre が付ける「Map marker」の名前と Tab の止まり先を外す
        element.removeAttribute('aria-label')
        element.removeAttribute('role')
        element.setAttribute('aria-hidden', 'true')
        element.tabIndex = -1
        return marker
      })
    return () => markers.forEach((marker) => marker.remove())
  }, [map, lib, items, surface, onSurface, edge])
}
