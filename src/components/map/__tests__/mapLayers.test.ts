import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  mapColumn,
  mapMotion,
  mapRoute,
  mapRouteDashFrames,
} from '@/themes/mapTokens'

import {
  addColumnLayer,
  addRouteLayers,
  routeLayerIds,
  startRouteFlow,
} from '../mapLayers'

import type maplibregl from 'maplibre-gl'

type Layer = { id: string; paint: Record<string, unknown> }

const createMap = () => {
  const layers: Layer[] = []
  const sources: string[] = []
  const map = {
    addSource: vi.fn((id: string) => sources.push(id)),
    addLayer: vi.fn((layer: Layer) => layers.push(layer)),
    getLayer: vi.fn((id: string) => layers.find((l) => l.id === id)),
    setPaintProperty: vi.fn(),
  }
  return { map: map as unknown as maplibregl.Map, mock: map, layers, sources }
}

describe('addRouteLayers', () => {
  it('下から「残り → にじみ → 済み」の順で足す（済んだ区間が手前に見える）', () => {
    const { map, layers, sources } = createMap()
    const ids = addRouteLayers(map)

    expect(sources).toEqual([ids.traveledSource, ids.remainingSource])
    expect(layers.map((l) => l.id)).toEqual([
      ids.remainingLine,
      ids.traveledGlow,
      ids.traveledLine,
    ])
  })

  it('太さと濃さは地図トークンに従う', () => {
    const { map, layers } = createMap()
    addRouteLayers(map)

    expect(layers[0]?.paint).toMatchObject({
      'line-width': mapRoute.remaining.width,
      'line-opacity': mapRoute.remaining.opacity,
    })
    expect(layers[2]?.paint).toMatchObject({
      'line-width': mapRoute.traveled.width,
      'line-opacity': mapRoute.traveled.opacity,
    })
  })

  it('prefix を変えると、別の組として足せる', () => {
    const { map, layers } = createMap()
    addRouteLayers(map, 'detour')

    expect(layers[0]?.id).toBe(routeLayerIds('detour').remainingLine)
    expect(layers[0]?.id).not.toBe(routeLayerIds().remainingLine)
  })
})

describe('startRouteFlow', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('1 コマずつ破線を進め、止めると進まなくなる', () => {
    const { map, mock } = createMap()
    const ids = addRouteLayers(map)
    const stop = startRouteFlow(map)

    vi.advanceTimersByTime(mapMotion.dashFrame * 2)
    expect(mock.setPaintProperty).toHaveBeenCalledTimes(2)
    expect(mock.setPaintProperty).toHaveBeenLastCalledWith(
      ids.remainingLine,
      'line-dasharray',
      mapRouteDashFrames[2]
    )

    stop()
    vi.advanceTimersByTime(mapMotion.dashFrame * 5)
    expect(mock.setPaintProperty).toHaveBeenCalledTimes(2)
  })

  it('層がまだ無い間は何もしない', () => {
    const { map, mock } = createMap()
    const stop = startRouteFlow(map)

    vi.advanceTimersByTime(mapMotion.dashFrame * 3)
    expect(mock.setPaintProperty).not.toHaveBeenCalled()
    stop()
  })
})

describe('addColumnLayer', () => {
  it('高さと色は地物から取り、濃さは地図トークンに従う', () => {
    const { map, layers } = createMap()
    const id = addColumnLayer(map, 'hub-columns')

    expect(id).toBe('hub-columns')
    expect(layers[0]?.paint).toMatchObject({
      'fill-extrusion-height': ['get', 'height'],
      'fill-extrusion-opacity': mapColumn.opacity,
    })
  })
})
