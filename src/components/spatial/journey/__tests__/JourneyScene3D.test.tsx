import ReactThreeTestRenderer from '@react-three/test-renderer'
import { PerspectiveCamera, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'

import { lightTheme } from '@/themes/theme'
import { spatialCamera } from '@/themes/spatialTokens'

import { createSceneTheme } from '../../core/sceneTheme'
import {
  createLandmarkGeometry,
  createRoadGeometry,
  journeyCameraPose,
  JourneySceneContent,
  type JourneySceneColors,
} from '../../three/scenes/JourneyScene3D'

import { journeyWorldSegment } from '../journeyPath'

import type { JourneyCarrier } from '../journeyTypes'

const sceneTheme = createSceneTheme(lightTheme.palette)
const palette = lightTheme.palette

const COLORS: JourneySceneColors = {
  road: palette.background.paper,
  traveled: palette.primary.main,
  remaining: palette.grey[500],
  landmark: sceneTheme.data.base,
  reached: sceneTheme.data.status.success,
  marker: palette.primary.main,
  markerText: palette.primary.contrastText,
  markerBorder: palette.divider,
  markerShadow: 'none',
}

const create = (carrier: JourneyCarrier = 'truck') =>
  ReactThreeTestRenderer.create(
    <JourneySceneContent
      progress={0.5}
      stage='moving'
      carrier={carrier}
      originLabel='品川'
      destinationLabel='目黒'
      sceneTheme={sceneTheme}
      colors={COLORS}
      markerIcon={null}
      html={false}
      shadows={false}
    />
  )

describe('JourneyScene3D', () => {
  it('光を置かず、すべての材質が toneMapped false（data は無照明）', async () => {
    const renderer = await create()
    const scene = renderer.scene.instance
    let lights = 0
    let meshes = 0
    scene.traverse((object) => {
      if ((object as { isLight?: boolean }).isLight) lights += 1
      const material = (object as { material?: unknown }).material
      if (material) {
        meshes += 1
        for (const m of Array.isArray(material) ? material : [material]) {
          expect((m as { toneMapped: boolean }).toneMapped).toBe(false)
          expect((m as { type: string }).type).not.toBe('MeshStandardMaterial')
        }
      }
    })
    expect(lights).toBe(0)
    expect(meshes).toBeGreaterThan(3)
    await renderer.unmount()
  })

  it('発地と届け先は製品の基本立体（logistics は四面体、eats は立方体）', () => {
    const tetra = createLandmarkGeometry('truck')
    const cube = createLandmarkGeometry('scooter')
    expect(tetra.type).toBe('TetrahedronGeometry')
    expect(cube.type).toBe('BoxGeometry')
    // 底面が地面（y=0）に乗る
    tetra.computeBoundingBox()
    expect(tetra.boundingBox?.min.y).toBeCloseTo(0, 5)
    // 面係数の頂点色を持つ
    expect(cube.getAttribute('color')).toBeDefined()
  })

  it('道の帯は道の点ごとに左右 2 点を持つ', () => {
    const road = createRoadGeometry()
    const count = road.getAttribute('position').count
    expect(count % 2).toBe(0)
    expect(road.getIndex()?.count).toBe((count / 2 - 1) * 6)
  })

  it('視点は固定の斜め（oblique）で、道の全体が入る距離まで引く', () => {
    const wide = journeyCameraPose(640 / 260)
    const narrow = journeyCameraPose(1)
    const dist = (p: [number, number, number], t: [number, number, number]) =>
      Math.hypot(p[0] - t[0], p[1] - t[1], p[2] - t[2])
    // 幅の狭い枠ほど引く
    expect(dist(narrow.position, narrow.target)).toBeGreaterThan(
      dist(wide.position, wide.target)
    )
    // 見下ろす角度は oblique と同じ（0 が真上）
    const [px, py, pz] = wide.position
    const [tx, ty, tz] = wide.target
    const pitch =
      (Math.atan2(Math.hypot(px - tx, pz - tz), py - ty) * 180) / Math.PI
    expect(pitch).toBeCloseTo(spatialCamera.preset.oblique.pitch, 5)
    // 手前（+z）から奥を見る
    expect(pz).toBeGreaterThan(tz)
  })

  it('道の両端（発地・届け先）と帯が、どの縦横比でも画面に収まる', () => {
    // 以前は外接の箱で距離を決めていて、手前の届け先が画面の下へはみ出していた
    for (const aspect of [720 / 292, 640 / 260, 16 / 9, 1, 0.6]) {
      const pose = journeyCameraPose(aspect)
      const camera = new PerspectiveCamera(spatialCamera.fov, aspect, 0.1, 400)
      camera.position.set(...pose.position)
      camera.lookAt(...pose.target)
      camera.updateMatrixWorld()
      camera.updateProjectionMatrix()
      const points = journeyWorldSegment(0, 1)
      for (const [x, z] of points) {
        const v = new Vector3(x, 0, z).project(camera)
        expect(Math.abs(v.x)).toBeLessThan(0.95)
        expect(Math.abs(v.y)).toBeLessThan(0.95)
      }
    }
  })
})
