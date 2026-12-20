/**
 * ContainerScene（three の runtime）を test-renderer で組み立てて確かめる。
 *
 * 殻のディレクトリから three を静的に import すると境界の検査（ESLint の
 * kaze/spatial-runtime-boundary）に当たるので、runtime と test-renderer は
 * 動的 import で読む（型だけの import は許される）。
 */

import { describe, expect, it } from 'vitest'

import { lightTheme } from '@/themes/theme'
import type { SpatialViewApi } from '@/types/spatial'

import { createSceneTheme } from '../../core/sceneTheme'
import { CONTAINER_MESSAGES } from '../containerMessages'
import { containerModel } from '../containerModel'

import type { ContainerItem } from '../containerTypes'
import type { ReactElement } from 'react'
import type { Light, Material, Mesh, Object3D } from 'three'

const sceneTheme = createSceneTheme(lightTheme.palette)
const size = { width: 100, depth: 80, height: 60 }
const ITEMS: ContainerItem[] = [
  { id: 'a', label: '箱A', size, position: { x: 0, y: 0, z: 0 } },
  { id: 'b', label: '箱B', size, position: { x: 50, y: 0, z: 0 } },
  { id: 'c', label: '箱C', size, position: { x: 0, y: 60, z: 0 } },
  { id: 'd', label: '箱D', size, position: { x: 380, y: 0, z: 100 } },
]
const model = containerModel({
  bay: { width: 400, depth: 200, height: 200 },
  items: ITEMS,
  messages: CONTAINER_MESSAGES.ja,
})

const load = async () => {
  const [{ default: ReactThreeTestRenderer }, scene, drag] = await Promise.all([
    import('@react-three/test-renderer'),
    import('../../three/scenes/ContainerScene'),
    import('../../three/useGroundDrag'),
  ])
  const create = (element: ReactElement) =>
    ReactThreeTestRenderer.create(element)
  return { create, scene, drag }
}

const collect = (root: Object3D) => {
  const boxes: Mesh[] = []
  const materials: Material[] = []
  const lights: Light[] = []
  let guides = 0
  root.traverse((object) => {
    if ((object as Light).isLight) lights.push(object as Light)
    if (object.userData.containerItemId) boxes.push(object as Mesh)
    if (object.userData.containerDropGuide) guides++
    const material = (object as Mesh).material
    if (material) {
      for (const m of Array.isArray(material) ? material : [material]) {
        materials.push(m)
      }
    }
  })
  return { boxes, materials, lights, guides }
}

describe('ContainerScene', () => {
  it('荷物の数だけ箱を描き、位置と寸法は cm を 1m = 1 単位で写す', async () => {
    const { create, scene } = await load()
    const renderer = await create(
      <scene.ContainerSceneContent
        model={model}
        sceneTheme={sceneTheme}
        selectedId={null}
        labels={false}
        camera={false}
      />
    )
    const { boxes } = collect(renderer.scene.instance)
    expect(boxes).toHaveLength(ITEMS.length)
    const a = boxes.find((b) => b.userData.containerItemId === 'a')
    expect(a?.scale.toArray()).toEqual([1, 0.6, 0.8])
    // 荷台の中心が原点。箱A は奥・左の角に置いてある
    expect(a?.position.x).toBeCloseTo(-1.5)
    expect(a?.position.y).toBeCloseTo(0.3)
    expect(a?.position.z).toBeCloseTo(-0.6)
    // 状態は model と同じ（重なり・はみ出し）
    const statusOf = (id: string) =>
      boxes.find((b) => b.userData.containerItemId === id)?.userData.status
    expect(statusOf('a')).toBe('overlap')
    expect(statusOf('c')).toBe('ok')
    expect(statusOf('d')).toBe('overflow')
    await renderer.unmount()
  })

  it('光を置かず、すべての材質が無照明・トーンマッピングなし', async () => {
    const { create, scene } = await load()
    const renderer = await create(
      <scene.ContainerSceneContent
        model={model}
        sceneTheme={sceneTheme}
        selectedId='a'
        movingId='c'
        labels={false}
        camera={false}
      />
    )
    const { materials, lights, guides } = collect(renderer.scene.instance)
    expect(lights).toHaveLength(0)
    expect(materials.length).toBeGreaterThan(0)
    for (const m of materials) {
      expect(m.toneMapped).toBe(false)
      expect(m.type).not.toBe('MeshStandardMaterial')
    }
    // 動かしている荷物には床の影と垂線
    expect(guides).toBe(1)
    await renderer.unmount()
  })

  it('既定の視点は等角の正射影で、正面・側面（pitch 90）まで寝かせられる', async () => {
    const { create, scene } = await load()
    let api: SpatialViewApi | null = null
    const renderer = await create(
      <scene.ContainerSceneContent
        model={model}
        sceneTheme={sceneTheme}
        selectedId={null}
        labels={false}
        reducedMotion
        onApi={(next) => {
          api = next
        }}
      />
    )
    expect(api).not.toBeNull()
    const view = api as unknown as SpatialViewApi
    expect(view.projection).toBe('orthographic')
    expect(view.getCamera().pitch).toBeCloseTo(scene.CONTAINER_HOME.pitch)
    expect(view.getCamera().bearing).toBeCloseTo(scene.CONTAINER_HOME.bearing)
    view.setCamera({ pitch: 90, bearing: 90 }, { durationMs: 0 })
    expect(view.getCamera().pitch).toBeCloseTo(90)
    expect(view.getCamera().bearing).toBeCloseTo(90)
    await renderer.unmount()
  })

  it('辺・床の線・寄せる範囲の計算', async () => {
    const { scene } = await load()
    expect(scene.boxEdgeSegments([0, 0, 0], [1, 1, 1])).toHaveLength(24)
    // 4m × 2m の床に 1m ごと: 縦 3 本 + 横 1 本
    expect(scene.floorGridSegments(4, 2)).toHaveLength(8)
    expect(scene.containerBounds(model)).toBeNull()
    const bounds = scene.containerBounds(model, ['a', 'b'])
    expect(bounds?.center[0]).toBeCloseTo(-1.25)
    expect(bounds?.radius).toBeGreaterThan(0.5)
  })

  it('ドラッグの位置は cm の格子へ吸着し、Alt + Shift では 1cm 単位', async () => {
    const { scene } = await load()
    const point = { x: -1.234, y: 0.456, z: -0.5 }
    expect(scene.dragPointToCm(point, 'free', model)).toEqual({
      x: 80,
      y: 50,
      z: 50,
    })
    expect(scene.dragPointToCm(point, 'unsnapped', model)).toEqual({
      x: 77,
      y: 46,
      z: 50,
    })
  })
})

describe('useGroundDrag の判定', () => {
  it('修飾キーで動き方を決める', async () => {
    const { drag } = await load()
    expect(drag.dragModeOf({ shiftKey: false, altKey: false })).toBe('free')
    expect(drag.dragModeOf({ shiftKey: true, altKey: false })).toBe('axis')
    expect(drag.dragModeOf({ shiftKey: false, altKey: true })).toBe('vertical')
    expect(drag.dragModeOf({ shiftKey: true, altKey: true })).toBe('unsnapped')
  })

  it('遊びはマウス 3px・タッチ 8px', async () => {
    const { drag } = await load()
    expect(drag.dragSlopOf('mouse')).toBe(3)
    expect(drag.dragSlopOf('pen')).toBe(3)
    expect(drag.dragSlopOf('touch')).toBe(8)
  })

  it('床に沿って動かし、Shift で大きい方の軸に固定、Alt で高さだけ', async () => {
    const { drag } = await load()
    const start = { x: 0, y: 0.5, z: 0 }
    const ground = { dx: 0.34, dz: 0.12 }
    const modifiers = (shiftKey: boolean, altKey: boolean) => ({
      shiftKey,
      altKey,
    })
    const free = drag.resolveGroundDrag({
      start,
      ground,
      dy: 0,
      modifiers: modifiers(false, false),
      grid: 0.1,
    })
    expect(free.x).toBeCloseTo(0.3)
    expect(free.z).toBeCloseTo(0.1)
    expect(free.y).toBe(0.5)
    const axis = drag.resolveGroundDrag({
      start,
      ground,
      dy: 0,
      modifiers: modifiers(true, false),
      grid: 0.1,
    })
    expect(axis.z).toBe(0)
    const vertical = drag.resolveGroundDrag({
      start,
      ground,
      dy: -0.9,
      modifiers: modifiers(false, true),
      grid: 0.1,
    })
    expect([vertical.x, vertical.z]).toEqual([0, 0])
    // 床より下へは行かない
    expect(vertical.y).toBe(0)
    const unsnapped = drag.resolveGroundDrag({
      start,
      ground,
      dy: 0,
      modifiers: modifiers(true, true),
      grid: 0.1,
    })
    expect(unsnapped.x).toBeCloseTo(0.34)
  })

  it('端 32px に寄せると、近いほど速く（最大 600px/s）パンする', async () => {
    const { drag } = await load()
    const rect = { left: 0, top: 0, width: 400, height: 300 }
    expect(drag.edgePanVelocity({ x: 200, y: 150 }, rect)).toEqual({
      vx: 0,
      vy: 0,
    })
    expect(drag.edgePanVelocity({ x: 400, y: 150 }, rect).vx).toBe(600)
    expect(drag.edgePanVelocity({ x: 16, y: 150 }, rect).vx).toBe(-300)
    expect(drag.edgePanVelocity({ x: 200, y: 290 }, rect).vy).toBeCloseTo(
      600 * (1 - 10 / 32)
    )
  })
})
