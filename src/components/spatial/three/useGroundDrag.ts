/**
 * useGroundDrag — 立体の中の物を地面の平面に沿ってドラッグする
 *
 * - ポインタの位置を地面に平行な平面（物の底の高さ）へ投影して動かす
 * - 遊び: マウス・ペン 3px、タッチ 8px（spatialInput.pointerSlop）。
 *   タッチは長押し 500ms（spatialInput.longPress）で始める（1 本指のスクロールと取り合わない）
 * - Shift で動きの大きい方の軸に固定、Alt で高さ方向、Alt + Shift で吸着を外す
 * - Esc で元の位置へ戻す
 * - 端（32px）に寄せると、最大 600px/s で視点を自動でパンする（spatialInput.edgePan）
 *
 * 物を押したら、視点の操作（camera-controls）には渡さない（同じ要素の後続の
 * リスナーを止める）。押しただけ（遊びの内）ならクリックとして扱う。
 *
 * 判定の計算（resolveGroundDrag / dragSlopOf / edgePanVelocity）は純関数で、
 * 単体で検査できる。
 */

import { useThree, type ThreeEvent } from '@react-three/fiber'
import { useCallback, useEffect, useRef } from 'react'
import { Plane, Raycaster, Vector2, Vector3 } from 'three'

import { spatialInput } from '@/themes/spatialTokens'
import type { SpatialViewApi } from '@/types/spatial'

/** 地面の上の位置（物の奥・左・下の角）。単位はシーンの単位 */
export interface GroundPoint {
  x: number
  y: number
  z: number
}

export interface DragModifiers {
  shiftKey: boolean
  altKey: boolean
}

/** ドラッグの動き方 */
export type GroundDragMode = 'free' | 'axis' | 'vertical' | 'unsnapped'

export const dragModeOf = ({
  shiftKey,
  altKey,
}: DragModifiers): GroundDragMode =>
  altKey && shiftKey
    ? 'unsnapped'
    : altKey
      ? 'vertical'
      : shiftKey
        ? 'axis'
        : 'free'

/** 遊び（px）。これを超えて動いたらドラッグ */
export const dragSlopOf = (pointerType: string): number =>
  pointerType === 'touch'
    ? spatialInput.pointerSlop.touch
    : spatialInput.pointerSlop.mouse

const snapTo = (value: number, grid: number) =>
  grid > 0 ? Math.round(value / grid) * grid : value

export interface ResolveGroundDragInput {
  /** 動かし始めたときの位置 */
  start: GroundPoint
  /** 床に平行な平面での移動量 */
  ground: { dx: number; dz: number }
  /** 高さ方向の移動量（vertical のとき） */
  dy: number
  modifiers: DragModifiers
  /** 吸着の格子（シーンの単位）。0 で吸着しない */
  grid: number
}

/**
 * 移動量と修飾キーから次の位置を決める（純関数）。
 * - free: 床の上で x・z とも動かし、格子に吸着
 * - axis: 動きの大きい方の軸だけ
 * - vertical: 高さだけ（床より下へは行かない）
 * - unsnapped: free と同じで、吸着しない
 */
export const resolveGroundDrag = ({
  start,
  ground,
  dy,
  modifiers,
  grid,
}: ResolveGroundDragInput): GroundPoint & { mode: GroundDragMode } => {
  const mode = dragModeOf(modifiers)
  if (mode === 'vertical') {
    return {
      mode,
      x: start.x,
      z: start.z,
      y: Math.max(0, snapTo(start.y + dy, grid)),
    }
  }
  const lockX = Math.abs(ground.dx) >= Math.abs(ground.dz)
  const dx = mode === 'axis' && !lockX ? 0 : ground.dx
  const dz = mode === 'axis' && lockX ? 0 : ground.dz
  const g = mode === 'unsnapped' ? 0 : grid
  // 吸着は動かした後の位置で（始点が格子からずれていても格子へ乗る）
  return {
    mode,
    x: snapTo(start.x + dx, g),
    y: start.y,
    z: snapTo(start.z + dz, g),
  }
}

/**
 * 端に寄せたときの自動パンの速さ（px/s、画面の向き）。
 * 端からの距離が edgePan.zone 以内で、端に近いほど速い（最大 maxSpeed）。
 */
export const edgePanVelocity = (
  point: { x: number; y: number },
  rect: { left: number; top: number; width: number; height: number },
  { zone, maxSpeed } = spatialInput.edgePan
): { vx: number; vy: number } => {
  const axis = (pos: number, start: number, length: number) => {
    const fromStart = pos - start
    const fromEnd = start + length - pos
    if (fromStart < zone) return -maxSpeed * (1 - Math.max(0, fromStart) / zone)
    if (fromEnd < zone) return maxSpeed * (1 - Math.max(0, fromEnd) / zone)
    return 0
  }
  return {
    vx: axis(point.x, rect.left, rect.width),
    vy: axis(point.y, rect.top, rect.height),
  }
}

export interface UseGroundDragOptions {
  enabled: boolean
  /** 物の今の位置（奥・左・下の角）。押したときに読む */
  getStart: (id: string) => GroundPoint | null
  /** 吸着の格子（シーンの単位） */
  grid: number
  /** 端に寄せたときに視点を動かす */
  api?: SpatialViewApi | null
  /** ドラッグを始めた */
  onStart?: (id: string) => void
  /** 動かしている間の位置（mode で吸着の有無が分かる） */
  onPreview: (id: string, point: GroundPoint, mode: GroundDragMode) => void
  /** 離した（確定） */
  onCommit: (id: string, point: GroundPoint, mode: GroundDragMode) => void
  /** Esc・ポインタの取り消し（元へ戻す） */
  onCancel: (id: string) => void
}

interface DragSession {
  id: string
  pointerId: number
  pointerType: string
  startClient: { x: number; y: number }
  start: GroundPoint
  /** 押した点（ワールド） */
  anchor: Vector3
  horizontal: Plane
  vertical: Plane
  active: boolean
  last: { x: number; y: number }
  modifiers: DragModifiers
  point: GroundPoint
  mode: GroundDragMode
  longPress: ReturnType<typeof setTimeout> | null
  frame: number | null
  frameTime: number
}

export interface GroundDrag {
  /** 物の mesh に付ける */
  onPointerDown: (id: string, e: ThreeEvent<PointerEvent>) => void
  /** 直前にドラッグしていたか（クリックで選び直さないために見る） */
  consumeDragged: () => boolean
  /** ドラッグ中か */
  isDragging: () => boolean
  /** Esc の段（cancelDrag）に渡す。取り消したら true */
  cancel: () => boolean
}

export const useGroundDrag = (options: UseGroundDragOptions): GroundDrag => {
  const camera = useThree((s) => s.camera)
  const gl = useThree((s) => s.gl)
  const invalidate = useThree((s) => s.invalidate)
  const latest = useRef(options)
  latest.current = options
  const session = useRef<DragSession | null>(null)
  const dragged = useRef(false)
  const scratch = useRef({
    raycaster: new Raycaster(),
    ndc: new Vector2(),
    hit: new Vector3(),
  })

  const project = useCallback(
    (s: DragSession) => {
      const rect = gl.domElement.getBoundingClientRect()
      const { raycaster, ndc, hit } = scratch.current
      ndc.set(
        ((s.last.x - rect.left) / Math.max(1, rect.width)) * 2 - 1,
        -((s.last.y - rect.top) / Math.max(1, rect.height)) * 2 + 1
      )
      raycaster.setFromCamera(ndc, camera)
      const mode = dragModeOf(s.modifiers)
      let dx = 0
      let dz = 0
      let dy = 0
      if (mode === 'vertical') {
        if (raycaster.ray.intersectPlane(s.vertical, hit))
          dy = hit.y - s.anchor.y
      } else if (raycaster.ray.intersectPlane(s.horizontal, hit)) {
        dx = hit.x - s.anchor.x
        dz = hit.z - s.anchor.z
      }
      const next = resolveGroundDrag({
        start: s.start,
        ground: { dx, dz },
        dy,
        modifiers: s.modifiers,
        grid: latest.current.grid,
      })
      s.point = { x: next.x, y: next.y, z: next.z }
      s.mode = next.mode
      latest.current.onPreview(s.id, s.point, s.mode)
      invalidate()
    },
    [camera, gl, invalidate]
  )

  const stopFrame = (s: DragSession) => {
    if (s.frame !== null) cancelAnimationFrame(s.frame)
    s.frame = null
  }

  const teardown = useRef<() => void>(() => {})

  const finish = useCallback(
    (outcome: 'commit' | 'cancel' | 'abort') => {
      const s = session.current
      if (!s) return
      if (s.longPress) clearTimeout(s.longPress)
      stopFrame(s)
      teardown.current()
      session.current = null
      if (!s.active) return
      dragged.current = true
      if (outcome === 'commit') latest.current.onCommit(s.id, s.point, s.mode)
      else latest.current.onCancel(s.id)
      invalidate()
    },
    [invalidate]
  )

  // 端に寄せている間は毎フレーム視点をパンする
  const tickEdgePan = useCallback(
    (now: number) => {
      const s = session.current
      if (!s || !s.active) return
      const api = latest.current.api
      const rect = gl.domElement.getBoundingClientRect()
      const { vx, vy } = edgePanVelocity(s.last, rect)
      if (!api || (vx === 0 && vy === 0)) {
        s.frame = null
        return
      }
      const dt = s.frameTime ? Math.min(0.05, (now - s.frameTime) / 1000) : 0
      s.frameTime = now
      if (dt > 0) {
        api.panBy(vx * dt, vy * dt, { durationMs: 0, reason: 'user' })
        project(s)
      }
      s.frame = requestAnimationFrame(tickEdgePan)
    },
    [gl, project]
  )

  const activate = useCallback(
    (s: DragSession) => {
      s.active = true
      dragged.current = false
      latest.current.onStart?.(s.id)
      project(s)
    },
    [project]
  )

  const onPointerDown = useCallback(
    (id: string, e: ThreeEvent<PointerEvent>) => {
      if (!latest.current.enabled || e.button !== 0) return
      const start = latest.current.getStart(id)
      if (!start) return
      if (session.current) finish('abort')
      // 視点の操作（同じ要素の後続のリスナー）に渡さない
      e.stopPropagation()
      e.nativeEvent.stopImmediatePropagation()
      dragged.current = false

      const anchor = e.point.clone()
      // 横から見るための縦の平面（視線を水平にした向きに垂直）
      const view = new Vector3()
      camera.getWorldDirection(view)
      view.y = 0
      if (view.lengthSq() < 1e-6) view.set(0, 0, -1)
      view.normalize()
      const s: DragSession = {
        id,
        pointerId: e.pointerId,
        pointerType: e.pointerType,
        startClient: { x: e.clientX, y: e.clientY },
        start,
        anchor,
        horizontal: new Plane().setFromNormalAndCoplanarPoint(
          new Vector3(0, 1, 0),
          anchor
        ),
        vertical: new Plane().setFromNormalAndCoplanarPoint(view, anchor),
        active: false,
        last: { x: e.clientX, y: e.clientY },
        modifiers: { shiftKey: e.shiftKey, altKey: e.altKey },
        point: start,
        mode: dragModeOf({ shiftKey: e.shiftKey, altKey: e.altKey }),
        longPress: null,
        frame: null,
        frameTime: 0,
      }
      session.current = s

      if (s.pointerType === 'touch') {
        s.longPress = setTimeout(() => {
          s.longPress = null
          if (session.current === s) activate(s)
        }, spatialInput.longPress)
      }

      const onMove = (ev: PointerEvent) => {
        if (ev.pointerId !== s.pointerId) return
        s.last = { x: ev.clientX, y: ev.clientY }
        s.modifiers = { shiftKey: ev.shiftKey, altKey: ev.altKey }
        if (!s.active) {
          const moved = Math.hypot(
            ev.clientX - s.startClient.x,
            ev.clientY - s.startClient.y
          )
          if (moved <= dragSlopOf(s.pointerType)) return
          // タッチは長押しの前に動いたらドラッグにしない（スクロールの意図）
          if (s.pointerType === 'touch') {
            finish('abort')
            return
          }
          activate(s)
        }
        ev.preventDefault()
        project(s)
        if (s.frame === null) {
          s.frameTime = 0
          s.frame = requestAnimationFrame(tickEdgePan)
        }
      }
      const onUp = (ev: PointerEvent) => {
        if (ev.pointerId === s.pointerId) finish('commit')
      }
      const onCancelPointer = (ev: PointerEvent) => {
        if (ev.pointerId === s.pointerId) finish('cancel')
      }
      // 埋め込みでは touch-action が pan-x pan-y なので、長押しで掴んだ後に
      // 指を動かすとブラウザがページのスクロールに取り、pointercancel で
      // ドラッグが取り消される。掴んでいる間だけ touchmove を止めて指を渡さない
      const onTouchMove = (ev: TouchEvent) => {
        if (s.active && ev.cancelable) ev.preventDefault()
      }
      const onKey = (ev: KeyboardEvent) => {
        if (ev.key === 'Escape') {
          if (!s.active) return
          ev.preventDefault()
          ev.stopPropagation()
          finish('cancel')
          return
        }
        // 修飾キーを押し替えたら、動かさなくても位置を決め直す
        if (ev.key === 'Shift' || ev.key === 'Alt') {
          s.modifiers = { shiftKey: ev.shiftKey, altKey: ev.altKey }
          if (ev.key === 'Alt') ev.preventDefault()
          if (s.active) project(s)
        }
      }
      window.addEventListener('pointermove', onMove)
      window.addEventListener('pointerup', onUp)
      window.addEventListener('pointercancel', onCancelPointer)
      if (s.pointerType === 'touch')
        window.addEventListener('touchmove', onTouchMove, { passive: false })
      window.addEventListener('keydown', onKey, { capture: true })
      window.addEventListener('keyup', onKey, { capture: true })
      teardown.current = () => {
        window.removeEventListener('pointermove', onMove)
        window.removeEventListener('pointerup', onUp)
        window.removeEventListener('pointercancel', onCancelPointer)
        window.removeEventListener('touchmove', onTouchMove)
        window.removeEventListener('keydown', onKey, { capture: true })
        window.removeEventListener('keyup', onKey, { capture: true })
        teardown.current = () => {}
      }
    },
    [camera, finish, activate, project, tickEdgePan]
  )

  // 外れるときは後始末だけ（確定も取り消しも知らせない）
  useEffect(
    () => () => {
      const s = session.current
      if (!s) return
      if (s.longPress) clearTimeout(s.longPress)
      if (s.frame !== null) cancelAnimationFrame(s.frame)
      teardown.current()
      session.current = null
    },
    []
  )

  const consumeDragged = useCallback(() => {
    const was = dragged.current
    dragged.current = false
    return was
  }, [])

  const isDragging = useCallback(() => Boolean(session.current?.active), [])

  const cancel = useCallback(() => {
    if (!session.current?.active) return false
    finish('cancel')
    return true
  }, [finish])

  return { onPointerDown, consumeDragged, isDragging, cancel }
}
