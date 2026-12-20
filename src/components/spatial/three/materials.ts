/**
 * 立体の材質
 *
 * - data（情報）: MeshBasicMaterial。光を使わず、面ごとに spatialShade の
 *   係数（上面 1.0・光の側 0.88・影の側 0.76）を頂点色として焼き込んで
 *   面を描き分ける。toneMapped は false（状態色・量の色をそのまま見せる）
 * - decor（意匠）: 和紙（washi）・墨（sumi）・霞（kasumi）。光を受ける
 *   MeshStandardMaterial。金属感（metalness 0.1 超）と透過は使わない
 *
 * 材質は色と種類ごとに共有し、使う部品がすべて外れたら dispose する
 * （同じ色の柱が 100 本あっても材質は 1 つ）。
 */

import { useEffect, useMemo } from 'react'
import {
  BufferAttribute,
  Color,
  MeshBasicMaterial,
  MeshStandardMaterial,
  type BufferGeometry,
  type Material,
} from 'three'

import { spatialMaterial, spatialShade } from '@/themes/spatialTokens'

/**
 * 共有する材質の台帳（参照の数を数え、0 になったら dispose）。
 *
 * 部品は render 中に peek で材質を受け取り、effect で acquire / release する。
 * StrictMode の仮の unmount で一度 dispose されても、同じ実体を台帳に戻す
 * （three は dispose 済みの材質を次の描画で作り直すので、そのまま使える）。
 */
const createMaterialPool = <M extends Material>() => {
  const entries = new Map<string, { material: M; refs: number }>()
  return {
    /** 参照を数えずに受け取る（無ければ作って台帳に置く） */
    peek: (key: string, create: () => M): M => {
      const hit = entries.get(key)
      if (hit) return hit.material
      const material = create()
      entries.set(key, { material, refs: 0 })
      return material
    },
    acquire: (key: string, create: () => M): M => {
      const hit = entries.get(key)
      if (hit) {
        hit.refs += 1
        return hit.material
      }
      const material = create()
      entries.set(key, { material, refs: 1 })
      return material
    },
    release: (key: string) => {
      const hit = entries.get(key)
      if (!hit) return
      hit.refs -= 1
      if (hit.refs <= 0) {
        hit.material.dispose()
        entries.delete(key)
      }
    },
    size: () => entries.size,
  }
}

// ---------------------------------------------------------------------------
// data
// ---------------------------------------------------------------------------

export interface DataMaterialOptions {
  /** 面の係数を頂点色で持たせる（applyFaceShade を通した形に使う） */
  vertexColors?: boolean
  /** 1 未満なら半透明（手前の物体を薄めるときなど） */
  opacity?: number
}

const dataPool = createMaterialPool<MeshBasicMaterial>()

const dataKey = (color: string, options: DataMaterialOptions) =>
  `${color}|${options.vertexColors ? 'v' : '-'}|${options.opacity ?? 1}`

/** data の材質を作る（共有しない。テスト・一度きりの用途） */
export const createDataMaterial = (
  color: string,
  options: DataMaterialOptions = {}
): MeshBasicMaterial => {
  const opacity = options.opacity ?? 1
  return new MeshBasicMaterial({
    color: new Color(color),
    vertexColors: options.vertexColors ?? false,
    toneMapped: false,
    transparent: opacity < 1,
    opacity,
    // 半透明でも奥の面が透けて量を読み違えないよう、深度は書く
    depthWrite: true,
  })
}

/** data の材質を共有で借りる。返すときは releaseDataMaterial */
export const acquireDataMaterial = (
  color: string,
  options: DataMaterialOptions = {}
) =>
  dataPool.acquire(dataKey(color, options), () =>
    createDataMaterial(color, options)
  )

export const releaseDataMaterial = (
  color: string,
  options: DataMaterialOptions = {}
) => dataPool.release(dataKey(color, options))

/**
 * data の材質（MeshBasic・toneMapped false）。色と設定が同じなら共有する。
 * InstancedMesh で 1 本ずつ色を変えるときは、color に白を渡して
 * setColorAt で色を入れる（頂点色の係数と掛け合わされる）。
 */
export const useDataMaterial = (
  color: string,
  options: DataMaterialOptions = {}
): MeshBasicMaterial => {
  const { vertexColors, opacity } = options
  const key = dataKey(color, { vertexColors, opacity })
  const material = useMemo(
    () =>
      dataPool.peek(key, () =>
        createDataMaterial(color, { vertexColors, opacity })
      ),
    [key, color, vertexColors, opacity]
  )
  useEffect(() => {
    dataPool.acquire(key, () => material)
    return () => dataPool.release(key)
  }, [key, material])
  return material
}

/** 面の向きから係数を選ぶ。光の側は手前（+z）と右（+x） */
export const faceShadeOf = (
  nx: number,
  ny: number,
  nz: number,
  shade: typeof spatialShade = spatialShade
): number => {
  if (ny > 0.5) return shade.top
  if (ny < -0.5) return shade.sideShade
  return nx + nz > 0 ? shade.sideLit : shade.sideShade
}

/**
 * 形の各頂点に面の係数を頂点色として焼き込む（無照明で面を描き分ける）。
 * useDataMaterial(color, { vertexColors: true }) と組み合わせる。
 */
export const applyFaceShade = <G extends BufferGeometry>(
  geometry: G,
  shade: typeof spatialShade = spatialShade
): G => {
  const normal = geometry.getAttribute('normal')
  if (!normal) geometry.computeVertexNormals()
  const n = geometry.getAttribute('normal')
  const colors = new Float32Array(n.count * 3)
  for (let i = 0; i < n.count; i++) {
    const k = faceShadeOf(n.getX(i), n.getY(i), n.getZ(i), shade)
    colors[i * 3] = k
    colors[i * 3 + 1] = k
    colors[i * 3 + 2] = k
  }
  geometry.setAttribute('color', new BufferAttribute(colors, 3))
  return geometry
}

// ---------------------------------------------------------------------------
// decor
// ---------------------------------------------------------------------------

/** 意匠の材質の種類 */
export type KazeMaterialKind = 'washi' | 'sumi' | 'kasumi'

const kazePool = createMaterialPool<MeshStandardMaterial>()

/** 霞の濃さ（0〜1 を spatialMaterial.kasumi.opacity の範囲へ） */
const kasumiOpacity = (depth: number) => {
  const { min, max } = spatialMaterial.kasumi.opacity
  const t = Math.min(1, Math.max(0, depth))
  return min + (max - min) * t
}

/**
 * 意匠の材質を作る（共有しない）。
 * - washi: ざらりとした紙（roughness 0.9）
 * - sumi: 墨（roughness 0.7）。輪郭線（Edges）を添える前提
 * - kasumi: 奥に敷く霞。半透明で深度を書かない
 */
export const createKazeMaterial = (
  kind: KazeMaterialKind,
  color: string,
  depth = 0.5
): MeshStandardMaterial => {
  const metalness = Math.min(
    spatialMaterial.maxMetalness,
    kind === 'sumi'
      ? spatialMaterial.sumi.metalness
      : spatialMaterial.washi.metalness
  )
  if (kind === 'kasumi') {
    return new MeshStandardMaterial({
      color: new Color(color),
      roughness: 1,
      metalness: 0,
      transparent: true,
      opacity: kasumiOpacity(depth),
      depthWrite: spatialMaterial.kasumi.depthWrite,
    })
  }
  return new MeshStandardMaterial({
    color: new Color(color),
    roughness:
      kind === 'sumi'
        ? spatialMaterial.sumi.roughness
        : spatialMaterial.washi.roughness,
    metalness,
  })
}

const kazeKey = (kind: KazeMaterialKind, color: string, depth: number) =>
  `${kind}|${color}|${kind === 'kasumi' ? depth : ''}`

export const acquireKazeMaterial = (
  kind: KazeMaterialKind,
  color: string,
  depth = 0.5
) =>
  kazePool.acquire(kazeKey(kind, color, depth), () =>
    createKazeMaterial(kind, color, depth)
  )

export const releaseKazeMaterial = (
  kind: KazeMaterialKind,
  color: string,
  depth = 0.5
) => kazePool.release(kazeKey(kind, color, depth))

/** 意匠の材質（decor 専用）。種類・色が同じなら共有し、使い終わったら dispose */
export const useKazeMaterial = (
  kind: KazeMaterialKind,
  color: string,
  depth = 0.5
): MeshStandardMaterial => {
  const key = kazeKey(kind, color, depth)
  const material = useMemo(
    () => kazePool.peek(key, () => createKazeMaterial(kind, color, depth)),
    [key, kind, color, depth]
  )
  useEffect(() => {
    kazePool.acquire(key, () => material)
    return () => kazePool.release(key)
  }, [key, material])
  return material
}

/** 検査用: 共有中の材質の数 */
export const sharedMaterialCount = () => ({
  data: dataPool.size(),
  decor: kazePool.size(),
})
