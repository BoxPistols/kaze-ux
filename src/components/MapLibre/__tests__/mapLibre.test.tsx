import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { DsLocaleProvider } from '@/locale/DsLocaleProvider'
import { EN_MESSAGES, JA_MESSAGES } from '@/locale/messages'

import {
  fakeMaps,
  mapConstructor,
  resetFakeMapLibre,
  stubWebGL,
} from '../../map/__tests__/fakeMapLibre'

vi.mock('maplibre-gl', async () => {
  const { fakeMapLibreModule } =
    await import('../../map/__tests__/fakeMapLibre')
  return fakeMapLibreModule
})
vi.mock('maplibre-gl/dist/maplibre-gl.css', () => ({}))

import { MapLibre } from '../index'

const ja = JA_MESSAGES.spatial

const waitForMap = async () => {
  await waitFor(() => expect(mapConstructor).toHaveBeenCalledTimes(1))
  return fakeMaps[0]
}

describe('MapLibre', () => {
  beforeEach(() => {
    resetFakeMapLibre()
    stubWebGL(true)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('平面だけの地図として作る（傾きと回転は無し、キー操作は DS が持つ）', async () => {
    render(<MapLibre latitude={35} longitude={139} zoom={6} />)
    const map = await waitForMap()

    expect(mapConstructor.mock.calls[0]?.[0]).toMatchObject({
      center: [139, 35],
      zoom: 6,
      pitch: 0,
      bearing: 0,
      maxPitch: 0,
      keyboard: false,
      dragRotate: false,
      cooperativeGestures: true,
    })
    expect(map.touchZoomRotate.disableRotation).toHaveBeenCalled()
  })

  it('ViewControls は拡大・縮小と元に戻すだけ（傾き・回転・方位磁針は出さない）', async () => {
    render(<MapLibre zoom={6} />)
    const map = await waitForMap()
    const zoomIn = await screen.findByRole('button', {
      name: ja.controls.zoomIn,
    })
    await waitFor(() =>
      expect((zoomIn as HTMLButtonElement).disabled).toBe(false)
    )

    fireEvent.click(zoomIn)
    expect(map.zoom).toBe(7)
    for (const name of [
      ja.controls.tiltUp,
      ja.controls.tiltDown,
      ja.controls.rotateLeft,
      ja.controls.north,
    ]) {
      expect(screen.queryByRole('button', { name })).not.toBeInTheDocument()
    }
    fireEvent.click(screen.getByRole('button', { name: ja.controls.reset }))
    expect(map.zoom).toBe(6)
  })

  it('props の視点が変わったら、作り直さずにカメラだけ動かす', async () => {
    const { rerender } = render(<MapLibre zoom={6} />)
    const map = await waitForMap()
    rerender(<MapLibre zoom={8} />)
    expect(mapConstructor).toHaveBeenCalledTimes(1)
    expect(map.zoom).toBe(8)
  })

  it('座標の表示と協調ジェスチャーの文言は messages から（日英）', async () => {
    const { unmount } = render(
      <MapLibre latitude={35} longitude={139} zoom={6} />
    )
    let map = await waitForMap()
    expect(
      screen.getByText(
        JA_MESSAGES.map.coords({
          lng: 139,
          lat: 35,
          zoom: 6,
          pitch: 0,
          bearing: 0,
        })
      )
    ).toBeInTheDocument()
    expect(map.options.locale).toMatchObject({
      'CooperativeGesturesHandler.WindowsHelpText':
        JA_MESSAGES.map.cooperative.windows,
    })
    unmount()
    resetFakeMapLibre()

    render(
      <DsLocaleProvider locale='en'>
        <MapLibre latitude={35} longitude={139} zoom={6} />
      </DsLocaleProvider>
    )
    map = await waitForMap()
    expect(
      screen.getByText(
        EN_MESSAGES.map.coords({
          lng: 139,
          lat: 35,
          zoom: 6,
          pitch: 0,
          bearing: 0,
        })
      )
    ).toBeInTheDocument()
    expect(map.options.locale).toMatchObject({
      'CooperativeGesturesHandler.MacHelpText': EN_MESSAGES.map.cooperative.mac,
    })
    expect(
      screen.getByRole('toolbar', { name: EN_MESSAGES.spatial.controls.label })
    ).toBeInTheDocument()
  })

  it('WebGL が無いときは地図を作らず、MapFallback を出す', async () => {
    stubWebGL(false)
    render(<MapLibre />)
    const fallback = document.querySelector('[data-map-fallback]')
    expect(fallback?.getAttribute('data-map-fallback')).toBe('unsupported')
    expect(fallback?.textContent).toContain(ja.status.unsupported)
    await new Promise((r) => setTimeout(r, 0))
    expect(mapConstructor).not.toHaveBeenCalled()
  })

  it('外したら地図を片付ける', async () => {
    const { unmount } = render(<MapLibre />)
    const map = await waitForMap()
    unmount()
    expect(map.remove).toHaveBeenCalledTimes(1)
  })
})
