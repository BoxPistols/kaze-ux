import ReactThreeTestRenderer from '@react-three/test-renderer'
import {
  BoxGeometry,
  Light,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  type Material,
  type Object3D,
} from 'three'
import { describe, expect, it } from 'vitest'

import { lightTheme } from '@/themes/theme'
import { spatialMaterial, spatialShade } from '@/themes/spatialTokens'

import { createSceneTheme } from '../../core/sceneTheme'
import { GroundGrid } from '../GroundGrid'
import { HitProxy } from '../HitProxy'
import { KazeLighting } from '../KazeLighting'
import {
  applyFaceShade,
  createDataMaterial,
  createKazeMaterial,
  faceShadeOf,
  sharedMaterialCount,
  useDataMaterial,
} from '../materials'

const sceneTheme = createSceneTheme(lightTheme.palette)

/** シーンの three の実体を辿り、材質と光を集める */
const collect = (root: Object3D) => {
  const materials: Material[] = []
  const lights: Light[] = []
  root.traverse((object) => {
    if ((object as Light).isLight) lights.push(object as Light)
    const material = (object as Mesh).material
    if (material) {
      for (const m of Array.isArray(material) ? material : [material]) {
        materials.push(m)
      }
    }
  })
  return { materials, lights }
}

/** data の柱（材質は MeshBasic・面係数は頂点色） */
const Column = ({ color }: { color: string }) => {
  const material = useDataMaterial(color, { vertexColors: true })
  return (
    <mesh
      material={material}
      geometry={applyFaceShade(new BoxGeometry(1, 2, 1))}
    />
  )
}

const DataScene = () => (
  <>
    <GroundGrid size={10} theme={sceneTheme} />
    <Column color={sceneTheme.data.base} />
    <Column color={sceneTheme.data.base} />
    <HitProxy id='a' position={[0, 1, 0]} radius={0.5} />
  </>
)

describe('data の材質', () => {
  it('MeshBasic で toneMapped は false', () => {
    const material = createDataMaterial(sceneTheme.data.base)
    expect(material).toBeInstanceOf(MeshBasicMaterial)
    expect(material.toneMapped).toBe(false)
  })

  it('data のシーンに光が無く、すべての材質が無照明・トーンマッピングなし', async () => {
    const renderer = await ReactThreeTestRenderer.create(<DataScene />)
    const { materials, lights } = collect(renderer.scene.instance)
    expect(lights).toHaveLength(0)
    expect(materials.length).toBeGreaterThan(0)
    for (const m of materials) {
      expect(m.toneMapped).toBe(false)
      // 光を受ける材質（Standard など）を使わない
      expect((m as MeshStandardMaterial).isMeshStandardMaterial).toBeFalsy()
    }
    await renderer.unmount()
  })

  it('同じ色の柱は材質を共有し、外れたら dispose する', async () => {
    const before = sharedMaterialCount().data
    const renderer = await ReactThreeTestRenderer.create(<DataScene />)
    const meshes = renderer.scene
      .findAll((node) => node.type === 'Mesh')
      .map((node) => node.instance as Mesh)
      .filter((mesh) => mesh.geometry.type === 'BoxGeometry')
    expect(meshes).toHaveLength(2)
    expect(meshes[0].material).toBe(meshes[1].material)
    expect(sharedMaterialCount().data).toBe(before + 1)
    await renderer.unmount()
    expect(sharedMaterialCount().data).toBe(before)
  })

  it('面係数を頂点色として焼き込む（上面・光の側・影の側）', () => {
    expect(faceShadeOf(0, 1, 0)).toBe(spatialShade.top)
    expect(faceShadeOf(0, 0, 1)).toBe(spatialShade.sideLit)
    expect(faceShadeOf(1, 0, 0)).toBe(spatialShade.sideLit)
    expect(faceShadeOf(0, 0, -1)).toBe(spatialShade.sideShade)
    expect(faceShadeOf(0, -1, 0)).toBe(spatialShade.sideShade)
    const g = applyFaceShade(new BoxGeometry(1, 1, 1))
    const colors = g.getAttribute('color')
    const values = new Set<number>()
    for (let i = 0; i < colors.count; i++) {
      values.add(Number(colors.getX(i).toFixed(2)))
    }
    expect([...values].sort()).toEqual(
      [spatialShade.sideShade, spatialShade.sideLit, spatialShade.top].sort()
    )
  })
})

describe('decor の材質と光', () => {
  it('金属感は上限以下、透過は使わない、霞は深度を書かない', () => {
    for (const kind of ['washi', 'sumi', 'kasumi'] as const) {
      const m = createKazeMaterial(kind, sceneTheme.background)
      expect(m.metalness).toBeLessThanOrEqual(spatialMaterial.maxMetalness)
      expect(
        (m as unknown as { transmission?: number }).transmission ?? 0
      ).toBe(0)
      if (kind === 'kasumi') {
        expect(m.depthWrite).toBe(false)
        expect(m.opacity).toBeGreaterThanOrEqual(
          spatialMaterial.kasumi.opacity.min
        )
        expect(m.opacity).toBeLessThanOrEqual(
          spatialMaterial.kasumi.opacity.max
        )
      }
    }
  })

  it('KazeLighting は 4 灯（主光・補助光・縁の光・環境光）', async () => {
    const dark = createSceneTheme({
      ...lightTheme.palette,
      mode: 'dark',
    })
    const renderer = await ReactThreeTestRenderer.create(
      <KazeLighting lighting={dark.decor.lighting} tier='high' />
    )
    const { lights } = collect(renderer.scene.instance)
    expect(lights).toHaveLength(4)
    expect(lights.filter((l) => l.type === 'HemisphereLight')).toHaveLength(1)
    expect(lights.filter((l) => l.type === 'DirectionalLight')).toHaveLength(3)
    await renderer.unmount()
  })

  it('low では落ち影を描かない', async () => {
    const renderer = await ReactThreeTestRenderer.create(
      <KazeLighting lighting={sceneTheme.decor.lighting} tier='low' />
    )
    const { lights } = collect(renderer.scene.instance)
    expect(lights.some((l) => l.castShadow)).toBe(false)
    await renderer.unmount()
  })
})
