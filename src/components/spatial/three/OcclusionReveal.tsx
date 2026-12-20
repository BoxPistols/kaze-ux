/**
 * OcclusionReveal — 隠れた対象を見失わせない
 *
 * 立体では視点しだいで、選んだ対象・異常のある対象が手前の物体に隠れる。
 * 平面では起きない欠落なので、部品の側で防ぐ。
 * - 隠れている部分だけを破線の輪郭で描く（深度が奥のときだけ描く GreaterDepth）。
 *   濃さは spatialEmphasis.occluded.opacity、破線は occluded.dash（画面の px）
 * - 対象とカメラの間にある物体を spatialEmphasis.occluderFade（0.3）まで薄める。
 *   材質は共有されているので、薄めるときは複製に差し替え、戻すときに捨てる
 */

import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef, type RefObject } from 'react'
import {
  EdgesGeometry,
  GreaterDepth,
  LineDashedMaterial,
  Raycaster,
  Vector3,
  type BufferGeometry,
  type LineSegments,
  type Material,
  type Mesh,
  type Object3D,
  type PerspectiveCamera,
} from 'three'

import {
  spatialCamera,
  spatialDepth,
  spatialEmphasis,
} from '@/themes/spatialTokens'

export interface OcclusionRevealProps {
  /** 対象の形（輪郭を取る） */
  geometry: BufferGeometry
  position?: readonly [number, number, number]
  scale?: readonly [number, number, number]
  /** 輪郭の色（sceneTheme.data.outline） */
  color: string
  /** false の間は何もしない（選択中・異常のときだけ true にする） */
  active?: boolean
  /** 薄める候補の物体の親。省略時は薄めない */
  occluders?: RefObject<Object3D | null>
}

type Fadeable = Mesh & { material: Material }

/** 薄めた物体と、元の材質 */
interface FadeRecord {
  original: Material
  faded: Material
}

/** 画面の 1px がワールドで何単位か（その点の深さで） */
const worldPerPxAt = (
  camera: PerspectiveCamera | { isOrthographicCamera?: boolean; zoom: number },
  point: Vector3,
  viewportHeight: number
) => {
  if ((camera as { isOrthographicCamera?: boolean }).isOrthographicCamera) {
    return 1 / Math.max(camera.zoom, 1e-6)
  }
  const p = camera as PerspectiveCamera
  const distance = p.position.distanceTo(point)
  return (
    (2 *
      distance *
      Math.tan(((p.fov ?? spatialCamera.fov) / 2) * (Math.PI / 180))) /
    Math.max(1, viewportHeight)
  )
}

/** 薄めた物体を元の材質へ戻し、複製を捨てる */
const restoreFaded = (records: Map<Fadeable, FadeRecord>) => {
  for (const [mesh, record] of records) {
    mesh.material = record.original
    record.faded.dispose()
  }
  records.clear()
}

export const OcclusionReveal = ({
  geometry,
  position = [0, 0, 0],
  scale = [1, 1, 1],
  color,
  active = true,
  occluders,
}: OcclusionRevealProps) => {
  const lineRef = useRef<LineSegments>(null)
  const edges = useMemo(() => new EdgesGeometry(geometry), [geometry])
  const material = useMemo(
    () =>
      new LineDashedMaterial({
        color,
        transparent: true,
        opacity: spatialEmphasis.occluded.opacity,
        dashSize: spatialEmphasis.occluded.dash[0],
        gapSize: spatialEmphasis.occluded.dash[1],
        // 奥にある（隠れている）部分だけを描く
        depthTest: true,
        depthFunc: GreaterDepth,
        depthWrite: false,
        toneMapped: false,
      }),
    [color]
  )
  useEffect(() => () => edges.dispose(), [edges])
  useEffect(() => () => material.dispose(), [material])

  const faded = useRef(new Map<Fadeable, FadeRecord>())
  const raycaster = useMemo(() => new Raycaster(), [])
  const center = useRef(new Vector3())
  const direction = useRef(new Vector3())

  // 外れるとき・止めるときは、薄めた物体を元へ戻す
  useEffect(() => {
    const records = faded.current
    if (!active) restoreFaded(records)
    return () => restoreFaded(records)
  }, [active])

  useFrame(({ camera, size }) => {
    const line = lineRef.current
    if (!line || !active) return
    line.computeLineDistances()
    line.getWorldPosition(center.current)
    // 破線の長さを画面の px にそろえる
    const k = worldPerPxAt(camera, center.current, size.height)
    material.dashSize = spatialEmphasis.occluded.dash[0] * k
    material.gapSize = spatialEmphasis.occluded.dash[1] * k

    const root = occluders?.current
    if (!root) return
    direction.current.copy(center.current).sub(camera.position)
    const far = direction.current.length()
    raycaster.set(camera.position, direction.current.normalize())
    raycaster.far = far
    const hits = new Set<Fadeable>()
    for (const hit of raycaster.intersectObject(root, true)) {
      const mesh = hit.object as Fadeable
      if (!mesh.isMesh || Array.isArray(mesh.material)) continue
      hits.add(mesh)
    }
    // 新たに隠したものを薄め、外れたものを戻す
    for (const mesh of hits) {
      if (faded.current.has(mesh)) continue
      const original = mesh.material
      const copy = original.clone()
      copy.transparent = true
      copy.opacity = Math.min(original.opacity, spatialEmphasis.occluderFade)
      copy.depthWrite = false
      mesh.material = copy
      faded.current.set(mesh, { original, faded: copy })
    }
    for (const [mesh, record] of faded.current) {
      if (hits.has(mesh)) continue
      mesh.material = record.original
      record.faded.dispose()
      faded.current.delete(mesh)
    }
  })

  if (!active) return null
  return (
    <lineSegments
      ref={lineRef}
      geometry={edges}
      material={material}
      position={[position[0], position[1], position[2]]}
      scale={[scale[0], scale[1], scale[2]]}
      renderOrder={spatialDepth.layer.overlay}
    />
  )
}
