import { act, render } from '@testing-library/react'
import { StrictMode, type ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { spatialTier } from '@/themes/spatialTokens'

import { resetDefaultSpatialSettingsStore } from '../../core/spatialSettings'
import {
  SceneCanvas,
  createFrameRateGuard,
  frameRateFloor,
  sceneCanvasConfig,
  tierDrawsWebGL,
} from '../SceneCanvas'

/**
 * fiber の Canvas を差し替え、SceneCanvas が渡す設定と後始末を確かめる。
 * jsdom には WebGL が無いので、onCreated に渡す gl は偽物にする。
 */
const { canvasCalls, fakeGl, frameCallbacks } = vi.hoisted(() => {
  const calls: Array<Record<string, unknown>> = []
  const gl = {
    domElement: null as HTMLCanvasElement | null,
    forceContextLoss: () => {},
    getContext: () => ({ isContextLost: () => false }),
  }
  // useFrame に渡された callback（描いたフレームを手で進める）
  const frames = new Set<(state: unknown, delta: number) => void>()
  return { canvasCalls: calls, fakeGl: gl, frameCallbacks: frames }
})

vi.mock('@react-three/fiber', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@react-three/fiber')>()
  const { useEffect } = await import('react')
  const MockCanvas = (props: {
    onCreated?: (state: unknown) => void
    children?: ReactNode
  }) => {
    canvasCalls.push(props as Record<string, unknown>)
    const { onCreated } = props
    useEffect(() => {
      fakeGl.domElement = document.createElement('canvas')
      onCreated?.({ gl: fakeGl, invalidate: () => {} })
    }, [onCreated])
    return <div data-testid='mock-canvas'>{props.children}</div>
  }
  const useFrame = (cb: (state: unknown, delta: number) => void) => {
    useEffect(() => {
      frameCallbacks.add(cb)
      return () => {
        frameCallbacks.delete(cb)
      }
    }, [cb])
  }
  const useThree = <T,>(select: (state: { invalidate: () => void }) => T) =>
    select({ invalidate: () => {} })
  return { ...actual, Canvas: MockCanvas, useFrame, useThree }
})

/** 間隔 ms のフレームを、合計 totalMs 分だけ描いたことにする */
const runFrames = (intervalMs: number, totalMs: number) =>
  act(() => {
    for (let t = 0; t < totalMs; t += intervalMs) {
      for (const cb of [...frameCallbacks]) cb({}, intervalMs / 1000)
    }
  })

const lastCanvas = () => canvasCalls[canvasCalls.length - 1]

beforeEach(() => {
  canvasCalls.length = 0
  frameCallbacks.clear()
  fakeGl.forceContextLoss = vi.fn()
  resetDefaultSpatialSettingsStore()
})

afterEach(() => {
  vi.useRealTimers()
})

describe('sceneCanvasConfig', () => {
  it('data は flat（トーンマッピングなし）で frameloop は demand', () => {
    const config = sceneCanvasConfig('data', 'high', true)
    expect(config.flat).toBe(true)
    expect(config.frameloop).toBe('demand')
  })

  it('decor だけがトーンマッピング（ACESFilmic）を使う', () => {
    expect(sceneCanvasConfig('decor', 'high', true).flat).toBe(false)
  })

  it('描いてはいけないとき（画面外・非表示）は never', () => {
    expect(sceneCanvasConfig('data', 'high', false).frameloop).toBe('never')
  })

  it('dpr の上限・antialias・powerPreference は段から決まる', () => {
    expect(sceneCanvasConfig('data', 'high', true).dpr).toEqual([
      1,
      spatialTier.tiers.high.dprMax,
    ])
    expect(sceneCanvasConfig('data', 'medium', true).dpr[1]).toBe(1.5)
    const low = sceneCanvasConfig('data', 'low', true)
    expect(low.dpr).toEqual([1, 1])
    expect(low.gl.antialias).toBe(false)
    expect(low.gl.powerPreference).toBe('low-power')
    expect(sceneCanvasConfig('data', 'high', true).gl.powerPreference).toBe(
      'high-performance'
    )
  })

  it('段ごとに WebGL で描くかが決まる', () => {
    expect(tierDrawsWebGL('low', 'data')).toBe(true)
    expect(tierDrawsWebGL('low', 'decor')).toBe(false)
    expect(tierDrawsWebGL('off', 'data')).toBe(false)
  })
})

describe('createFrameRateGuard', () => {
  it('続けて描いた区間の fps が下限を下回れば合図する', () => {
    const guard = createFrameRateGuard({ minFps: 24, sustainMs: 1000 })
    // 20fps = 50ms 間隔
    const results = Array.from({ length: 20 }, () => guard.sample(50))
    expect(results.some(Boolean)).toBe(true)
  })

  it('demand の止まっていた時間（長い間隔）は遅さに数えない', () => {
    const guard = createFrameRateGuard({ minFps: 24, sustainMs: 1000 })
    // 2 秒おきに 1 枚ずつ描いても格下げしない
    const results = Array.from({ length: 20 }, () => guard.sample(2000))
    expect(results.some(Boolean)).toBe(false)
  })

  it('60fps なら合図しない', () => {
    const guard = createFrameRateGuard({ minFps: 24, sustainMs: 1000 })
    const results = Array.from({ length: 120 }, () => guard.sample(16.7))
    expect(results.some(Boolean)).toBe(false)
  })
})

describe('frameRateFloor', () => {
  it('data は minFps、decor は間引いた fps の割合で下げる', () => {
    expect(frameRateFloor('data')).toBe(spatialTier.downgrade.minFps)
    expect(frameRateFloor('decor')).toBe(
      (spatialTier.downgrade.minFps * 30) / 60
    )
  })
})

describe('SceneCanvas', () => {
  it('fps が落ちて WebGL で描かない段まで下げたら onDeclined で知らせる', () => {
    const onDeclined = vi.fn()
    const onTierChange = vi.fn()
    const { container } = render(
      <SceneCanvas
        id='decline'
        intent='decor'
        tier='medium'
        onDeclined={onDeclined}
        onTierChange={onTierChange}
      />
    )
    // 間引いた 30fps のままなら下げない
    runFrames(1000 / 30, 3000)
    expect(onDeclined).not.toHaveBeenCalled()
    // 10fps が続いたら 1 段下げる。decor は low で WebGL を描かない
    // （前の区間の残りと混ざらないよう、2 区間ぶん描く）
    runFrames(100, 4500)
    expect(onTierChange).toHaveBeenCalledWith('low')
    expect(onDeclined).toHaveBeenCalledTimes(1)
    const root = container.querySelector('[data-render-tier]')
    expect(root?.getAttribute('data-render-tier')).toBe('low')
    expect(root?.getAttribute('data-scene-state')).toBe('fallback')
  })

  it('下げた段でもまだ WebGL で描くなら onDeclined は呼ばない', () => {
    const onDeclined = vi.fn()
    const onTierChange = vi.fn()
    render(
      <SceneCanvas
        id='decline-data'
        intent='data'
        tier='medium'
        onDeclined={onDeclined}
        onTierChange={onTierChange}
      />
    )
    runFrames(100, 2500)
    expect(onTierChange).toHaveBeenCalledWith('low')
    expect(onDeclined).not.toHaveBeenCalled()
  })

  it('Canvas に flat・demand・段の dpr を渡し、準備ができたら知らせる', () => {
    const onReady = vi.fn()
    const { container } = render(
      <SceneCanvas id='a' intent='data' tier='high' onReady={onReady} />
    )
    const props = lastCanvas()
    expect(props.flat).toBe(true)
    expect(props.frameloop).toBe('demand')
    expect(props.dpr).toEqual([1, 2])
    expect(props['aria-hidden']).toBe(true)
    expect(onReady).toHaveBeenCalledTimes(1)
    expect(
      container
        .querySelector('[data-scene-state]')
        ?.getAttribute('data-scene-state')
    ).toBe('ready')
  })

  it('段が WebGL を描かないなら Canvas を作らず fallback を出す', () => {
    const { getByText, queryByTestId } = render(
      <SceneCanvas id='b' intent='decor' tier='low' fallback={<p>静止画</p>} />
    )
    expect(queryByTestId('mock-canvas')).toBeNull()
    expect(getByText('静止画')).toBeTruthy()
  })

  it('canvas の枠（2 つまで）を超えた分は fallback になる', () => {
    const onDenied = vi.fn()
    const { getAllByTestId, getByText } = render(
      <>
        <SceneCanvas id='c1' intent='data' tier='high' />
        <SceneCanvas id='c2' intent='data' tier='high' />
        <SceneCanvas
          id='c3'
          intent='data'
          tier='high'
          onDenied={onDenied}
          fallback={<p>平面</p>}
        />
      </>
    )
    expect(getAllByTestId('mock-canvas')).toHaveLength(2)
    expect(getByText('平面')).toBeTruthy()
    expect(onDenied).toHaveBeenCalled()
  })

  it('context lost で fallback を重ねて知らせ、restored で戻る', () => {
    const onLost = vi.fn()
    const onRestored = vi.fn()
    const { container, getByText, queryByText } = render(
      <SceneCanvas
        id='d'
        intent='data'
        tier='high'
        onLost={onLost}
        onRestored={onRestored}
        fallback={<p>平面表示</p>}
      />
    )
    const canvas = fakeGl.domElement as HTMLCanvasElement
    const lost = new Event('webglcontextlost', { cancelable: true })
    act(() => {
      canvas.dispatchEvent(lost)
    })
    expect(lost.defaultPrevented).toBe(true)
    expect(onLost).toHaveBeenCalledTimes(1)
    expect(getByText('平面表示')).toBeTruthy()
    expect(
      container
        .querySelector('[data-scene-state]')
        ?.getAttribute('data-scene-state')
    ).toBe('lost')
    // 失っている間は描かない
    expect(lastCanvas().frameloop).toBe('never')

    act(() => {
      canvas.dispatchEvent(new Event('webglcontextrestored'))
    })
    expect(onRestored).toHaveBeenCalledTimes(1)
    expect(queryByText('平面表示')).toBeNull()
  })

  it('外れたら購読を外す。context は fiber に任せ、二重に手放さない', () => {
    vi.useFakeTimers()
    const onLost = vi.fn()
    const { unmount } = render(
      <SceneCanvas id='e' intent='data' tier='high' onLost={onLost} />
    )
    const gl = fakeGl
    const canvas = gl.domElement as HTMLCanvasElement
    unmount()
    act(() => {
      vi.runAllTimers()
    })
    // fiber も unmount で forceContextLoss を呼ぶ。殻からも呼ぶと二重になり、
    // ブラウザが「context already lost」と警告する
    expect(gl.forceContextLoss).not.toHaveBeenCalled()
    canvas.dispatchEvent(new Event('webglcontextlost', { cancelable: true }))
    expect(onLost).not.toHaveBeenCalled()
  })

  it('StrictMode の仮の unmount では context を手放さない', () => {
    vi.useFakeTimers()
    const onLost = vi.fn()
    const { container } = render(
      <StrictMode>
        <SceneCanvas id='f' intent='data' tier='high' onLost={onLost} />
      </StrictMode>
    )
    act(() => {
      vi.runAllTimers()
    })
    expect(fakeGl.forceContextLoss).not.toHaveBeenCalled()
    expect(
      container
        .querySelector('[data-scene-state]')
        ?.getAttribute('data-scene-state')
    ).toBe('ready')
  })
})
