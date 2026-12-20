import { vi } from 'vitest'

import type {
  CameraChangeReason,
  CameraState,
  SpatialNavigation,
  SpatialViewApi,
} from '@/types/spatial'

export const HOME: CameraState = {
  pitch: 0,
  bearing: 0,
  zoom: 1,
  center: [0, 0],
}

/** テスト用の SpatialViewApi。emitMoveEnd で動き終わりを起こす */
export const createFakeApi = (
  navigation: SpatialNavigation = 'orbit',
  initial: CameraState = HOME
) => {
  let camera = initial
  const listeners = new Set<
    (camera: CameraState, reason: CameraChangeReason) => void
  >()
  const emitMoveEnd = (
    next: Partial<CameraState>,
    reason: CameraChangeReason
  ) => {
    camera = { ...camera, ...next }
    for (const l of [...listeners]) l(camera, reason)
  }
  const api = {
    navigation,
    projection: 'orthographic',
    getCamera: () => camera,
    setCamera: vi.fn(),
    zoomBy: vi.fn(),
    rotateBy: vi.fn(),
    pitchBy: vi.fn(),
    panBy: vi.fn(),
    resetNorth: vi.fn(),
    resetView: vi.fn(),
    frame: vi.fn(),
    onMoveEnd: (
      l: (camera: CameraState, reason: CameraChangeReason) => void
    ) => {
      listeners.add(l)
      return () => {
        listeners.delete(l)
      }
    },
  } satisfies SpatialViewApi
  return { api, emitMoveEnd, listenerCount: () => listeners.size }
}

/** matchMedia を差し替える。queries に当たるものだけ matches: true */
export const stubMatchMedia = (queries: readonly string[] = []) => {
  vi.stubGlobal(
    'matchMedia',
    vi.fn((query: string) => ({
      matches: queries.includes(query),
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      onchange: null,
      dispatchEvent: vi.fn(),
    }))
  )
}
