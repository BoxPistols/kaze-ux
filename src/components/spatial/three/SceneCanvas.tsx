/**
 * SceneCanvas — DS の WebGL canvas の外枠
 *
 * three を描くときは必ずこれを通す。ここで次を一括して守る。
 * - frameloop は demand（操作・補間があるときだけ描く）。画面外・タブが
 *   隠れているときは never にして描画を止める
 * - トーンマッピングは spatialLight.toneMapping に従う。data は flat
 *   （無照明・トーンマッピングなし。状態色をそのまま見せる）、decor だけ ACESFilmic
 * - dpr・antialias・powerPreference は描画の段（RenderTier）から決める
 * - 同時に生かす canvas は canvasBudget の枠の中（取れなければ fallback）
 * - fps が下限（frameRateFloor）を sustainMs 下回り続けたら 1 段下げる。
 *   下げた段がこの intent を WebGL で描かない段なら onDeclined で殻に知らせる
 *   （殻は平面・静止画へ戻す。知らせないと立体の層が空のまま残る）
 * - context lost を受けたら fallback を重ね、onLost で殻に知らせる（読み上げは殻）。
 *   restored で描き直す
 * - 外れるときは lost の購読を外す。context は fiber が Canvas の unmount で
 *   手放す（forceContextLoss）。StrictMode の仮の unmount では外さない
 *
 * canvas 自体は aria-hidden。等価な DOM（一覧・表・読み上げ）は殻が持つ。
 */

import { Canvas, useFrame, useThree, type RootState } from '@react-three/fiber'
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react'

import {
  spatialCamera,
  spatialDecor,
  spatialLight,
  spatialTier,
} from '@/themes/spatialTokens'
import type { RenderTier, SceneState, SpatialIntent } from '@/types/spatial'

import { useCanvasSlot } from '../core/hooks/useCanvasSlot'
import { useInViewport } from '../core/hooks/useInViewport'
import { usePageVisible } from '../core/hooks/usePageVisible'
import { downgradeTier, tierCanvasOptions } from '../core/renderTier'

/** Canvas に渡す設定（純関数で決め、検査できるようにする） */
export interface SceneCanvasConfig {
  /** true でトーンマッピングなし（data） */
  flat: boolean
  frameloop: 'demand' | 'never'
  dpr: [number, number]
  gl: {
    antialias: boolean
    powerPreference: WebGLPowerPreference
    alpha: true
    preserveDrawingBuffer: false
  }
}

/** intent と段と「いま描いてよいか」から、Canvas の設定を決める */
export const sceneCanvasConfig = (
  intent: SpatialIntent,
  tier: RenderTier,
  running: boolean
): SceneCanvasConfig => {
  const options = tierCanvasOptions(tier)
  return {
    flat: spatialLight.toneMapping[intent] === 'none',
    frameloop: running ? 'demand' : 'never',
    dpr: options.dpr,
    gl: {
      antialias: options.antialias,
      powerPreference: options.powerPreference,
      alpha: true,
      preserveDrawingBuffer: false,
    },
  }
}

/** この段で intent を WebGL で描くか */
export const tierDrawsWebGL = (tier: RenderTier, intent: SpatialIntent) =>
  spatialTier.tiers[tier][intent] === 'webgl'

/** 描画の最大の fps（間引かない描画の基準） */
const DISPLAY_FPS = 60

/**
 * 格下げの下限の fps。decor は spatialDecor.fps に間引いて描くので、
 * 下限も同じ割合で下げる（30fps に間引いた絵を 24fps と比べると、少しの
 * 揺れで格下げしてしまう）
 */
export const frameRateFloor = (intent: SpatialIntent) =>
  intent === 'decor'
    ? (spatialTier.downgrade.minFps * spatialDecor.fps) / DISPLAY_FPS
    : spatialTier.downgrade.minFps

export interface FrameRateGuardOptions {
  minFps?: number
  sustainMs?: number
  /**
   * これより長い間隔は「止まっていた」とみなし、数え直す（ms）。
   * demand では操作の無い間は描かないので、間隔だけで fps を測ると
   * 止まっていた時間まで遅さに数えてしまう
   */
  gapMs?: number
}

/**
 * 描いた間隔から fps を見張る。続けて描いている区間が sustainMs に達したとき、
 * その区間の fps が minFps 未満なら true を返す（1 段下げる合図）。
 *
 * drei の PerformanceMonitor は描いた間隔をそのまま平均するため、
 * frameloop='demand' では止まっている時間を遅さと取り違えて格下げしてしまう。
 * そこで間隔が gapMs を超えたら区間を切る、この見張りを使う。
 */
export const createFrameRateGuard = ({
  minFps = spatialTier.downgrade.minFps,
  sustainMs = spatialTier.downgrade.sustainMs,
  gapMs = 250,
}: FrameRateGuardOptions = {}) => {
  let elapsed = 0
  let frames = 0
  return {
    /** 1 フレームの間隔（ms）を渡す */
    sample: (deltaMs: number): boolean => {
      if (!(deltaMs > 0) || deltaMs > gapMs) {
        elapsed = 0
        frames = 0
        return false
      }
      elapsed += deltaMs
      frames += 1
      if (elapsed < sustainMs) return false
      const fps = (frames / elapsed) * 1000
      elapsed = 0
      frames = 0
      return fps < minFps
    },
  }
}

export interface SceneCanvasProps {
  /** canvasBudget の枠の id。殻（SceneFrame）と同じ id を使ってよい */
  id: string
  intent: SpatialIntent
  /** 描画の段（殻の useRenderTier の結果） */
  tier: RenderTier
  /** 正射影（compare / shape） */
  orthographic?: boolean
  /** カメラの初期値。視点は CameraRig が置き直す */
  camera?: {
    position?: [number, number, number]
    near?: number
    far?: number
  }
  /** false の間は描かない（docs で押すまで起動しないときなど） */
  active?: boolean
  /** 枠が取れない・context を失った・段が足りないときに出す（平面表示か静止画） */
  fallback?: ReactNode
  /** 最初の context ができた */
  onReady?: () => void
  /** context を失った（殻は平面表示へ戻し、読み上げで知らせる） */
  onLost?: () => void
  /** context が戻った */
  onRestored?: () => void
  /** fps が続けて落ちて段を下げた */
  onTierChange?: (tier: RenderTier) => void
  /**
   * 段を下げた結果、この intent を WebGL で描かなくなった。
   * 殻は平面（data）か静止画（decor）へ戻す
   */
  onDeclined?: () => void
  /** 枠が取れなかった（data に譲った decor を含む） */
  onDenied?: () => void
  className?: string
  style?: CSSProperties
  children?: ReactNode
}

/** 描いてよくなった瞬間に 1 枚描く（demand は頼まれるまで描かない） */
const FrameloopSync = ({ running }: { running: boolean }) => {
  const invalidate = useThree((s) => s.invalidate)
  useEffect(() => {
    if (running) invalidate()
  }, [running, invalidate])
  return null
}

const FrameRateWatch = ({
  minFps,
  onDecline,
}: {
  minFps: number
  onDecline: () => void
}) => {
  const guard = useMemo(() => createFrameRateGuard({ minFps }), [minFps])
  useFrame((_, delta) => {
    if (guard.sample(delta * 1000)) onDecline()
  })
  return null
}

const FILL: CSSProperties = { position: 'absolute', inset: 0 }

export const SceneCanvas = ({
  id,
  intent,
  tier,
  orthographic = false,
  camera,
  active = true,
  fallback = null,
  onReady,
  onLost,
  onRestored,
  onTierChange,
  onDeclined,
  onDenied,
  className,
  style,
  children,
}: SceneCanvasProps) => {
  const wrapperRef = useRef<HTMLDivElement>(null)
  const inView = useInViewport(wrapperRef)
  const visible = usePageVisible()
  const [effectiveTier, setEffectiveTier] = useState(tier)
  const [lost, setLost] = useState(false)
  const [ready, setReady] = useState(false)

  // 殻から段が変わったら、それに従い直す
  useEffect(() => setEffectiveTier(tier), [tier])

  const drawable = tierDrawsWebGL(effectiveTier, intent)
  const slot = useCanvasSlot(id, intent, drawable)
  const live = drawable && slot === 'granted'
  const running = active && inView && visible && !lost
  const config = sceneCanvasConfig(intent, effectiveTier, running)

  // 最新の callback は ref で読む
  const callbacks = useRef({
    onReady,
    onLost,
    onRestored,
    onTierChange,
    onDeclined,
  })
  callbacks.current = { onReady, onLost, onRestored, onTierChange, onDeclined }

  // 自分で段を下げたら殻に知らせる（殻から渡された段に従っただけなら知らせない）
  useEffect(() => {
    if (effectiveTier === tier) return
    callbacks.current.onTierChange?.(effectiveTier)
    if (!tierDrawsWebGL(effectiveTier, intent)) callbacks.current.onDeclined?.()
    // tier・intent が変わっただけでは知らせない（effectiveTier の変化だけを見る）
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [effectiveTier])

  useEffect(() => {
    if (slot === 'denied') onDenied?.()
  }, [slot, onDenied])

  // context の後始末。外れたあと（StrictMode の仮の unmount ではないこと）に手放す
  const glRef = useRef<RootState['gl'] | null>(null)
  const detachRef = useRef<(() => void) | null>(null)
  const liveRef = useRef(false)
  liveRef.current = live
  const mountedRef = useRef(false)
  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])
  useEffect(() => {
    if (!live) return
    return () => {
      const gl = glRef.current
      const detach = detachRef.current
      globalThis.setTimeout(() => {
        // StrictMode の仮の unmount なら、すぐ付け直されている
        if (mountedRef.current && liveRef.current) return
        // 自分で手放す context lost を「失った」と取り違えない
        detach?.()
        if (detachRef.current === detach) detachRef.current = null
        if (glRef.current === gl) glRef.current = null
        // context 自体は fiber が Canvas の unmount で手放す（forceContextLoss）。
        // ここでも呼ぶと二重になり、ブラウザが「loseContext: context already
        // lost」と警告する（実機で確認）ので、購読を外すだけにする
      }, 0)
    }
  }, [live])

  const handleCreated = useCallback((state: RootState) => {
    detachRef.current?.()
    glRef.current = state.gl
    const canvas = state.gl.domElement
    const handleLost = (event: Event) => {
      // 既定の動作を止めると、ブラウザが context を戻せる
      event.preventDefault()
      setLost(true)
      callbacks.current.onLost?.()
    }
    const handleRestored = () => {
      setLost(false)
      state.invalidate()
      callbacks.current.onRestored?.()
    }
    canvas.addEventListener('webglcontextlost', handleLost)
    canvas.addEventListener('webglcontextrestored', handleRestored)
    detachRef.current = () => {
      canvas.removeEventListener('webglcontextlost', handleLost)
      canvas.removeEventListener('webglcontextrestored', handleRestored)
    }
    setReady(true)
    callbacks.current.onReady?.()
  }, [])

  const handleDecline = useCallback(() => {
    setEffectiveTier((current) => downgradeTier(current))
  }, [])

  const state: SceneState =
    !drawable || slot === 'denied'
      ? 'fallback'
      : lost
        ? 'lost'
        : ready && live
          ? 'ready'
          : 'loading'
  const showFallback = state !== 'ready'
  const perspectiveCamera = {
    fov: spatialCamera.fov,
    near: camera?.near ?? 0.1,
    far: camera?.far ?? 1000,
    position: camera?.position ?? ([0, 0, 10] as [number, number, number]),
  }

  return (
    <div
      ref={wrapperRef}
      className={className}
      data-scene-state={state}
      data-render-tier={effectiveTier}
      style={{ position: 'relative', width: '100%', height: '100%', ...style }}>
      {live && (
        <Canvas
          aria-hidden
          style={FILL}
          flat={config.flat}
          frameloop={config.frameloop}
          dpr={config.dpr}
          gl={config.gl}
          orthographic={orthographic}
          camera={
            orthographic
              ? {
                  near: perspectiveCamera.near,
                  far: perspectiveCamera.far,
                  position: perspectiveCamera.position,
                }
              : perspectiveCamera
          }
          onCreated={handleCreated}>
          <FrameloopSync running={running} />
          {running && (
            <FrameRateWatch
              minFps={frameRateFloor(intent)}
              onDecline={handleDecline}
            />
          )}
          {children}
        </Canvas>
      )}
      {showFallback && fallback !== null && (
        <div style={FILL} data-scene-fallback=''>
          {fallback}
        </div>
      )}
    </div>
  )
}
