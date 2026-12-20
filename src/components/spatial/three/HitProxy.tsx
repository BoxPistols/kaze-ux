/**
 * HitProxy — 見た目より大きい、見えない当たり判定
 *
 * 立体は遠くにあるほど小さく映る。見た目どおりの当たり判定では、奥の柱や
 * 細い経路が押せなくなる。そこで画面上の大きさが spatialHit.fine（24px）/
 * coarse（44px）を下回らないよう、描くたびに当たりの球を拡げる。
 *
 * 押した位置の近く（spatialHit.disambiguateGap = 8px 以内）に候補が複数あれば、
 * どれか 1 つを勝手に選ばず「曖昧」を返す。殻はそれを受けて候補の一覧を出す。
 */

import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import {
  MeshBasicMaterial,
  Vector3,
  type Mesh,
  type Object3D,
  type PerspectiveCamera,
} from 'three'

import { projectedHitRadius } from '@/themes/spatialMath'
import { spatialHit } from '@/themes/spatialTokens'

import {
  COARSE_POINTER_MEDIA,
  useMediaQueryMatch,
} from '../core/hooks/useMediaQueryMatch'

/** HitProxy が userData に置く目印 */
export const HIT_PROXY_KEY = 'kazeHitProxyId'

export interface HitCandidate {
  id: string
  /** 押した点から候補の中心までの距離（画面の px） */
  distancePx: number
}

export type HitResolution =
  | { kind: 'none' }
  | { kind: 'single'; id: string }
  /** 近い順。殻は一覧を出して選ばせる */
  | { kind: 'ambiguous'; ids: string[] }

/**
 * 候補から選ぶ（純関数）。最も近い候補から gap 以内に別の候補があれば曖昧。
 * 同じ id が何度出ても 1 つに数える。
 */
export const resolveHit = (
  candidates: readonly HitCandidate[],
  gap: number = spatialHit.disambiguateGap
): HitResolution => {
  const nearestById = new Map<string, number>()
  for (const c of candidates) {
    const prev = nearestById.get(c.id)
    if (prev === undefined || c.distancePx < prev) {
      nearestById.set(c.id, c.distancePx)
    }
  }
  const sorted = [...nearestById.entries()]
    .map(([id, distancePx]) => ({ id, distancePx }))
    .sort((a, b) => a.distancePx - b.distancePx)
  if (sorted.length === 0) return { kind: 'none' }
  const nearest = sorted[0]
  const close = sorted.filter((c) => c.distancePx - nearest.distancePx <= gap)
  if (close.length > 1)
    return { kind: 'ambiguous', ids: close.map((c) => c.id) }
  return { kind: 'single', id: nearest.id }
}

/** 当たりは描かない（色も深度も書かない）。全 HitProxy で 1 つを共有する */
let sharedMaterial: MeshBasicMaterial | null = null
let sharedRefs = 0
/** render 中に受け取る（数えない） */
const peekHitMaterial = () => {
  sharedMaterial ??= new MeshBasicMaterial({
    transparent: true,
    opacity: 0,
    colorWrite: false,
    depthWrite: false,
    toneMapped: false,
  })
  return sharedMaterial
}
/** effect で数える。StrictMode の仮の unmount で手放した実体も台帳へ戻す */
const acquireHitMaterial = (material: MeshBasicMaterial) => {
  sharedMaterial ??= material
  sharedRefs += 1
}
const releaseHitMaterial = () => {
  sharedRefs -= 1
  if (sharedRefs <= 0 && sharedMaterial) {
    sharedMaterial.dispose()
    sharedMaterial = null
    sharedRefs = 0
  }
}

export interface HitProxyProps {
  id: string
  position: readonly [number, number, number]
  /** 見た目の半径（ワールド） */
  radius: number
  /** 省略時は pointer: coarse で決める */
  pointer?: 'fine' | 'coarse'
  disabled?: boolean
  /** 押したとき。候補が近くに複数あれば ambiguous */
  onPick?: (result: HitResolution) => void
  /** ホバーの出入り（輪郭の強調は殻・シーンが描く） */
  onHoverChange?: (id: string | null) => void
}

const scratch = new Vector3()

/** 物体の中心を画面の px へ */
const toScreen = (
  object: Object3D,
  camera: PerspectiveCamera | Object3D,
  size: { width: number; height: number }
) => {
  object.getWorldPosition(scratch)
  scratch.project(camera as PerspectiveCamera)
  return {
    x: ((scratch.x + 1) / 2) * size.width,
    y: ((1 - scratch.y) / 2) * size.height,
  }
}

export const HitProxy = ({
  id,
  position,
  radius,
  pointer,
  disabled = false,
  onPick,
  onHoverChange,
}: HitProxyProps) => {
  const meshRef = useRef<Mesh>(null)
  const coarse = useMediaQueryMatch(COARSE_POINTER_MEDIA)
  const kind = pointer ?? (coarse ? 'coarse' : 'fine')
  const size = useThree((s) => s.size)
  const gl = useThree((s) => s.gl)
  const material = useMemo(() => peekHitMaterial(), [])
  useEffect(() => {
    acquireHitMaterial(material)
    return releaseHitMaterial
  }, [material])

  // 画面上で 24 / 44px を下回らない大きさに拡げる
  useFrame(({ camera }) => {
    const mesh = meshRef.current
    if (!mesh) return
    const ortho = (camera as { isOrthographicCamera?: boolean })
      .isOrthographicCamera
    mesh.getWorldPosition(scratch)
    const hit = ortho
      ? projectedHitRadius(
          radius,
          { projection: 'orthographic', pxPerUnit: camera.zoom },
          kind
        )
      : projectedHitRadius(
          radius,
          {
            projection: 'perspective',
            distance: camera.position.distanceTo(scratch),
            viewportHeightPx: size.height,
            fovDeg: (camera as PerspectiveCamera).fov,
          },
          kind
        )
    mesh.scale.setScalar(hit.worldHitRadius)
  })

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    if (disabled) return
    e.stopPropagation()
    const px = {
      x: ((e.pointer.x + 1) / 2) * size.width,
      y: ((1 - e.pointer.y) / 2) * size.height,
    }
    const candidates: HitCandidate[] = []
    for (const hit of e.intersections) {
      const hitId = hit.object.userData[HIT_PROXY_KEY] as string | undefined
      if (!hitId) continue
      const at = toScreen(hit.object, e.camera, size)
      candidates.push({
        id: hitId,
        distancePx: Math.hypot(at.x - px.x, at.y - px.y),
      })
    }
    onPick?.(resolveHit(candidates))
  }

  return (
    <mesh
      ref={meshRef}
      position={[position[0], position[1], position[2]]}
      material={material}
      userData={{ [HIT_PROXY_KEY]: id }}
      renderOrder={-1}
      onClick={handleClick}
      onPointerOver={(e) => {
        if (disabled) return
        e.stopPropagation()
        gl.domElement.style.cursor = 'pointer'
        onHoverChange?.(id)
      }}
      onPointerOut={() => {
        gl.domElement.style.cursor = ''
        onHoverChange?.(null)
      }}>
      <sphereGeometry args={[1, 12, 8]} />
    </mesh>
  )
}
