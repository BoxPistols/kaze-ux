import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { MapColumnItem } from '@/components/map/mapColumns'
import { columnHeight } from '@/components/map/mapColumns'
import { DsLocaleProvider } from '@/locale/DsLocaleProvider'
import { EN_MESSAGES, JA_MESSAGES } from '@/locale/messages'
import { mapCamera, mapGroundOf } from '@/themes/mapTokens'
import { spatialCamera } from '@/themes/spatialTokens'

import {
  fakeMaps,
  mapConstructor,
  resetFakeMapLibre,
  stubWebGL,
} from '../../map/__tests__/fakeMapLibre'

const { media } = vi.hoisted(() => ({ media: { reduced: false } }))

vi.mock('maplibre-gl', async () => {
  const { fakeMapLibreModule } =
    await import('../../map/__tests__/fakeMapLibre')
  return fakeMapLibreModule
})
vi.mock('maplibre-gl/dist/maplibre-gl.css', () => ({}))
vi.mock('@/hooks/useReducedMotion', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('@/hooks/useReducedMotion')>()
  return { ...actual, useReducedMotion: () => media.reduced }
})

import { Map3D } from '../index'

const ja = JA_MESSAGES.spatial

/** 地図ができるまで待つ（maplibre-gl は動的 import） */
const waitForMap = async () => {
  await waitFor(() => expect(mapConstructor).toHaveBeenCalledTimes(1))
  return fakeMaps[0]
}

const columns: MapColumnItem[] = [
  {
    id: 'tokyo',
    label: '東京',
    value: 12,
    unit: '件',
    position: [139.7, 35.6],
  },
  { id: 'osaka', label: '大阪', value: 4, unit: '件', position: [135.5, 34.7] },
]

describe('Map3D', () => {
  beforeEach(() => {
    resetFakeMapLibre()
    media.reduced = false
    stubWebGL(true)
    window.localStorage.clear()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('視点を省くと、平面（真上）で作る。maxPitch 60、キー操作は DS が持つ', async () => {
    render(<Map3D />)
    await waitForMap()

    expect(mapConstructor.mock.calls[0]?.[0]).toMatchObject({
      ...mapCamera.flat,
      maxPitch: spatialCamera.pitch.max,
      keyboard: false,
      cooperativeGestures: true,
    })
    // 立体は使う人が選ぶ
    expect(
      screen
        .getByRole('button', { name: ja.viewMode.spatial })
        ?.getAttribute('aria-pressed')
    ).toBe('false')
  })

  it('渡した視点で作る（以前は固定値で上書きしていた）。切り替えは出さない', async () => {
    render(<Map3D pitch={30} bearing={10} />)
    await waitForMap()

    expect(mapConstructor.mock.calls[0]?.[0]).toMatchObject({
      pitch: 30,
      bearing: 10,
    })
    expect(
      screen.queryByRole('button', { name: ja.viewMode.spatial })
    ).not.toBeInTheDocument()
  })

  it('視点を変えても地図は作り直さず、カメラだけ動かす', async () => {
    const { rerender } = render(<Map3D pitch={30} bearing={10} />)
    const map = await waitForMap()
    map.easeTo.mockClear()

    rerender(<Map3D pitch={50} bearing={-20} />)

    expect(mapConstructor).toHaveBeenCalledTimes(1)
    expect(map.remove).not.toHaveBeenCalled()
    expect(map.easeTo).toHaveBeenCalledWith(
      expect.objectContaining({ pitch: 50, bearing: -20 }),
      { kazeReason: 'program' }
    )
  })

  it('「動きを減らす」が有効になったら、進行中の移動を止め、視点は戻さない', async () => {
    const { rerender } = render(<Map3D pitch={30} bearing={10} />)
    const map = await waitForMap()
    map.easeTo.mockClear()
    map.jumpTo.mockClear()

    media.reduced = true
    rerender(<Map3D pitch={30} bearing={10} />)

    expect(map.stop).toHaveBeenCalledTimes(1)
    expect(map.easeTo).not.toHaveBeenCalled()
    expect(map.jumpTo).not.toHaveBeenCalled()
  })

  it('「立体」を選ぶと tilted へ動き、「平面」で真上へ戻る', async () => {
    render(<Map3D />)
    const map = await waitForMap()

    fireEvent.click(screen.getByRole('button', { name: ja.viewMode.spatial }))
    expect(map.easeTo).toHaveBeenLastCalledWith(
      expect.objectContaining(mapCamera.tilted),
      { kazeReason: 'preset' }
    )
    expect(map.pitch).toBe(mapCamera.tilted.pitch)

    fireEvent.click(screen.getByRole('button', { name: ja.viewMode.flat }))
    expect(map.pitch).toBe(0)
    expect(map.bearing).toBe(0)
  })

  it('動きを減らす設定では、切り替えは jumpTo（移動を省く）', async () => {
    media.reduced = true
    render(<Map3D />)
    const map = await waitForMap()

    fireEvent.click(screen.getByRole('button', { name: ja.viewMode.spatial }))
    expect(map.easeTo).not.toHaveBeenCalled()
    expect(map.jumpTo).toHaveBeenLastCalledWith(
      expect.objectContaining(mapCamera.tilted),
      { kazeReason: 'preset' }
    )
  })

  it('viewId を渡すと、選んだ表示を保存する', async () => {
    const { unmount } = render(<Map3D viewId='test-map' />)
    await waitForMap()
    fireEvent.click(screen.getByRole('button', { name: ja.viewMode.spatial }))
    unmount()
    resetFakeMapLibre()

    render(<Map3D viewId='test-map' />)
    await waitForMap()
    expect(mapConstructor.mock.calls[0]?.[0]).toMatchObject(mapCamera.tilted)
  })

  it('柱: 平面では高さ 0、立体で立ち上がる。数値は名札と表に出す', async () => {
    media.reduced = true
    render(<Map3D columns={columns} label='拠点の在庫' />)
    const map = await waitForMap()

    const source = map.sources.get('kaze-columns')
    expect(source).toBeDefined()
    const lastHeights = () => {
      const data = source?.setData.mock.lastCall?.[0] as {
        features: { properties: { height: number } }[]
      }
      return data.features.map((f) => f.properties.height)
    }
    expect(lastHeights()).toEqual([0, 0])

    fireEvent.click(screen.getByRole('button', { name: ja.viewMode.spatial }))
    expect(lastHeights()[0]).toBeGreaterThanOrEqual(columnHeight(4) as number)

    // 名札（読み上げない）
    const label = document.querySelector('[data-column-id="tokyo"]')
    expect(label?.textContent).toContain('東京 12件')
    expect(label?.getAttribute('aria-hidden')).toBe('true')
    expect(label?.hasAttribute('aria-label')).toBe(false)
    // 表（DOM の等価物）
    const table = screen.getByRole('table', {
      name: ja.table.caption('拠点の在庫'),
    })
    expect(table?.textContent).toContain('12件')
    expect(table?.textContent).toContain('4件')
  })

  it('NavigationControl の代わりに ViewControls を出す', async () => {
    render(<Map3D columns={columns} />)
    const map = await waitForMap()
    await waitFor(() =>
      expect(
        (
          screen.getByRole('button', {
            name: ja.controls.zoomIn,
          }) as HTMLButtonElement
        ).disabled
      ).toBe(false)
    )

    fireEvent.click(screen.getByRole('button', { name: ja.controls.zoomIn }))
    expect(map.zoom).toBe(10)
    fireEvent.click(screen.getByRole('button', { name: ja.controls.fitAll }))
    expect(map.fitBounds).toHaveBeenCalled()
    expect(
      screen.getByRole('button', { name: ja.controls.north })
    ).toBeInTheDocument()
  })

  it('操作領域は Tab で 1 回だけ止まる（MapLibre の canvas は外す）', async () => {
    render(<Map3D />)
    const map = await waitForMap()
    expect(map.canvas?.getAttribute('tabindex')).toBe('-1')
    const viewport = screen.getByRole('group', { name: ja.roleDescription.map })
    expect(viewport?.getAttribute('tabindex')).toBe('0')
    expect(viewport?.getAttribute('aria-roledescription')).toBe(
      ja.roleDescription.map
    )
  })

  it('地と起伏の陰の色は mapGroundOf から（直値を持たない）', async () => {
    render(<Map3D terrain />)
    const map = await waitForMap()
    const style = map.options.style as {
      layers: { id: string; paint?: Record<string, string> }[]
      terrain?: unknown
    }
    const { ground, hillshadeShadow } = mapGroundOf('light')
    expect(style.layers.find((l) => l.id === 'ground')?.paint).toEqual({
      'background-color': ground,
    })
    expect(style.layers.find((l) => l.id === 'hills')?.paint).toEqual({
      'hillshade-shadow-color': hillshadeShadow,
    })
    expect(style.terrain).toBeDefined()
  })

  it('起伏は既定で描かない', async () => {
    render(<Map3D />)
    const map = await waitForMap()
    const style = map.options.style as { layers: { id: string }[] }
    expect(style.layers.some((l) => l.id === 'hills')).toBe(false)
  })

  it('WebGL が無いときは地図を作らず、MapFallback と表を出す', async () => {
    stubWebGL(false)
    render(<Map3D columns={columns} />)

    const fallback = document.querySelector('[data-map-fallback]')
    expect(fallback?.getAttribute('data-map-fallback')).toBe('unsupported')
    expect(fallback?.querySelector('[role="status"]').textContent).toContain(
      ja.status.unsupported
    )
    expect(screen.getByRole('table')?.textContent).toContain('東京')
    await new Promise((r) => setTimeout(r, 0))
    expect(mapConstructor).not.toHaveBeenCalled()
  })

  it('座標の表示は messages から（日英）', async () => {
    const { unmount } = render(<Map3D latitude={35} longitude={139} zoom={9} />)
    await waitForMap()
    expect(
      screen.getByText(
        JA_MESSAGES.map.coords({
          lng: 139,
          lat: 35,
          zoom: 9,
          pitch: 0,
          bearing: 0,
        })
      )
    ).toBeInTheDocument()
    unmount()
    resetFakeMapLibre()

    render(
      <DsLocaleProvider locale='en'>
        <Map3D latitude={35} longitude={139} zoom={9} />
      </DsLocaleProvider>
    )
    const map = await waitForMap()
    expect(
      screen.getByText(
        EN_MESSAGES.map.coords({
          lng: 139,
          lat: 35,
          zoom: 9,
          pitch: 0,
          bearing: 0,
        })
      )
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: EN_MESSAGES.spatial.viewMode.spatial })
    ).toBeInTheDocument()
    // 協調ジェスチャーの文言も messages から
    expect(map.options.locale).toEqual({
      'CooperativeGesturesHandler.WindowsHelpText':
        EN_MESSAGES.map.cooperative.windows,
      'CooperativeGesturesHandler.MacHelpText': EN_MESSAGES.map.cooperative.mac,
      'CooperativeGesturesHandler.MobileHelpText':
        EN_MESSAGES.map.cooperative.mobile,
    })
  })

  it('embedded={false} では協調ジェスチャーを外す', async () => {
    render(<Map3D embedded={false} />)
    await waitForMap()
    expect(mapConstructor.mock.calls[0]?.[0]).toMatchObject({
      cooperativeGestures: false,
    })
  })
})
