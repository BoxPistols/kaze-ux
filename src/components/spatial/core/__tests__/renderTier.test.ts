import { describe, expect, it } from 'vitest'

import { TIER_OVERRIDE_KEY } from '@/themes/spatialTokens'
import type { WebGLSupport } from '@/types/spatial'

import {
  downgradeTier,
  readTierOverride,
  resolveRenderTier,
  tierAtLeast,
  tierCanvasOptions,
  tierStatusKey,
} from '../renderTier'

const GPU: WebGLSupport = {
  available: true,
  webgl2: true,
  renderer: 'ANGLE (Apple M2)',
  software: false,
}
const CAPABLE = { hardwareConcurrency: 8, deviceMemory: 8 }

describe('resolveRenderTier', () => {
  it.each([
    [
      'WebGL のコンストラクタが無い',
      { support: { available: false, reason: 'no-api' } as WebGLSupport },
      'off',
      'unsupported',
    ],
    [
      'context を作れない',
      { support: { available: false, reason: 'blocked' } as WebGLSupport },
      'off',
      'blocked',
    ],
    [
      '強制カラー',
      { support: GPU, forcedColors: true },
      'off',
      'forced-colors',
    ],
    [
      '利用者が使わない',
      { support: GPU, quality: 'off' as const },
      'off',
      'user-off',
    ],
    [
      'ソフトウェア描画',
      { support: { ...GPU, renderer: 'llvmpipe', software: true } },
      'low',
      'software',
    ],
    ['メモリ 2GB', { support: GPU, deviceMemory: 2 }, 'low', 'low-memory'],
    ['2 コア', { support: GPU, hardwareConcurrency: 2 }, 'low', 'low-cores'],
    [
      'Save-Data',
      { support: GPU, ...CAPABLE, saveData: true },
      'low',
      'save-data',
    ],
    [
      '省電力',
      { support: GPU, ...CAPABLE, quality: 'saver' as const },
      'low',
      'saver',
    ],
    [
      '電池が少ない',
      { support: GPU, ...CAPABLE, battery: { level: 0.1, charging: false } },
      'low',
      'low-battery',
    ],
    [
      '指の端末',
      { support: GPU, ...CAPABLE, coarsePointer: true },
      'medium',
      'coarse-pointer',
    ],
    [
      '判定できない',
      { support: { ...GPU, renderer: null } },
      'medium',
      'unknown',
    ],
    ['十分な端末', { support: GPU, ...CAPABLE }, 'high', 'capable'],
  ])('%s → %s', (_name, input, tier, reason) => {
    expect(resolveRenderTier(input)).toEqual({ tier, reason })
  })

  it('上書きは端末の判定より優先するが、WebGL が無ければ off のまま', () => {
    expect(
      resolveRenderTier({ support: GPU, ...CAPABLE, override: 'low' })
    ).toEqual({ tier: 'low', reason: 'override' })
    expect(
      resolveRenderTier({ support: GPU, forcedColors: true, override: 'high' })
    ).toEqual({ tier: 'high', reason: 'override' })
    expect(
      resolveRenderTier({
        support: { available: false, reason: 'no-api' },
        override: 'high',
      }).tier
    ).toBe('off')
  })
})

describe('readTierOverride', () => {
  const storage = (value: string | null) => ({ getItem: () => value })

  it('URL の ?3d= が localStorage より優先する', () => {
    expect(
      readTierOverride({ search: '?3d=low', storage: storage('high') })
    ).toBe('low')
    expect(readTierOverride({ search: '', storage: storage('medium') })).toBe(
      'medium'
    )
  })

  it('知らない値は無視する', () => {
    expect(
      readTierOverride({ search: '?3d=ultra', storage: storage('x') })
    ).toBe(null)
  })

  it('localStorage のキーは kaze:3d-tier', () => {
    window.localStorage.setItem(TIER_OVERRIDE_KEY, 'off')
    expect(readTierOverride({ search: '' })).toBe('off')
  })
})

describe('段の補助', () => {
  it('比較・格下げ・canvas の設定', () => {
    expect(tierAtLeast('high', 'medium')).toBe(true)
    expect(tierAtLeast('low', 'medium')).toBe(false)
    expect(downgradeTier('high')).toBe('medium')
    expect(downgradeTier('off')).toBe('off')
    expect(tierCanvasOptions('high')).toEqual({
      dpr: [1, 2],
      antialias: true,
      powerPreference: 'high-performance',
    })
    expect(tierCanvasOptions('low').antialias).toBe(false)
  })

  it('平面で描く理由を messages のキーへ', () => {
    expect(tierStatusKey({ tier: 'off', reason: 'unsupported' })).toBe(
      'unsupported'
    )
    expect(tierStatusKey({ tier: 'off', reason: 'forced-colors' })).toBe(
      'forcedColors'
    )
    // data は low でも WebGL で描く。decor は low では CSS
    expect(tierStatusKey({ tier: 'low', reason: 'software' }, 'data')).toBe(
      null
    )
    expect(tierStatusKey({ tier: 'low', reason: 'software' }, 'decor')).toBe(
      'lowPower'
    )
    expect(tierStatusKey({ tier: 'high', reason: 'capable' })).toBe(null)
  })
})
