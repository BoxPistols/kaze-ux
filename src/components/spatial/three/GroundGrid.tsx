/**
 * GroundGrid — 地面と目盛りの格子（data の基準面）
 *
 * 高さを読む基準。地は地図の地と同じ色（sceneTheme.ground）、線は
 * sceneTheme.grid。無照明・トーンマッピングなし（data の約束）。
 * 地面は描く順を最も奥（spatialDepth.layer.ground）にし、柱と争わない。
 */

import { useEffect, useMemo } from 'react'
import {
  BufferGeometry,
  Float32BufferAttribute,
  LineBasicMaterial,
  MeshBasicMaterial,
  PlaneGeometry,
} from 'three'

import { spatialDepth } from '@/themes/spatialTokens'

import type { SceneTheme } from '../core/sceneTheme'

export interface GroundGridProps {
  /** 一辺の長さ（ワールド） */
  size: number
  /** 一辺の分割数 */
  divisions?: number
  theme: Pick<SceneTheme, 'ground' | 'grid'>
  /** 地面の板を描くか（格子だけにするなら false） */
  plane?: boolean
  /** 地面の高さ */
  y?: number
}

/** 格子の線の頂点（xz 平面、中心が原点） */
export const gridVertices = (size: number, divisions: number): number[] => {
  const half = size / 2
  const step = size / Math.max(1, divisions)
  const vertices: number[] = []
  for (let i = 0; i <= divisions; i++) {
    const t = -half + i * step
    vertices.push(-half, 0, t, half, 0, t)
    vertices.push(t, 0, -half, t, 0, half)
  }
  return vertices
}

export const GroundGrid = ({
  size,
  divisions = 10,
  theme,
  plane = true,
  y = 0,
}: GroundGridProps) => {
  const lines = useMemo(() => {
    const g = new BufferGeometry()
    g.setAttribute(
      'position',
      new Float32BufferAttribute(gridVertices(size, divisions), 3)
    )
    return g
  }, [size, divisions])
  const lineMaterial = useMemo(
    () => new LineBasicMaterial({ color: theme.grid, toneMapped: false }),
    [theme.grid]
  )
  const planeGeometry = useMemo(() => new PlaneGeometry(size, size), [size])
  const planeMaterial = useMemo(
    () =>
      new MeshBasicMaterial({
        color: theme.ground,
        toneMapped: false,
        // 線と同じ高さでちらつかないよう、板を奥へずらす
        polygonOffset: true,
        polygonOffsetFactor: 1,
        polygonOffsetUnits: 1,
      }),
    [theme.ground]
  )
  useEffect(() => () => lines.dispose(), [lines])
  useEffect(() => () => lineMaterial.dispose(), [lineMaterial])
  useEffect(() => () => planeGeometry.dispose(), [planeGeometry])
  useEffect(() => () => planeMaterial.dispose(), [planeMaterial])

  return (
    <group position={[0, y, 0]}>
      {plane && (
        <mesh
          geometry={planeGeometry}
          material={planeMaterial}
          rotation={[-Math.PI / 2, 0, 0]}
          renderOrder={spatialDepth.layer.ground}
        />
      )}
      <lineSegments
        geometry={lines}
        material={lineMaterial}
        renderOrder={spatialDepth.layer.ground}
      />
    </group>
  )
}
