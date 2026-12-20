import { act, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { spatialMotion } from '@/themes/spatialTokens'

import { columnHeight, type MapColumnItem } from '../mapColumns'
import { useMapColumns } from '../useMapColumns'

import { FakeMap, FakeMarker, resetFakeMapLibre } from './fakeMapLibre'

import type { MapLibreModule } from '../useKazeMap'
import type * as MapLibre from 'maplibre-gl'

const items: MapColumnItem[] = [
  { id: 'a', label: 'A', value: 2, unit: '件', position: [139, 35] },
]
const palette = { surface: 'paper', onSurface: 'text', edge: 'divider' }

const Harness = ({
  map,
  raised,
  reducedMotion = false,
}: {
  map: FakeMap
  raised: boolean
  reducedMotion?: boolean
}) => {
  useMapColumns({
    map: map as unknown as MapLibre.Map,
    lib: { Marker: FakeMarker } as unknown as MapLibreModule,
    items,
    raised,
    reducedMotion,
    color: 'primary',
    labelPalette: palette,
  })
  return null
}

let frames: FrameRequestCallback[] = []
let now = 0

const heightOf = (map: FakeMap) => {
  const data = map.sources.get('kaze-columns')?.setData.mock.lastCall?.[0] as {
    features: { properties: { height: number } }[]
  }
  return data.features[0].properties.height
}

const runFrame = (t: number) => {
  now = t
  const pending = frames
  frames = []
  act(() => pending.forEach((cb) => cb(t)))
}

describe('useMapColumns', () => {
  beforeEach(() => {
    resetFakeMapLibre()
    frames = []
    now = 0
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
      frames.push(cb)
      return frames.length
    })
    vi.stubGlobal('cancelAnimationFrame', () => {})
    vi.spyOn(performance, 'now').mockImplementation(() => now)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('タイルの読み込み中（isStyleLoaded が偽）でも、style が使えれば層を足す', () => {
    const map = new FakeMap({ container: document.createElement('div') })
    map.isStyleLoaded = () => false
    render(<Harness map={map} raised={false} />)
    // style.load はもう過ぎている（来ない）が、層は足されている
    expect(map.addLayer).toHaveBeenCalledTimes(1)
  })

  it('style がまだなら style.load / idle で試し直す', () => {
    const map = new FakeMap({ container: document.createElement('div') })
    map.isStyleLoaded = () => false
    let styleReady = false
    const addLayer = map.addLayer.getMockImplementation()
    map.addLayer.mockImplementation((layer: { id: string }) => {
      if (!styleReady) throw new Error('Style is not done loading.')
      addLayer?.(layer)
    })
    render(<Harness map={map} raised={false} />)
    expect(map.getLayer('kaze-columns')).toBeUndefined()
    styleReady = true
    act(() => map.emit('idle'))
    expect(map.getLayer('kaze-columns')).toBeDefined()
  })

  it('立体にすると rise の時間で立ち上がる', () => {
    const map = new FakeMap({ container: document.createElement('div') })
    const { rerender } = render(<Harness map={map} raised={false} />)
    expect(map.addLayer).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'kaze-columns', type: 'fill-extrusion' })
    )
    expect(heightOf(map)).toBe(0)

    rerender(<Harness map={map} raised />)
    runFrame(spatialMotion.rise / 2)
    const mid = heightOf(map)
    expect(mid).toBeGreaterThan(0)
    expect(mid).toBeLessThan(columnHeight(2) as number)
    runFrame(spatialMotion.rise)
    expect(heightOf(map)).toBe(columnHeight(2))
  })

  it('動きを減らす設定では 0ms で結果へ切り替える', () => {
    const map = new FakeMap({ container: document.createElement('div') })
    const { rerender } = render(
      <Harness map={map} raised={false} reducedMotion />
    )
    rerender(<Harness map={map} raised reducedMotion />)
    expect(frames).toHaveLength(0)
    expect(heightOf(map)).toBe(columnHeight(2))
  })

  it('数値の名札を置き、外したら片付ける', () => {
    const container = document.createElement('div')
    const map = new FakeMap({ container })
    const { unmount } = render(<Harness map={map} raised={false} />)
    const label = container.querySelector('[data-column-id="a"]')
    expect(label?.textContent).toBe('A 2件')
    expect(label?.getAttribute('aria-hidden')).toBe('true')
    unmount()
    expect(container.querySelector('[data-column-id="a"]')).toBeNull()
  })
})
