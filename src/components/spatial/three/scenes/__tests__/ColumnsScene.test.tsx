import ReactThreeTestRenderer from '@react-three/test-renderer'
import {
  Color,
  InstancedMesh,
  Matrix4,
  Vector3,
  type Light,
  type Material,
  type Mesh,
  type Object3D,
} from 'three'
import { describe, expect, it } from 'vitest'

import { lightTheme } from '@/themes/theme'
import type { SpatialViewApi } from '@/types/spatial'

import { columnColor } from '../../../columns/columnsColor'
import { COLUMNS_MESSAGES } from '../../../columns/columnsMessages'
import { columnsModel, drawableCells } from '../../../columns/columnsModel'
import { createSceneTheme } from '../../../core/sceneTheme'
import {
  boxEdgePoints,
  columnsBounds,
  COLUMNS_HOME,
  ColumnsSceneContent,
} from '../ColumnsScene'

const sceneTheme = createSceneTheme(lightTheme.palette)

const model = columnsModel({
  rows: ['A', 'B'],
  columns: ['1', '2', '3'],
  values: [
    [2, 4, 8],
    [0, null, -1],
  ],
  unit: '件',
  messages: COLUMNS_MESSAGES.ja,
  reference: 6,
})

const collect = (root: Object3D) => {
  const materials: Material[] = []
  const lights: Light[] = []
  const instanced: InstancedMesh[] = []
  root.traverse((object) => {
    if ((object as Light).isLight) lights.push(object as Light)
    if ((object as InstancedMesh).isInstancedMesh)
      instanced.push(object as InstancedMesh)
    const material = (object as Mesh).material
    if (material) {
      for (const m of Array.isArray(material) ? material : [material]) {
        materials.push(m)
      }
    }
  })
  return { materials, lights, instanced }
}

const create = (selectedId: string | null = null) =>
  ReactThreeTestRenderer.create(
    <ColumnsSceneContent
      model={model}
      sceneTheme={sceneTheme}
      tone='ramp'
      selectedId={selectedId}
      referenceLabel='基準 6件'
      labels={false}
      camera={false}
    />
  )

describe('ColumnsScene', () => {
  it('柱は InstancedMesh 1 つで、描けるセル（値と 0）の数だけ並ぶ', async () => {
    const renderer = await create()
    const { instanced } = collect(renderer.scene.instance)
    expect(instanced).toHaveLength(1)
    // 値 3 + 0 の台座 1。null と負の値は描かない
    expect(instanced[0].count).toBe(drawableCells(model).length)
    expect(instanced[0].count).toBe(4)
    await renderer.unmount()
  })

  it('高さは量に比例する（インスタンスの y の拡大率）', async () => {
    const renderer = await create()
    const [mesh] = collect(renderer.scene.instance).instanced
    const cells = drawableCells(model)
    const matrix = new Matrix4()
    const scale = new Vector3()
    const heights = cells.map((_, i) => {
      mesh.getMatrixAt(i, matrix)
      scale.setFromMatrixScale(matrix)
      return scale.y
    })
    const byValue = (v: number) =>
      heights[cells.findIndex((c) => c.value === v)]
    expect(byValue(4) / byValue(8)).toBeCloseTo(0.5)
    expect(byValue(2) / byValue(8)).toBeCloseTo(0.25)
    expect(byValue(8)).toBeCloseTo(model.cells[2].height)
    await renderer.unmount()
  })

  it('色は sceneTheme のランプ（setColorAt）', async () => {
    const renderer = await create()
    const [mesh] = collect(renderer.scene.instance).instanced
    const cells = drawableCells(model)
    const actual = new Color()
    cells.forEach((cell, i) => {
      mesh.getColorAt(i, actual)
      const expected = new Color(columnColor(cell, sceneTheme, 'ramp'))
      expect(actual.getHexString()).toBe(expected.getHexString())
    })
    await renderer.unmount()
  })

  it('光を置かず、すべての材質が無照明・トーンマッピングなし', async () => {
    const renderer = await create('r0-c2')
    const { materials, lights } = collect(renderer.scene.instance)
    expect(lights).toHaveLength(0)
    expect(materials.length).toBeGreaterThan(0)
    for (const m of materials) {
      expect(m.toneMapped).toBe(false)
      expect(m.type).not.toBe('MeshStandardMaterial')
    }
    await renderer.unmount()
  })

  it('選択の輪郭は 3.5px、ホバーは 2px（sceneTheme の値）', () => {
    expect(sceneTheme.data.outlineWidth.selected).toBe(3.5)
    expect(sceneTheme.data.outlineWidth.hover).toBe(2)
    // 箱の 12 辺 = 24 点
    expect(boxEdgePoints([0, 0], 1, 2)).toHaveLength(24)
  })

  it('frame の範囲は選んだセルを囲む', () => {
    expect(columnsBounds(model)).toBeNull()
    const bounds = columnsBounds(model, ['r0-c0', 'r0-c2'])
    expect(bounds?.center).toEqual([0, -0.5])
    expect(bounds?.radius).toBeGreaterThan(1)
  })

  it('視点の操作を受け取り、既定は斜め（iso）', async () => {
    let api: SpatialViewApi | null = null
    const renderer = await ReactThreeTestRenderer.create(
      <ColumnsSceneContent
        model={model}
        sceneTheme={sceneTheme}
        tone='ramp'
        selectedId={null}
        labels={false}
        reducedMotion
        onApi={(next) => {
          api = next
        }}
      />
    )
    expect(api).not.toBeNull()
    const camera = (api as unknown as SpatialViewApi).getCamera()
    expect(camera.pitch).toBeCloseTo(COLUMNS_HOME.pitch)
    expect(camera.bearing).toBeCloseTo(COLUMNS_HOME.bearing)
    expect((api as unknown as SpatialViewApi).projection).toBe('orthographic')
    await renderer.unmount()
  })
})
