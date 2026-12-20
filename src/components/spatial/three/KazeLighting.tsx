/**
 * KazeLighting — 意匠（decor）専用の光
 *
 * data（情報）の立体には光を置かない（無照明・面係数で塗る）。ここは decor だけ。
 *
 * 4 灯で組む（値は spatialLight、色はテーマの palette から sceneTheme が解決）。
 * - key: 主光。画面の上手前から。カメラリグに付けて、視点を回しても
 *   「上からの光」（elevation の影と同じ物理）が崩れないようにする
 * - fill: 補助光。影の側を持ち上げる
 * - rim: 縁の光。ダークで輪郭を拾う（ライトでは 0）
 * - hemisphere: 空と地の環境光。最も暗い面でも ambientMin を下回らない
 *
 * 落ち影は tier が high / medium のときだけ（spatialShadow.cast.mapSize）。
 */

import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useRef } from 'react'
import { Vector3, type DirectionalLight } from 'three'

import type { SpatialLighting } from '@/themes/spatialMath'
import { spatialShadow } from '@/themes/spatialTokens'
import type { RenderTier } from '@/types/spatial'

export interface KazeLightingProps {
  /** sceneTheme.decor.lighting（createSceneTheme の結果） */
  lighting: SpatialLighting
  /** 落ち影の解像度を決める段 */
  tier: RenderTier
  /** 光を置く距離（シーンの外接半径）。影のカメラの範囲にも使う */
  sceneRadius?: number
}

/** この段で落ち影を描くなら、その解像度。描かないなら 0 */
export const shadowMapSizeOf = (tier: RenderTier): number =>
  tier === 'off' ? 0 : spatialShadow.cast.mapSize[tier]

const toVector = (d: readonly [number, number, number], length: number) =>
  new Vector3(d[0], d[1], d[2]).normalize().multiplyScalar(length)

export const KazeLighting = ({
  lighting,
  tier,
  sceneRadius = 5,
}: KazeLightingProps) => {
  const keyRef = useRef<DirectionalLight>(null)
  const gl = useThree((s) => s.gl)
  const mapSize = shadowMapSizeOf(tier)
  const castShadow = mapSize > 0
  const distance = sceneRadius * 3

  useEffect(() => {
    gl.shadowMap.enabled = castShadow
  }, [gl, castShadow])

  // 主光はカメラの向きに付ける（カメラ空間の方向を、ワールドへ回す）
  const keyLocal = useRef(toVector(lighting.key.direction, distance))
  keyLocal.current = toVector(lighting.key.direction, distance)
  const scratch = useRef(new Vector3())
  useFrame(({ camera }) => {
    const light = keyRef.current
    if (!light) return
    scratch.current.copy(keyLocal.current).applyQuaternion(camera.quaternion)
    light.position.copy(scratch.current)
    light.target.position.set(0, 0, 0)
    light.target.updateMatrixWorld()
  })

  const fill = toVector(lighting.fill.direction, distance)
  const rim = toVector(lighting.rim.direction, distance)
  const shadowExtent = sceneRadius * 1.5

  return (
    <>
      <hemisphereLight
        args={[
          lighting.hemisphere.sky,
          lighting.hemisphere.ground,
          lighting.hemisphere.intensity,
        ]}
      />
      <directionalLight
        ref={keyRef}
        color={lighting.key.color}
        intensity={lighting.key.intensity}
        castShadow={castShadow}
        shadow-mapSize-width={mapSize || 1}
        shadow-mapSize-height={mapSize || 1}
        shadow-camera-left={-shadowExtent}
        shadow-camera-right={shadowExtent}
        shadow-camera-top={shadowExtent}
        shadow-camera-bottom={-shadowExtent}
        shadow-camera-near={0.1}
        shadow-camera-far={distance * 2}
      />
      <directionalLight
        color={lighting.fill.color}
        intensity={lighting.fill.intensity}
        position={[fill.x, fill.y, fill.z]}
      />
      {/* ライトでは強さ 0。灯の数を変えないのは、モードの切り替えで shader を組み直さないため */}
      <directionalLight
        color={lighting.rim.color}
        intensity={lighting.rim.intensity}
        position={[rim.x, rim.y, rim.z]}
      />
    </>
  )
}
