import { afterEach, describe, expect, it, vi } from 'vitest'

import { mapMarker } from '@/themes/mapTokens'

import {
  VEHICLE_LABEL_BOX,
  createPlaceMarker,
  createVehicleMarker,
} from '../mapMarkers'

import type { MapMarkerPalette, VehicleMarkerState } from '../mapMarkers'

const palette: MapMarkerPalette = {
  surface: '#111111',
  onSurface: '#ffffff',
  edge: '#222222',
  divider: '#333333',
  shadow: '#444444',
  alert: '#ff0000',
  alertSurface: '#330000',
  focus: '#0000ff',
}

const state = (over: Partial<VehicleMarkerState> = {}): VehicleMarkerState => ({
  color: '#00ff00',
  selected: false,
  alert: false,
  heading: null,
  ...over,
})

const vehicle = (over: Partial<VehicleMarkerState> = {}) => {
  const onActivate = vi.fn()
  const marker = createVehicleMarker({
    label: '佐藤',
    ariaLabel: '佐藤 健の車両',
    iconPath: 'M0 0h24v24H0z',
    palette,
    state: state(over),
    onActivate,
  })
  return { ...marker, onActivate }
}

const part = (el: HTMLElement, name: string) =>
  el.querySelector(`.kaze-map-marker-${name}`) as HTMLElement

afterEach(() => {
  document.head.innerHTML = ''
})

describe('createPlaceMarker', () => {
  it('名前と読み上げ名を持ち、数は空なら隠す', () => {
    const { element, setCount } = createPlaceMarker({
      label: '東京',
      color: '#ff8800',
      ariaLabel: '東京センター（基幹）',
      palette,
    })
    expect(element.textContent).toContain('東京')
    expect(element.getAttribute('role')).toBe('button')
    expect(element.getAttribute('aria-label')).toBe('東京センター（基幹）')

    // 見た目の名札は細いまま、押せる領域だけ 44px を保つ
    expect(element.style.minHeight).toBe(`${mapMarker.size}px`)
    expect(element.style.minWidth).toBe(`${mapMarker.size}px`)
    const pill = element.firstElementChild as HTMLElement
    expect(pill.style.height).toBe(`${mapMarker.placeHeight}px`)

    const count = pill.lastElementChild as HTMLElement
    expect(count.style.display).toBe('none')
    setCount('3件')
    expect(count.textContent).toBe('3件')
    expect(count.style.display).toBe('inline')
    setCount('')
    expect(count.style.display).toBe('none')
  })

  it('畳むと点だけになり、開くと名前と数が戻る', () => {
    const { element, setCount, setCompact } = createPlaceMarker({
      label: '東京',
      color: '#ff8800',
      ariaLabel: '東京センター',
      palette,
    })
    setCount('3件')
    const pill = element.firstElementChild as HTMLElement
    const [, name, count] = Array.from(pill.children) as HTMLElement[]

    setCompact(true)
    expect(name.style.display).toBe('none')
    expect(count.style.display).toBe('none')
    // 畳んでも押せる領域と読み上げ名は変わらない
    expect(element.style.minHeight).toBe(`${mapMarker.size}px`)
    expect(element.getAttribute('aria-label')).toBe('東京センター')

    // 畳んでいる間に数が変わっても、畳んだままにする
    setCount('4件')
    expect(count.style.display).toBe('none')

    setCompact(false)
    expect(name.style.display).toBe('inline')
    expect(count.style.display).toBe('inline')
    expect(count.textContent).toBe('4件')
  })

  it('Tab で届き、渡した動きを Enter / Space でも起こす', () => {
    const onActivate = vi.fn()
    const { element } = createPlaceMarker({
      label: '東京',
      color: '#ff8800',
      ariaLabel: '東京',
      palette,
      onActivate,
    })
    expect(element.tabIndex).toBe(0)
    element.click()
    element.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })
    )
    element.dispatchEvent(
      new KeyboardEvent('keydown', { key: ' ', bubbles: true })
    )
    expect(onActivate).toHaveBeenCalledTimes(3)
  })

  it('動きを渡さなければクリックを止めない（popup の開閉を MapLibre に任せる）', () => {
    const { element } = createPlaceMarker({
      label: '東京',
      color: '#ff8800',
      ariaLabel: '東京',
      palette,
    })
    const outer = vi.fn()
    const host = document.createElement('div')
    host.addEventListener('click', outer)
    host.appendChild(element)
    element.click()
    expect(element.tabIndex).toBe(0)
    expect(outer).toHaveBeenCalledTimes(1)
  })
})

describe('createVehicleMarker', () => {
  it('名前の札は行の高さを明示し、判定用の高さと描画を揃える', () => {
    const { element } = vehicle()
    const line = parseInt(part(element, 'label').style.lineHeight, 10)
    // 上下の余白（1px）と縁（1px）を足したものが判定用の高さ
    expect(line + 4).toBe(VEHICLE_LABEL_BOX.height)
  })

  it('名前を隠しても、読み上げ名は残る', () => {
    const { element, setCompact } = vehicle()
    const label = part(element, 'label')
    setCompact(true)
    expect(label.style.visibility).toBe('hidden')
    expect(element.getAttribute('aria-label')).toBe('佐藤 健の車両')
    setCompact(false)
    expect(label.style.visibility).toBe('visible')
  })

  it('押せる大きさを保ち、キーボードで届く', () => {
    const { element } = vehicle()
    expect(element.style.width).toBe(`${mapMarker.size}px`)
    expect(element.style.height).toBe(`${mapMarker.size}px`)
    expect(element.tabIndex).toBe(0)
    expect(element.getAttribute('role')).toBe('button')
    expect(element.getAttribute('aria-label')).toBe('佐藤 健の車両')
  })

  it('作った時点で状態が反映されている', () => {
    const { element } = vehicle({ alert: true, heading: 90, selected: true })
    expect(part(element, 'pulse').style.display).toBe('block')
    expect(part(element, 'heading').style.display).toBe('block')
    expect(part(element, 'heading').style.transform).toBe('rotate(90deg)')
    expect(part(element, 'ring').getAttribute('fill')).toBe(
      palette.alertSurface
    )
    expect(element.getAttribute('aria-pressed')).toBe('true')
  })

  it('地図に置いたあとで読み上げ名を付け直せる', () => {
    const { element, restoreLabel } = vehicle()
    // MapLibre が addTo で上書きする状況
    element.setAttribute('aria-label', 'Map marker')
    restoreLabel()
    expect(element.getAttribute('aria-label')).toBe('佐藤 健の車両')
  })

  it('選択は色ではなく輪の太さで示す', () => {
    const { element, update } = vehicle()
    const ring = part(element, 'ring')
    expect(ring.getAttribute('stroke-width')).toBe(
      String(mapMarker.stroke.normal)
    )
    update(state({ selected: true }))
    expect(ring.getAttribute('stroke-width')).toBe(
      String(mapMarker.stroke.selected)
    )
    expect(ring.getAttribute('stroke')).toBe('#00ff00')
  })

  it('止まったら矢じりを隠し、異常が消えたら輪を止める', () => {
    const { element, update } = vehicle({ alert: true, heading: 10 })
    update(state())
    expect(part(element, 'heading').style.display).toBe('none')
    expect(part(element, 'pulse').style.display).toBe('none')
    expect(part(element, 'ring').getAttribute('fill')).toBe(palette.surface)
  })

  it('クリックと Enter / Space で同じ動きをし、地図へは伝えない', () => {
    const { element, onActivate } = vehicle()
    const outer = vi.fn()
    const host = document.createElement('div')
    host.addEventListener('click', outer)
    host.appendChild(element)

    element.click()
    element.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })
    )
    element.dispatchEvent(
      new KeyboardEvent('keydown', { key: ' ', bubbles: true })
    )
    element.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'a', bubbles: true })
    )
    expect(onActivate).toHaveBeenCalledTimes(3)
    expect(outer).not.toHaveBeenCalled()
  })

  it('名前は HTML として解釈しない', () => {
    const marker = createVehicleMarker({
      label: '<img src=x>',
      ariaLabel: 'x',
      iconPath: 'M0 0',
      palette,
      state: state(),
      onActivate: () => {},
    })
    expect(marker.element.querySelector('img')).toBeNull()
    expect(part(marker.element, 'label').textContent).toBe('<img src=x>')
  })

  it('受けた色は HTML として解釈しない', () => {
    const marker = createVehicleMarker({
      label: 'x',
      ariaLabel: 'x',
      iconPath: 'M0 0',
      palette: {
        ...palette,
        alert: 'red" onmouseover="alert(1)',
        shadow: 'red);"><img src=x>',
      },
      state: state(),
      onActivate: () => {},
    })
    expect(marker.element.querySelector('img')).toBeNull()
    expect(marker.element.querySelector('[onmouseover]')).toBeNull()
  })

  it('共通の CSS は 1 度だけ入れ、動きを減らす設定に対応する', () => {
    vehicle()
    vehicle()
    const styles = document.querySelectorAll('#kaze-map-marker-style')
    expect(styles).toHaveLength(1)
    expect(styles[0].textContent).toContain('prefers-reduced-motion: reduce')
  })
})

describe('createVehicleMarker の動きを減らす設定', () => {
  const make = (reducedMotion?: boolean) =>
    createVehicleMarker({
      label: '佐藤',
      ariaLabel: '佐藤 健の車両',
      iconPath: 'M0 0h24v24H0z',
      palette,
      state: state({ alert: true, heading: 90 }),
      onActivate: () => {},
      reducedMotion,
    })

  it('useReducedMotion() の値を属性で受け、CSS で輪の広がりと矢じりの回転を止める', () => {
    const marker = make(true)
    expect(marker.element.getAttribute('data-reduced-motion')).toBe('true')
    const css = document.getElementById('kaze-map-marker-style')?.textContent
    expect(css).toContain("[data-reduced-motion='true'] .kaze-map-marker-pulse")
    expect(css).toContain(
      "[data-reduced-motion='true'] .kaze-map-marker-heading"
    )
  })

  it('setReducedMotion で後から切り替えられる。省略時は OS の設定', () => {
    const marker = make()
    // jsdom の matchMedia は「減らさない」
    expect(marker.element.getAttribute('data-reduced-motion')).toBe('false')
    marker.setReducedMotion(true)
    expect(marker.element.getAttribute('data-reduced-motion')).toBe('true')
  })
})
