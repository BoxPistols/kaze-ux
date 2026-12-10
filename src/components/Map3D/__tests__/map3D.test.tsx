import { render } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { mapCamera } from '@/themes/mapTokens'

const { MapMock, easeTo, remove, stop, media } = vi.hoisted(() => {
  const easeTo = vi.fn()
  const remove = vi.fn()
  const stop = vi.fn()
  const media = { reduced: false }
  const MapMock = vi.fn(() => ({
    addControl: vi.fn(),
    on: vi.fn(),
    dragRotate: { enable: vi.fn() },
    easeTo,
    remove,
    stop,
  }))
  return { MapMock, easeTo, remove, stop, media }
})

vi.mock('maplibre-gl', () => ({
  default: {
    Map: MapMock,
    NavigationControl: vi.fn(),
    TerrainControl: vi.fn(),
  },
}))
vi.mock('maplibre-gl/dist/maplibre-gl.css', () => ({}))
vi.mock('@mui/material/useMediaQuery', () => ({
  default: () => media.reduced,
}))
vi.mock('@/hooks/useTheme', () => ({
  hookUseTheme: () => ({ mode: 'light' }),
}))

import { Map3D } from '../index'

describe('Map3D', () => {
  beforeEach(() => {
    MapMock.mockClear()
    easeTo.mockClear()
    remove.mockClear()
    stop.mockClear()
    media.reduced = false
  })

  it('視点を省くと、地図トークンの立体表示で作る', () => {
    render(<Map3D />)

    expect(MapMock).toHaveBeenCalledTimes(1)
    expect(MapMock.mock.calls[0]?.[0]).toMatchObject(mapCamera.tilted)
  })

  it('渡した視点で作る（以前は固定値で上書きしていた）', () => {
    render(<Map3D pitch={30} bearing={10} />)

    expect(MapMock.mock.calls[0]?.[0]).toMatchObject({ pitch: 30, bearing: 10 })
  })

  it('視点を変えても地図は作り直さず、カメラだけ動かす', () => {
    const { rerender } = render(<Map3D pitch={30} bearing={10} />)
    easeTo.mockClear()

    rerender(<Map3D pitch={50} bearing={-20} />)

    expect(MapMock).toHaveBeenCalledTimes(1)
    expect(remove).not.toHaveBeenCalled()
    expect(easeTo).toHaveBeenCalledWith(
      expect.objectContaining({ pitch: 50, bearing: -20 })
    )
  })

  it('「動きを減らす」が有効になったら、進行中の移動を止め、視点は戻さない', () => {
    const { rerender } = render(<Map3D pitch={30} bearing={10} />)
    easeTo.mockClear()

    media.reduced = true
    rerender(<Map3D pitch={30} bearing={10} />)

    expect(stop).toHaveBeenCalledTimes(1)
    expect(easeTo).not.toHaveBeenCalled()
  })
})
