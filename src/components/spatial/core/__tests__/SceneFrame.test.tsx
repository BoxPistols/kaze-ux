import { act, fireEvent, render, screen } from '@testing-library/react'
import { useEffect } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { DsLocaleProvider } from '@/locale/DsLocaleProvider'
import { EN_MESSAGES, JA_MESSAGES } from '@/locale/messages'
import type { SpatialItem } from '@/types/spatial'

import { viewModeStorageKey } from '../hooks/useViewModePreference'
import { SceneFrame, type SceneRenderContext } from '../SceneFrame'
import { SpatialSettingsProvider } from '../SpatialSettingsProvider'
import { resetDefaultSpatialSettingsStore } from '../spatialSettings'

import { stubWebGL, unstubWebGL } from './webgl'

const ITEMS: SpatialItem[] = [
  { id: 'tokyo', label: '東京', value: 120, unit: '件', position: [0, 1] },
  { id: 'osaka', label: '大阪', value: 80, unit: '件', position: [1, 0] },
]

const ja = JA_MESSAGES.spatial

/** 描けたら onReady、壊れたら onLost を呼ぶ見せかけの runtime */
const FakeScene = ({
  ctx,
  lose = false,
  decline = false,
  onMount,
}: {
  ctx: SceneRenderContext
  lose?: boolean
  /** fps が落ちて段を下げ、WebGL で描かなくなった（SceneCanvas の onDeclined） */
  decline?: boolean
  onMount?: () => void
}) => {
  useEffect(() => {
    ctx.onReady()
  }, [ctx])
  useEffect(() => {
    onMount?.()
  }, [onMount])
  return (
    <div data-testid='fake-scene'>
      {lose && (
        <button type='button' onClick={ctx.onLost}>
          lose
        </button>
      )}
      {decline && (
        <button type='button' onClick={ctx.onDeclined}>
          decline
        </button>
      )}
    </div>
  )
}

/** IntersectionObserver を差し替え、画面内・外を手で切り替える */
const stubIntersection = () => {
  const callbacks: IntersectionObserverCallback[] = []
  class FakeObserver {
    constructor(cb: IntersectionObserverCallback) {
      callbacks.push(cb)
    }
    observe = () => {}
    disconnect = () => {}
    unobserve = () => {}
    takeRecords = () => []
  }
  vi.stubGlobal('IntersectionObserver', FakeObserver)
  return (isIntersecting: boolean) =>
    act(() => {
      for (const cb of callbacks)
        cb(
          [{ isIntersecting } as IntersectionObserverEntry],
          {} as IntersectionObserver
        )
    })
}

const renderData = (
  renderSpatial: (ctx: SceneRenderContext) => React.ReactNode = (ctx) => (
    <FakeScene ctx={ctx} />
  )
) =>
  render(
    <SceneFrame
      intent='data'
      encoding='compare'
      title='拠点別の件数'
      summary='東京が最も多い'
      items={ITEMS}
      viewId='test-frame'
      flat={<div data-testid='flat'>平面の図</div>}
      renderSpatial={renderSpatial}
    />
  )

const stateOf = (container: HTMLElement) =>
  container
    .querySelector('[data-scene-intent]')
    ?.getAttribute('data-scene-state')

afterEach(() => {
  unstubWebGL()
  vi.unstubAllGlobals()
  vi.useRealTimers()
  resetDefaultSpatialSettingsStore()
})

describe('SceneFrame（data）', () => {
  it('既定は平面で、要約と DOM の一覧を必ず出す', () => {
    const renderSpatial = vi.fn()
    const { container } = renderData(renderSpatial)
    expect(stateOf(container)).toBe('flat')
    expect(screen.getByTestId('flat')).toBeInTheDocument()
    expect(screen.getByText('東京が最も多い')).toBeInTheDocument()
    const table = screen.getByRole('table', {
      name: ja.table.caption('拠点別の件数'),
    })
    expect(table).toBeInTheDocument()
    expect(screen.getByRole('rowheader', { name: '東京' })).toBeInTheDocument()
    expect(
      screen
        .getByRole('button', { name: ja.viewMode.flat })
        .getAttribute('aria-pressed')
    ).toBe('true')
    expect(renderSpatial).not.toHaveBeenCalled()
  })

  it('WebGL が無いと「立体」は aria-disabled になり、理由を出して平面のまま', () => {
    const renderSpatial = vi.fn()
    const { container } = renderData(renderSpatial)
    const spatial = screen.getByRole('button', { name: ja.viewMode.spatial })
    expect(spatial.getAttribute('aria-disabled')).toBe('true')
    expect(screen.getByText(ja.status.unsupported)).toBeInTheDocument()
    fireEvent.click(spatial)
    expect(stateOf(container)).toBe('flat')
    expect(renderSpatial).not.toHaveBeenCalled()
  })

  it('立体を選ぶと保存し、描けたら ready になる', async () => {
    stubWebGL()
    const { container } = render(
      <SpatialSettingsProvider tierOverride='high' persist={false}>
        <SceneFrame
          intent='data'
          encoding='compare'
          title='拠点別の件数'
          summary='東京が最も多い'
          items={ITEMS}
          viewId='test-frame'
          flat={<div>平面の図</div>}
          renderSpatial={(ctx) => <FakeScene ctx={ctx} />}
        />
      </SpatialSettingsProvider>
    )
    fireEvent.click(screen.getByRole('button', { name: ja.viewMode.spatial }))
    expect(window.localStorage.getItem(viewModeStorageKey('test-frame'))).toBe(
      'spatial'
    )
    await screen.findByTestId('fake-scene')
    expect(stateOf(container)).toBe('ready')
    expect(
      container
        .querySelector('[data-scene-intent]')
        ?.getAttribute('data-scene-ready')
    ).toBe('true')
    expect(
      screen.getByRole('button', { name: ja.controls.expand })
    ).toBeInTheDocument()
  })

  it('runtime が失敗したら平面に戻し、理由と再表示を出す（ErrorBoundary）', async () => {
    stubWebGL()
    const Broken = () => {
      throw new Error('chunk load failed')
    }
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const { container } = render(
      <SpatialSettingsProvider tierOverride='high' persist={false}>
        <SceneFrame
          intent='data'
          encoding='compare'
          title='拠点別の件数'
          summary='要約'
          items={ITEMS}
          viewId='broken'
          flat={<div data-testid='flat'>平面</div>}
          renderSpatial={() => <Broken />}
        />
      </SpatialSettingsProvider>
    )
    fireEvent.click(screen.getByRole('button', { name: ja.viewMode.spatial }))
    await screen.findByRole('button', { name: ja.status.retry })
    expect(stateOf(container)).toBe('fallback')
    expect(screen.getByTestId('flat')).toBeInTheDocument()
    expect(screen.getByRole('status').textContent).toContain(ja.status.lost)
  })

  it('context を失ったら lost になり、再表示で読み込み直す', async () => {
    stubWebGL()
    const { container } = render(
      <SpatialSettingsProvider tierOverride='high' persist={false}>
        <SceneFrame
          intent='data'
          encoding='compare'
          title='拠点別の件数'
          summary='要約'
          items={ITEMS}
          viewId='lost'
          flat={<div>平面</div>}
          renderSpatial={(ctx) => <FakeScene ctx={ctx} lose />}
        />
      </SpatialSettingsProvider>
    )
    fireEvent.click(screen.getByRole('button', { name: ja.viewMode.spatial }))
    fireEvent.click(await screen.findByRole('button', { name: 'lose' }))
    expect(stateOf(container)).toBe('lost')
    fireEvent.click(screen.getByRole('button', { name: ja.status.retry }))
    await screen.findByTestId('fake-scene')
    expect(stateOf(container)).toBe('ready')
  })

  it('fps が落ちて WebGL で描かなくなったら、平面へ戻して理由を出す', async () => {
    stubWebGL()
    const { container } = render(
      <SpatialSettingsProvider tierOverride='high' persist={false}>
        <SceneFrame
          intent='data'
          encoding='compare'
          title='拠点別の件数'
          summary='要約'
          items={ITEMS}
          viewId='declined'
          flat={<div data-testid='flat'>平面</div>}
          renderSpatial={(ctx) => <FakeScene ctx={ctx} decline />}
        />
      </SpatialSettingsProvider>
    )
    fireEvent.click(screen.getByRole('button', { name: ja.viewMode.spatial }))
    fireEvent.click(await screen.findByRole('button', { name: 'decline' }))
    expect(stateOf(container)).toBe('fallback')
    expect(screen.queryByTestId('fake-scene')).not.toBeInTheDocument()
    // 平面の層が見えて、読み上げからも外れていない
    const flatLayer = container.querySelector('[data-scene-layer="flat"]')
    expect(flatLayer?.getAttribute('aria-hidden')).toBeNull()
    expect(screen.getByRole('status').textContent).toContain(ja.status.lowPower)
  })

  it('全画面の中で失われたら全画面を閉じ、再表示で勝手に開かない', async () => {
    stubWebGL()
    const { container } = render(
      <SpatialSettingsProvider tierOverride='high' persist={false}>
        <SceneFrame
          intent='data'
          encoding='compare'
          title='拠点別の件数'
          summary='要約'
          items={ITEMS}
          viewId='expanded-lost'
          flat={<div>平面</div>}
          renderSpatial={(ctx) => <FakeScene ctx={ctx} lose />}
        />
      </SpatialSettingsProvider>
    )
    fireEvent.click(screen.getByRole('button', { name: ja.viewMode.spatial }))
    await screen.findByTestId('fake-scene')
    const expand = screen.getByRole('button', { name: ja.controls.expand })
    fireEvent.click(expand)
    await screen.findByRole('dialog')
    // 全画面の間も「大きく開く」は外さない（閉じたらここへフォーカスを戻す）
    expect(expand.isConnected).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: 'lose' }))
    expect(stateOf(container)).toBe('lost')
    // 全画面が閉じると、ページの再表示ボタンに手が届く
    fireEvent.click(
      await screen.findByRole('button', { name: ja.status.retry })
    )
    await screen.findByTestId('fake-scene')
    expect(stateOf(container)).toBe('ready')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('auto（progress）: 立体を使えなくても理由を出さず、一覧は読むだけの表', async () => {
    vi.useFakeTimers()
    const renderSpatial = vi.fn(() => null)
    const { container } = render(
      <SceneFrame
        intent='data'
        encoding='progress'
        activation='auto'
        title='道のり'
        summary='半分まで来た'
        items={ITEMS}
        viewId='auto-off'
        flat={<div>平面</div>}
        renderSpatial={renderSpatial}
      />
    )
    await act(async () => {
      vi.advanceTimersByTime(5000)
    })
    expect(renderSpatial).not.toHaveBeenCalled()
    expect(stateOf(container)).toBe('fallback')
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
    const row = container.querySelector('tbody tr')
    expect(row?.getAttribute('tabindex')).toBeNull()
  })

  it('同時に生かす canvas は 2 つまで。3 つ目は理由を添えて平面で描く', async () => {
    stubWebGL()
    for (const id of ['v1', 'v2', 'v3']) {
      window.localStorage.setItem(viewModeStorageKey(id), 'spatial')
    }
    const { container } = render(
      <SpatialSettingsProvider tierOverride='high' persist={false}>
        {['v1', 'v2', 'v3'].map((id) => (
          <SceneFrame
            key={id}
            intent='data'
            encoding='compare'
            title={id}
            summary='要約'
            items={ITEMS}
            viewId={id}
            flat={<div>平面</div>}
            renderSpatial={(ctx) => <FakeScene ctx={ctx} />}
          />
        ))}
      </SpatialSettingsProvider>
    )
    await screen.findAllByTestId('fake-scene')
    const states = [...container.querySelectorAll('[data-scene-intent]')].map(
      (el) => el.getAttribute('data-scene-state')
    )
    expect(states).toEqual(['ready', 'ready', 'fallback'])
    expect(screen.getByRole('status').textContent).toContain(ja.status.lowPower)
  })

  it('表を選ぶと一覧が本体になる', () => {
    renderData()
    fireEvent.click(screen.getByRole('button', { name: ja.viewMode.table }))
    expect(screen.queryByText('平面の図')).not.toBeInTheDocument()
    expect(screen.getAllByRole('table')).toHaveLength(1)
  })

  it('英語では英語の文言を出す', () => {
    render(
      <DsLocaleProvider locale='en'>
        <SceneFrame
          intent='data'
          encoding='compare'
          title='Orders by hub'
          summary='Tokyo leads'
          items={ITEMS}
          viewId='en'
          flat={<div>flat</div>}
          renderSpatial={() => null}
        />
      </DsLocaleProvider>
    )
    expect(
      screen.getByRole('button', { name: EN_MESSAGES.spatial.viewMode.spatial })
    ).toBeInTheDocument()
    expect(
      screen.getByRole('table', {
        name: EN_MESSAGES.spatial.table.caption('Orders by hub'),
      })
    ).toBeInTheDocument()
    expect(
      screen.getByText(EN_MESSAGES.spatial.status.unsupported)
    ).toBeInTheDocument()
  })
})

describe('SceneFrame（decor）', () => {
  it('aria-hidden・presentation・押せない。WebGL が無ければ静止画のまま', () => {
    const renderSpatial = vi.fn()
    const { container } = render(
      <SceneFrame
        intent='decor'
        poster={<svg data-testid='poster' />}
        renderSpatial={renderSpatial}
      />
    )
    const root = container.querySelector('[data-scene-intent="decor"]')
    expect(root?.getAttribute('aria-hidden')).toBe('true')
    expect(root?.getAttribute('role')).toBe('presentation')
    expect(root?.getAttribute('data-scene-state')).toBe('fallback')
    expect(screen.getByTestId('poster')).toBeInTheDocument()
    expect(renderSpatial).not.toHaveBeenCalled()
  })

  it('動きを減らす設定では立体を読まない', () => {
    stubWebGL()
    const renderSpatial = vi.fn(() => null)
    const { container } = render(
      <SpatialSettingsProvider
        tierOverride='high'
        motionOverride='reduce'
        persist={false}>
        <SceneFrame
          intent='decor'
          poster={<div />}
          renderSpatial={renderSpatial}
        />
      </SpatialSettingsProvider>
    )
    expect(
      container
        .querySelector('[data-scene-intent="decor"]')
        ?.getAttribute('data-scene-state')
    ).toBe('fallback')
    expect(renderSpatial).not.toHaveBeenCalled()
  })

  it('fps が落ちて WebGL で描かなくなったら、静止画へ戻す', async () => {
    vi.useFakeTimers()
    stubWebGL()
    const { container } = render(
      <SpatialSettingsProvider tierOverride='high' persist={false}>
        <SceneFrame
          intent='decor'
          poster={<div data-testid='poster' />}
          renderSpatial={(ctx) => <FakeScene ctx={ctx} decline />}
        />
      </SpatialSettingsProvider>
    )
    await act(async () => {
      vi.advanceTimersByTime(1500)
    })
    const root = () => container.querySelector('[data-scene-intent="decor"]')
    expect(root()?.getAttribute('data-scene-state')).toBe('ready')
    fireEvent.click(
      screen.getByRole('button', { name: 'decline', hidden: true })
    )
    expect(root()?.getAttribute('data-scene-state')).toBe('fallback')
    expect(screen.queryByTestId('fake-scene')).not.toBeInTheDocument()
  })

  it('画面外へ出ても runtime を外さない（戻るたびに作り直さない）', async () => {
    vi.useFakeTimers()
    stubWebGL()
    const setInView = stubIntersection()
    const mounted = vi.fn()
    const { container } = render(
      <SpatialSettingsProvider tierOverride='high' persist={false}>
        <SceneFrame
          intent='decor'
          poster={<div />}
          renderSpatial={(ctx) => (
            <div data-active={String(ctx.active)}>
              <FakeScene ctx={ctx} onMount={mounted} />
            </div>
          )}
        />
      </SpatialSettingsProvider>
    )
    setInView(true)
    await act(async () => {
      vi.advanceTimersByTime(1500)
    })
    const root = () => container.querySelector('[data-scene-intent="decor"]')
    expect(root()?.getAttribute('data-scene-state')).toBe('ready')
    setInView(false)
    // 外さずに止めるだけ（active=false で SceneCanvas が frameloop を止める）
    expect(screen.queryByTestId('fake-scene')).toBeInTheDocument()
    expect(
      container.querySelector('[data-active]')?.getAttribute('data-active')
    ).toBe('false')
    setInView(true)
    expect(mounted).toHaveBeenCalledTimes(1)
    expect(root()?.getAttribute('data-scene-state')).toBe('ready')
  })

  it('条件がそろえば idle の後に立体を読む', async () => {
    vi.useFakeTimers()
    stubWebGL()
    const renderSpatial = vi.fn((ctx: SceneRenderContext) => (
      <FakeScene ctx={ctx} />
    ))
    const { container } = render(
      <SpatialSettingsProvider tierOverride='high' persist={false}>
        <SceneFrame
          intent='decor'
          poster={<div />}
          renderSpatial={renderSpatial}
        />
      </SpatialSettingsProvider>
    )
    const root = () => container.querySelector('[data-scene-intent="decor"]')
    expect(root()?.getAttribute('data-scene-state')).toBe('flat')
    await act(async () => {
      vi.advanceTimersByTime(1500)
    })
    vi.useRealTimers()
    expect(renderSpatial).toHaveBeenCalled()
    expect(root()?.getAttribute('data-scene-state')).toBe('ready')
  })
})
