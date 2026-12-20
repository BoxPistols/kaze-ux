import ReactThreeTestRenderer from '@react-three/test-renderer'
import { describe, expect, it, vi } from 'vitest'

import { lightTheme } from '@/themes/theme'
import {
  spatialCamera,
  spatialDecor,
  spatialMaterial,
} from '@/themes/spatialTokens'

import { createSceneTheme } from '../../core/sceneTheme'
import {
  WindSceneContent,
  createSolidGeometry,
  decorToWorld,
  ribbonSegments,
  supportHeightOf,
  windCameraPose,
  windRotationDeg,
  windSceneRunning,
} from '../../three/scenes/WindScene'
import {
  DECOR_SCENES,
  maxDepthOf,
  resolveDecorPalette,
  type DecorSolidLayer,
  type DecorWindLayer,
} from '../decorScenes'

const sceneTheme = createSceneTheme(lightTheme.palette)
const palette = resolveDecorPalette(lightTheme.palette)

const create = (reducedMotion = false) =>
  ReactThreeTestRenderer.create(
    <WindSceneContent
      scene={DECOR_SCENES.kaze}
      palette={palette}
      sceneTheme={sceneTheme}
      tier='high'
      reducedMotion={reducedMotion}
      shadows={false}
    />
  )

describe('WindScene', () => {
  it('KazeLighting の 4 灯と kaze 材質で描き、金属感は 0.1 以下', async () => {
    const renderer = await create()
    const scene = renderer.scene.instance
    let lights = 0
    let instanced = 0
    const materials: { metalness?: number; type: string }[] = []
    scene.traverse((object) => {
      if ((object as { isLight?: boolean }).isLight) lights += 1
      if ((object as { isInstancedMesh?: boolean }).isInstancedMesh)
        instanced += 1
      const material = (object as { material?: unknown }).material
      if (!material) return
      for (const m of Array.isArray(material) ? material : [material])
        materials.push(m as { metalness?: number; type: string })
    })
    expect(lights).toBe(4)
    // 風の帯は InstancedMesh
    expect(instanced).toBe(1)
    const standard = materials.filter((m) => m.type === 'MeshStandardMaterial')
    expect(standard.length).toBeGreaterThan(2)
    for (const m of standard) {
      expect(m.metalness ?? 0).toBeLessThanOrEqual(spatialMaterial.maxMetalness)
      expect(m.metalness ?? 0).toBeLessThanOrEqual(0.1)
    }
    await renderer.unmount()
  })

  it('reduced では回さず、最初の 1 枚で止める（onSettled）', async () => {
    const onSettled = vi.fn()
    const renderer = await ReactThreeTestRenderer.create(
      <WindSceneContent
        scene={DECOR_SCENES.lost}
        palette={palette}
        sceneTheme={sceneTheme}
        tier='medium'
        reducedMotion
        animate
        onSettled={onSettled}
        shadows={false}
      />
    )
    await ReactThreeTestRenderer.act(async () => {
      await renderer.advanceFrames(3, 0.5)
      await new Promise((r) => setTimeout(r, 0))
    })
    expect(onSettled).toHaveBeenCalledTimes(1)
    const group = renderer.scene.instance.children.find(
      (o) => o.type === 'Group'
    )
    expect(group?.rotation.y).toBe(0)
    await renderer.unmount()
  })

  it('回転は 4°/s 以下で、5 秒で止まる', () => {
    expect(windRotationDeg(0)).toBe(0)
    expect(windRotationDeg(1000)).toBeLessThanOrEqual(4)
    expect(windRotationDeg(1000)).toBe(spatialDecor.maxRotateDegPerSec)
    expect(windRotationDeg(spatialDecor.autoStopMs)).toBe(
      windRotationDeg(spatialDecor.autoStopMs * 3)
    )
    expect(spatialDecor.autoStopMs).toBe(5000)
  })

  it('自動の動きが終われば frameloop は never（視差で触れている間だけ描き直す）', () => {
    expect(
      windSceneRunning({ active: true, settled: false, awake: false })
    ).toBe(true)
    expect(
      windSceneRunning({ active: true, settled: true, awake: false })
    ).toBe(false)
    expect(windSceneRunning({ active: true, settled: true, awake: true })).toBe(
      true
    )
    expect(
      windSceneRunning({ active: false, settled: false, awake: true })
    ).toBe(false)
  })

  it('視点は hero（pitch 20°）で、構図が画面に収まる距離', () => {
    const pose = windCameraPose(4 / 3)
    const [x, y, z] = pose.position
    const distance = Math.hypot(x, y, z)
    const pitch = (Math.acos(y / distance) * 180) / Math.PI
    expect(pitch).toBeCloseTo(spatialCamera.preset.hero.pitch, 5)
    expect(distance).toBeGreaterThan(2.5)
  })

  it('風の帯は芯の区間ごとに 1 インスタンス、立体は地面に乗る', () => {
    const scene = DECOR_SCENES.kaze
    const winds = scene.layers.filter(
      (l): l is DecorWindLayer => l.kind === 'wind'
    )
    const segments = ribbonSegments(winds, maxDepthOf(scene))
    // なめらかな曲線を区間ごとに 6 つに分ける
    expect(segments).toHaveLength(
      winds.reduce((n, w) => n + (w.points.length - 1) * 6, 0)
    )
    const solid = scene.layers.find(
      (l): l is DecorSolidLayer => l.kind === 'solid'
    ) as DecorSolidLayer
    const geometry = createSolidGeometry(solid)
    geometry.computeBoundingBox()
    expect(geometry.boundingBox?.min.y).toBeCloseTo(0, 5)
    // 立体は下の紙の上面に乗る（宙に浮かない）
    expect(supportHeightOf(solid, scene)).toBeGreaterThan(0)
    expect(decorToWorld(200, 150)).toEqual([0, 0])
  })
})
