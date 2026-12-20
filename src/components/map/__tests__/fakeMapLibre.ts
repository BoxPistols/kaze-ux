/**
 * テスト用の MapLibre の代わり（jsdom には WebGL が無いので本物は動かない）。
 *
 * 視点の状態を持ち、jumpTo / easeTo / panBy / fitBounds で動かして
 * move と moveend を出す。eventData（kazeReason）も moveend に載せる。
 */
import { vi } from 'vitest'

type Listener = (e: Record<string, unknown>) => void

interface CameraLike {
  center?: [number, number]
  zoom?: number
  pitch?: number
  bearing?: number
}

export interface FakeMapOptions extends CameraLike {
  container: HTMLElement
  [key: string]: unknown
}

/** 作られた地図（新しい順ではなく作った順） */
export const fakeMaps: FakeMap[] = []
/** 作られた名札 */
export const fakeMarkers: FakeMarker[] = []
/** new Map(options) の呼び出し */
export const mapConstructor = vi.fn<(options: FakeMapOptions) => void>()

export class FakeMap {
  options: FakeMapOptions
  center: [number, number]
  zoom: number
  pitch: number
  bearing: number
  listeners = new Map<string, Set<Listener>>()
  layers = new Set<string>()
  sources = new Map<string, { setData: ReturnType<typeof vi.fn> }>()
  canvas = document.createElement('canvas')
  touchZoomRotate = { disableRotation: vi.fn() }

  constructor(options: FakeMapOptions) {
    this.options = options
    this.center = options.center ?? [0, 0]
    this.zoom = options.zoom ?? 0
    this.pitch = options.pitch ?? 0
    this.bearing = options.bearing ?? 0
    this.canvas.setAttribute('tabindex', '0')
    options.container.appendChild(this.canvas)
    fakeMaps.push(this)
    mapConstructor(options)
  }

  private apply = (o: CameraLike, eventData: Record<string, unknown> = {}) => {
    if (o.center) this.center = [o.center[0], o.center[1]]
    if (o.zoom !== undefined) this.zoom = o.zoom
    if (o.pitch !== undefined) this.pitch = o.pitch
    if (o.bearing !== undefined) this.bearing = o.bearing
    this.emit('move', eventData)
    this.emit('moveend', eventData)
    return this
  }

  getCenter = () => ({ lng: this.center[0], lat: this.center[1] })
  getZoom = () => this.zoom
  getPitch = () => this.pitch
  getBearing = () => this.bearing
  getCanvas = () => this.canvas
  jumpTo = vi.fn((o: CameraLike, e?: Record<string, unknown>) =>
    this.apply(o, e)
  )
  easeTo = vi.fn((o: CameraLike, e?: Record<string, unknown>) =>
    this.apply(o, e)
  )
  panBy = vi.fn(
    (offset: [number, number], _o?: unknown, e?: Record<string, unknown>) =>
      this.apply(
        {
          center: [this.center[0] + offset[0], this.center[1] + offset[1]],
        },
        e
      )
  )
  fitBounds = vi.fn(
    (
      bounds: [[number, number], [number, number]],
      _o?: unknown,
      e?: Record<string, unknown>
    ) =>
      this.apply(
        {
          center: [
            (bounds[0][0] + bounds[1][0]) / 2,
            (bounds[0][1] + bounds[1][1]) / 2,
          ],
        },
        e
      )
  )
  stop = vi.fn()
  remove = vi.fn()
  isStyleLoaded = () => true
  getLayer = (id: string) => (this.layers.has(id) ? { id } : undefined)
  addLayer = vi.fn((layer: { id: string }) => {
    this.layers.add(layer.id)
  })
  addSource = vi.fn((id: string) => {
    this.sources.set(id, { setData: vi.fn() })
  })
  getSource = (id: string) => this.sources.get(id)
  setPaintProperty = vi.fn()

  on = (type: string, listener: Listener) => {
    const set = this.listeners.get(type) ?? new Set<Listener>()
    set.add(listener)
    this.listeners.set(type, set)
    return this
  }
  once = (type: string, listener: Listener) => this.on(type, listener)
  off = (type: string, listener: Listener) => {
    this.listeners.get(type)?.delete(listener)
    return this
  }
  emit = (type: string, e: Record<string, unknown> = {}) => {
    this.listeners.get(type)?.forEach((listener) => listener(e))
  }
}

export class FakeMarker {
  element: HTMLElement
  lngLat: [number, number] = [0, 0]
  remove = vi.fn(() => {
    this.element.remove()
    return this
  })

  constructor({ element }: { element: HTMLElement }) {
    this.element = element
    // MapLibre が付ける名前（useMapColumns が外す）
    element.setAttribute('aria-label', 'Map marker')
    fakeMarkers.push(this)
  }

  setLngLat = (lngLat: [number, number]) => {
    this.lngLat = lngLat
    return this
  }

  addTo = (map: FakeMap) => {
    map.options.container.appendChild(this.element)
    return this
  }
}

/** vi.mock('maplibre-gl', ...) に渡す中身 */
export const fakeMapLibreModule = {
  default: { Map: FakeMap, Marker: FakeMarker },
}

/** 作った地図・名札・呼び出しを忘れる */
export const resetFakeMapLibre = () => {
  fakeMaps.length = 0
  fakeMarkers.length = 0
  mapConstructor.mockClear()
}

/** WebGL の API を有る・無いにする（jsdom には無い） */
export const stubWebGL = (available: boolean) => {
  vi.stubGlobal(
    'WebGLRenderingContext',
    available ? function WebGLRenderingContext() {} : undefined
  )
}
