import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { describe, expect, it } from 'vitest'

import { createShadows } from '../elevation'
import { kazeTokens } from '../kazeTokens'
import { mapCamera, mapMarker, mapMotion, mapZoom } from '../mapTokens'
import { kazeDuration } from '../motion'
import {
  SOFTWARE_RENDERER_PATTERN,
  TIER_OVERRIDE_KEY,
  createSpatialCssVars,
  spatialCamera,
  spatialDecor,
  spatialDepth,
  spatialDuration,
  spatialEmphasis,
  spatialHit,
  spatialInertia,
  spatialKeymap,
  spatialLabel,
  spatialLight,
  spatialMaterial,
  spatialMotion,
  spatialShade,
  spatialShadow,
  spatialTier,
  spatialWorld,
} from '../spatialTokens'
import { touchTargets } from '../breakpoints'

describe('spatialTokens — 人間工学の上限', () => {
  it('pitch は 60° まで、ロールは 0、FOV は検査範囲の中', () => {
    expect(spatialCamera.pitch.max).toBeLessThanOrEqual(60)
    expect(spatialCamera.pitch.min).toBe(0)
    expect(spatialCamera.roll).toBe(0)
    expect(spatialCamera.fov).toBeGreaterThanOrEqual(spatialCamera.fovRange.min)
    expect(spatialCamera.fov).toBeLessThanOrEqual(spatialCamera.fovRange.max)
    expect(spatialCamera.fovRange.min).toBeGreaterThanOrEqual(30)
    expect(spatialCamera.fovRange.max).toBeLessThanOrEqual(45)
    // tan(fov/2) = 1/3
    expect(Math.tan(((spatialCamera.fov / 2) * Math.PI) / 180)).toBeCloseTo(
      1 / 3,
      3
    )
  })

  it('data に使うプリセットは pitch の上限を超えない（front / side は shape の正射影専用）', () => {
    const { preset } = spatialCamera
    for (const name of ['top', 'oblique', 'tilted', 'iso', 'hero'] as const) {
      expect(preset[name].pitch).toBeLessThanOrEqual(spatialCamera.pitch.max)
    }
    expect(preset.top).toEqual({ pitch: 0, bearing: 0 })
    expect(spatialCamera.orbit.pitch.max).toBeLessThan(90)
  })

  it('比べるものと形を見るものは正射影、それ以外は遠近', () => {
    expect(spatialCamera.projection).toEqual({
      compare: 'orthographic',
      shape: 'orthographic',
      progress: 'perspective',
      geo: 'perspective',
    })
  })

  it('視点の移動は 1 秒未満、退出は出現の 0.75 倍', () => {
    for (const kind of ['focus', 'reset', 'tilt', 'flyMax'] as const) {
      expect(spatialMotion[kind]).toBeLessThan(1000)
    }
    expect(spatialMotion.sink).toBe(
      spatialMotion.rise * spatialMotion.exitRatio
    )
    expect(spatialMotion.flatten).toBe(
      spatialMotion.tilt * spatialMotion.exitRatio
    )
    expect(spatialMotion.maxRotateSpeed).toBeLessThanOrEqual(90)
    expect(spatialMotion.maxPitchSpeed).toBeLessThanOrEqual(45)
    expect(spatialMotion.crossfadeAboveDeg).toBeCloseTo(
      spatialMotion.maxRotateSpeed * 1.2
    )
  })

  it('動きを減らす設定では、どの動きも 0', () => {
    for (const kind of [
      'focus',
      'reset',
      'tilt',
      'rise',
      'sink',
      'flatten',
      'follow',
      'crossfade',
      'journeyIntro',
    ] as const) {
      expect(spatialDuration(kind, true)).toBe(0)
      expect(spatialDuration(kind, false)).toBe(spatialMotion[kind])
    }
  })

  it('回転と傾きに慣性を付けない', () => {
    expect(spatialInertia.rotate).toBeNull()
    expect(spatialInertia.pitch).toBeNull()
    expect(spatialInertia.pan.maxDuration).toBeLessThanOrEqual(600)
  })

  it('当たり判定は指 44 / マウス 24 を下回らない', () => {
    expect(spatialHit.coarse).toBe(touchTargets.minimum)
    expect(spatialHit.coarse).toBeGreaterThanOrEqual(44)
    expect(spatialHit.fine).toBeGreaterThanOrEqual(24)
  })

  it('名札は 12px を割らず、縮めない', () => {
    expect(spatialLabel.minFontPx).toBeGreaterThanOrEqual(12)
    expect(spatialLabel.numberFontPx).toBeGreaterThan(spatialLabel.minFontPx)
    expect(spatialLabel.minContrast).toBeGreaterThanOrEqual(4.5)
    expect(spatialLabel.sizeAttenuation).toBe(false)
  })

  it('ホバーは浮かせず、選択は輪郭で見分ける', () => {
    expect(spatialEmphasis.hover.lift).toBe(0)
    expect(spatialEmphasis.selected.outline).toBeGreaterThan(
      spatialEmphasis.hover.outline
    )
  })

  it('面係数は上面が最も明るく、側面は光の側が明るい', () => {
    expect(spatialShade.top).toBe(1)
    expect(spatialShade.sideLit).toBeLessThan(spatialShade.top)
    expect(spatialShade.sideShade).toBeLessThan(spatialShade.sideLit)
  })

  it('材質は金属感 0.1 以下、透過なし', () => {
    expect(spatialMaterial.maxMetalness).toBeLessThanOrEqual(0.1)
    expect(spatialMaterial.washi.metalness).toBeLessThanOrEqual(
      spatialMaterial.maxMetalness
    )
    expect(spatialMaterial.sumi.metalness).toBeLessThanOrEqual(
      spatialMaterial.maxMetalness
    )
    expect(spatialMaterial.transmission).toBe(false)
    expect(spatialMaterial.kasumi.opacity.max).toBeLessThanOrEqual(0.24)
  })

  it('data は無照明・被写界深度なし。光と霧は decor だけ', () => {
    expect(spatialLight.toneMapping.data).toBe('none')
    expect(spatialLight.toneMapping.decor).toBe('ACESFilmic')
    expect(spatialDepth.dof.data).toBe(false)
    expect(spatialDepth.dof.decorMaxBlurPx).toBeLessThanOrEqual(6)
    expect(spatialDepth.fog.intent).toBe('decor')
    expect(spatialLight.ambientMin).toBeGreaterThanOrEqual(0.35)
    expect(spatialLight.key.color).toBe(kazeTokens.color.washi)
  })

  it('奥行きの層は手前ほど大きい（地 → 柱 → 経路 → 名札 → 対象）', () => {
    const { layer } = spatialDepth
    expect(layer.ground).toBeLessThan(layer.column)
    expect(layer.column).toBeLessThan(layer.route)
    expect(layer.route).toBeLessThan(layer.label)
    expect(layer.label).toBeLessThan(layer.target)
    expect(layer.target).toBeLessThan(layer.overlay)
  })

  it('影の色は elevation と同じ（kazeTokens.shadowRgb）', () => {
    expect(spatialShadow.cast.rgb).toBe(kazeTokens.shadowRgb)
    expect(String(createShadows('light')[1])).toContain(
      `rgba(${kazeTokens.shadowRgb.light},`
    )
    expect(String(createShadows('dark')[1])).toContain(
      `rgba(${kazeTokens.shadowRgb.dark},`
    )
    expect(spatialShadow.contact.blurRatio).toBe(2.5)
  })

  it('意匠の動きは控えめで、5 秒で止まり、状態色を使わない', () => {
    expect(spatialDecor.tiltText).toBeLessThanOrEqual(4)
    expect(spatialDecor.tiltArt).toBeLessThanOrEqual(6)
    expect(spatialDecor.parallax.pointerPx).toBeLessThanOrEqual(8)
    expect(spatialDecor.maxRotateDegPerSec).toBeLessThanOrEqual(4)
    expect(spatialDecor.minLoopMs).toBeGreaterThanOrEqual(12000)
    expect(spatialDecor.autoStopMs).toBeLessThanOrEqual(5000)
    expect(spatialDecor.maxPerViewport).toBe(1)
    expect(spatialDecor.behindTextMaxOpacity).toBeLessThanOrEqual(0.24)
    expect(spatialDecor.returnMs).toBe(kazeDuration.long)
    expect(spatialDecor.forbiddenColors).toEqual(
      expect.arrayContaining(['beni', 'success', 'warning', 'error', 'info'])
    )
  })

  it('tier は段が下がるほど dpr が下がり、canvas は 2 つまで', () => {
    const { tiers } = spatialTier
    expect(tiers.high.dprMax).toBeGreaterThan(tiers.medium.dprMax)
    expect(tiers.medium.dprMax).toBeGreaterThan(tiers.low.dprMax)
    expect(tiers.low.antialias).toBe(false)
    expect(tiers.low.decor).toBe('css')
    expect(tiers.off).toMatchObject({ data: 'flat', decor: 'poster' })
    expect(spatialTier.maxLiveContexts).toBe(2)
    expect(spatialTier.downgrade.minFps).toBe(24)
    expect(TIER_OVERRIDE_KEY).toBe('kaze:3d-tier')
  })

  it('ソフトウェア描画の renderer 名を見分ける', () => {
    for (const name of [
      'ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)), SwiftShader driver)',
      'llvmpipe (LLVM 15.0.7, 256 bits)',
      'Microsoft Basic Render Driver',
    ]) {
      expect(SOFTWARE_RENDERER_PATTERN.test(name)).toBe(true)
    }
    expect(
      SOFTWARE_RENDERER_PATTERN.test(
        'ANGLE (Apple, ANGLE Metal Renderer: Apple M2)'
      )
    ).toBe(false)
  })

  it('世界観は製品ごとに 1 つの基本立体', () => {
    expect(spatialWorld).toEqual({
      kaze: 'sphere',
      eats: 'cube',
      logistics: 'tetrahedron',
      neutral: 'cylinder',
    })
  })
})

describe('spatialTokens — mapTokens との単一ソース', () => {
  it('地図の値は spatialTokens から来ている', () => {
    expect(mapCamera.tilted).toBe(spatialCamera.preset.tilted)
    expect(mapCamera.flat).toBe(spatialCamera.preset.top)
    expect(mapZoom.min).toBe(spatialCamera.zoom.min)
    expect(mapMotion.focus).toBe(spatialMotion.focus)
    expect(mapMotion.tilt).toBe(spatialMotion.tilt)
    expect(mapMotion.follow).toBe(spatialMotion.follow)
    expect(mapMotion.rise).toBe(spatialMotion.rise)
    expect(mapMarker.stroke.selected).toBe(spatialEmphasis.selected.outline)
    expect(mapMarker.labelFontSize).toBe(spatialLabel.minFontPx)
  })
})

describe('spatialKeymap — MapLibre の KeyboardHandler と一致する', () => {
  // MapLibre の既定値をソースから読む（DS のキー操作と地図の効きを揃える）
  const source = readFileSync(
    resolve(
      process.cwd(),
      'node_modules/maplibre-gl/src/ui/handler/keyboard.ts'
    ),
    'utf-8'
  )
  const read = (name: string) => {
    const m = source.match(new RegExp(`${name}:\\s*(\\d+)`))
    if (!m) throw new Error(`${name} が MapLibre のソースに見つかりません`)
    return Number(m[1])
  }

  it('矢印・Shift+←→・Shift+↑↓ の量', () => {
    expect(spatialKeymap.map.panStep).toBe(read('panStep'))
    expect(spatialKeymap.map.bearingStep).toBe(read('bearingStep'))
    expect(spatialKeymap.map.pitchStep).toBe(read('pitchStep'))
  })

  it('+ / - は 1 段（MapLibre と違い、Shift で増やさない）', () => {
    // MapLibre は Shift で 2 段にする。+ は Shift で打つ配列が多く、
    // ボタン（1 段）とキーで寄る量が食い違うので、DS はここだけ揃えない
    expect(source).toMatch(/zoomDir \* \(e\.shiftKey \? 2 : 1\)/)
    expect(spatialKeymap.zoom.step).toBe(1)
    // + は Shift で打つ配列が多い。Shift で段数を変えない（ボタンと同じ 1 段）
    expect(spatialKeymap.zoom).not.toHaveProperty('stepShift')
  })

  it('Esc は ドラッグ取消 → 選択解除 → 全画面解除 の順', () => {
    expect(spatialKeymap.escapeOrder).toEqual([
      'cancelDrag',
      'clearSelection',
      'exitFullscreen',
    ])
    expect(spatialKeymap.ignoreWhileComposing).toBe(true)
  })
})

describe('createSpatialCssVars', () => {
  it('通常の値', () => {
    expect(createSpatialCssVars(false)).toEqual({
      '--kaze-3d-perspective': '1000px',
      '--kaze-3d-tilt-text': '4deg',
      '--kaze-3d-tilt-art': '6deg',
      '--kaze-3d-lift': '8px',
      '--kaze-3d-parallax': '8px',
      '--kaze-3d-layer-gap': '46px',
      '--kaze-3d-return': '320ms',
    })
  })

  it('reduced では動きに関わる値だけ 0 にし、形（perspective・層）は残す', () => {
    const reduced = createSpatialCssVars(true)
    expect(reduced['--kaze-3d-tilt-text']).toBe('0deg')
    expect(reduced['--kaze-3d-tilt-art']).toBe('0deg')
    expect(reduced['--kaze-3d-lift']).toBe('0px')
    expect(reduced['--kaze-3d-parallax']).toBe('0px')
    expect(reduced['--kaze-3d-return']).toBe('0ms')
    expect(reduced['--kaze-3d-perspective']).toBe('1000px')
    expect(reduced['--kaze-3d-layer-gap']).toBe('46px')
    expect(Object.keys(reduced)).toEqual(
      Object.keys(createSpatialCssVars(false))
    )
  })
})
