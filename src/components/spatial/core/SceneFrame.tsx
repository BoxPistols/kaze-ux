import CloseIcon from '@mui/icons-material/Close'
import OpenInFullIcon from '@mui/icons-material/OpenInFull'
import {
  Box,
  Dialog,
  Stack,
  Typography,
  useTheme,
  type SxProps,
  type Theme,
} from '@mui/material'
import {
  Suspense,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'

import { Button } from '@/components/ui/Button'
import { IconButton } from '@/components/ui/icon-button'
import { useDsMessages } from '@/locale/DsLocaleProvider'
import { spatialDuration } from '@/themes/spatialTokens'
import type {
  DataEncoding,
  RenderTier,
  SceneState,
  SpatialIntent,
  SpatialItem,
  SpatialViewApi,
  ViewMode,
} from '@/types/spatial'

import { useCanvasSlot } from './hooks/useCanvasSlot'
import { useIdleReady } from './hooks/useIdleReady'
import { useInViewport } from './hooks/useInViewport'
import { usePageVisible } from './hooks/usePageVisible'
import { useRenderTier } from './hooks/useRenderTier'
import {
  useSceneSelection,
  type SceneSelection,
} from './hooks/useSceneSelection'
import { useSpatialReducedMotion } from './hooks/useSpatialReducedMotion'
import { useViewModePreference } from './hooks/useViewModePreference'
import {
  tierAtLeast,
  tierCanvasOptions,
  tierStatusKey,
  type TierCanvasOptions,
} from './renderTier'
import { SceneErrorBoundary } from './SceneErrorBoundary'
import { SceneObjectList, type SceneObjectListColumn } from './SceneObjectList'
import { createSceneTheme, type SceneTheme } from './sceneTheme'
import { useSpatialSettings } from './spatialSettings'
import { ViewModeToggle } from './ViewModeToggle'

/** renderSpatial に渡す文脈。runtime（three）はここから値を読む */
export interface SceneRenderContext {
  intent: SpatialIntent
  /** ページに埋め込んでいるか（全画面の Dialog の中では false） */
  embedded: boolean
  fullscreen: boolean
  tier: RenderTier
  /** canvas の dpr・antialias・powerPreference */
  canvas: TierCanvasOptions
  reducedMotion: boolean
  sceneTheme: SceneTheme
  /** canvas の枠の id（SceneCanvas が同じ id で枠を取れば 1 枠のまま） */
  budgetId: string
  /** 画面内かつタブが見えているか。false の間は frameloop を止める */
  active: boolean
  /** 選択（data のみ。decor では常に null） */
  selection: SceneSelection
  /** canvas ができて 1 枚目を描いたら呼ぶ */
  onReady: () => void
  /** WebGL の context が失われたら呼ぶ */
  onLost: () => void
  /**
   * fps が落ちて段を下げた結果、WebGL で描かなくなったら呼ぶ
   * （SceneCanvas の onDeclined に渡す）。殻は平面・静止画へ戻す
   */
  onDeclined: () => void
  /** 操作領域（SceneViewport の describedBy）に添える要約の id。decor では undefined */
  describedBy?: string
}

interface SceneFrameCommon {
  /** 立体を描く。lazy な runtime をここで返す（Suspense と ErrorBoundary で包む） */
  renderSpatial: (ctx: SceneRenderContext) => ReactNode
  sx?: SxProps<Theme>
}

export interface SceneFrameDataProps extends SceneFrameCommon {
  intent: 'data'
  encoding: DataEncoding
  /** 図の名前（見出し・一覧の caption・操作領域の名前） */
  title: string
  /** 何が読み取れるかの要約。立体でも平面でも必ず出す */
  summary: ReactNode
  items: readonly SpatialItem[]
  /** 表示の切り替えを保存する画面の id（'kaze:view-mode:<viewId>'） */
  viewId: string
  /** 平面の表示（既定）。立体が使えないときもこれを出す */
  flat: ReactNode
  embedded?: boolean
  api?: SpatialViewApi | null
  selectedId?: string | null
  onSelect?: (id: string | null) => void
  /**
   * 立体にする時機。
   * - choice（既定）: 利用者が「立体」を選んだとき
   * - auto: tier が medium 以上・画面内・idle のとき自動で（progress 用。切り替えは出さない）
   */
  activation?: 'choice' | 'auto'
  /** 並べる表示 */
  modes?: readonly ViewMode[]
  /** 立体にホバー・フォーカスしたとき（runtime を先読みする） */
  onPrefetch?: () => void
  /** 見出しの横に足すもの（凡例・ViewControls など） */
  toolbar?: ReactNode
  /** 一覧に足す列 */
  listColumns?: readonly SceneObjectListColumn[]
  formatValue?: (item: SpatialItem) => string
  /** 一覧の高さの上限（表モード以外） */
  listMaxHeight?: number | string
  /** 見出しの要素。既定は h3 */
  titleComponent?: 'h2' | 'h3' | 'h4'
  /** 図の高さ（平面・立体で同じ寸法を予約する） */
  height?: number | string
}

export interface SceneFrameDecorProps extends SceneFrameCommon {
  intent: 'decor'
  /** 静止画。寸法を予約し、立体が使えないときはこれだけを出す */
  poster: ReactNode
  /** 呼ぶ側の追加の条件（LP のヒーローだけ等） */
  enabled?: boolean
}

export type SceneFrameProps = SceneFrameDataProps | SceneFrameDecorProps

/**
 * 立体の器。情報（data）と意匠（decor）を型で分け、状態を
 * data-scene-state（flat / loading / ready / fallback / lost）に出す。
 *
 * - data: 既定は平面。要約と SceneObjectList（DOM の等価物）を必ず出す。
 *   立体が使えなければ理由を添えて平面のまま。「大きく開く」で全画面にし、
 *   その中では協調ジェスチャーを外す
 * - decor: aria-hidden・presentation・pointer-events: none。静止画で寸法を
 *   予約し、条件（tier が medium 以上・画面内・idle・動きを減らさない）を
 *   満たしたときだけ立体にする
 *
 * どちらも Suspense と ErrorBoundary で包み、失敗・context の喪失では
 * 平面・静止画へ戻す。平面と立体の切り替えは 180ms で溶かす（reduced では即時）。
 */
export const SceneFrame = (props: SceneFrameProps) =>
  props.intent === 'data' ? (
    <DataSceneFrame {...props} />
  ) : (
    <DecorSceneFrame {...props} />
  )

/** 立体の段階（読み込み中 → 描けた / 失われた / 失敗 / 段を下げて描かない） */
type Phase = 'loading' | 'ready' | 'lost' | 'error' | 'declined'

/** 立体の層を外す段階（平面・静止画へ戻す） */
const isDown = (phase: Phase) =>
  phase === 'lost' || phase === 'error' || phase === 'declined'

const useScenePhase = (resetOn: unknown) => {
  const [phase, setPhase] = useState<Phase>('loading')
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    setPhase('loading')
  }, [resetOn])
  const onReady = useCallback(
    () => setPhase((p) => (p === 'loading' ? 'ready' : p)),
    []
  )
  const onLost = useCallback(() => setPhase('lost'), [])
  const onError = useCallback(() => setPhase('error'), [])
  const onDeclined = useCallback(() => setPhase('declined'), [])
  const retry = useCallback(() => {
    setAttempt((n) => n + 1)
    setPhase('loading')
  }, [])
  return { phase, attempt, onReady, onLost, onError, onDeclined, retry }
}

/**
 * 一度条件を満たしたら、外れても true のまま（reset が true の間は false に戻す）。
 * 画面外に出るたびに runtime を外すと、戻るたびに WebGL の context を作り直し、
 * 意匠の動きも最初から再生してしまう。画面外の間は SceneCanvas が
 * frameloop を止めるので、付けたままでよい
 */
const useLatch = (condition: boolean, reset = false) => {
  const [latched, setLatched] = useState(false)
  useEffect(() => {
    if (reset) setLatched(false)
    else if (condition) setLatched(true)
  }, [condition, reset])
  return latched && !reset
}

/** 平面と立体を同じ場所に重ねる（寸法を揺らさずに溶かして切り替える） */
const layerSx = (visible: boolean, reducedMotion: boolean) => ({
  gridArea: '1 / 1',
  minWidth: 0,
  opacity: visible ? 1 : 0,
  visibility: visible ? ('visible' as const) : ('hidden' as const),
  transition: reducedMotion
    ? 'none'
    : `opacity ${spatialDuration('crossfade', false)}ms, visibility 0s linear ${visible ? 0 : spatialDuration('crossfade', false)}ms`,
})

const DataSceneFrame = ({
  encoding,
  title,
  summary,
  items,
  viewId,
  flat,
  renderSpatial,
  embedded = true,
  api,
  selectedId,
  onSelect,
  activation = 'choice',
  modes,
  onPrefetch,
  toolbar,
  listColumns,
  formatValue,
  listMaxHeight = 240,
  titleComponent = 'h3',
  height,
  sx,
}: SceneFrameDataProps) => {
  const t = useDsMessages().spatial
  const theme = useTheme()
  const rootRef = useRef<HTMLDivElement>(null)
  const summaryId = useId()
  const dialogTitleId = useId()
  const budgetId = useId()
  const { docsClickToStart } = useSpatialSettings()
  const [started, setStarted] = useState(!docsClickToStart)
  const tierResult = useRenderTier()
  const reducedMotion = useSpatialReducedMotion()
  const pref = useViewModePreference(viewId)
  const inView = useInViewport(rootRef)
  const pageVisible = usePageVisible()
  const auto = activation === 'auto'
  const idle = useIdleReady(auto)
  const [expanded, setExpanded] = useState(false)
  const selection = useSceneSelection({ items, selectedId, onSelect })
  // 画面内・idle で一度立てたら、画面外へ出ても外さない（auto）
  const activated = useLatch(auto && inView && idle && started, !auto)
  const sceneTheme = useMemo(
    () => createSceneTheme(theme.palette),
    [theme.palette]
  )

  const statusKey = auto
    ? tierAtLeast(tierResult.tier, 'medium')
      ? null
      : (tierStatusKey(tierResult, 'decor') ?? 'lowPower')
    : tierStatusKey(tierResult, 'data')
  const unavailableReason = statusKey ? t.status[statusKey] : null

  // auto は docs では押すまで起動しない（choice は「立体」を押すこと自体が起動）
  const wantsSpatial = auto ? activated : pref.mode === 'spatial'
  const canSpatial = wantsSpatial && !unavailableReason
  const { phase, attempt, onReady, onLost, onError, onDeclined, retry } =
    useScenePhase(canSpatial)
  // 段を下げて描かなくなったら、canvas の枠も手放す（他の図に譲る）
  const slot = useCanvasSlot(
    budgetId,
    'data',
    canSpatial && phase !== 'declined'
  )

  const state: SceneState = !wantsSpatial
    ? 'flat'
    : !canSpatial ||
        slot === 'denied' ||
        phase === 'error' ||
        phase === 'declined'
      ? 'fallback'
      : phase === 'lost'
        ? 'lost'
        : slot === 'granted' && phase === 'ready'
          ? 'ready'
          : 'loading'
  const showSpatial = canSpatial && slot === 'granted' && !isDown(phase)

  // 全画面の中で失われた・失敗したら、全画面も閉じる（再試行で勝手に開かない）
  useEffect(() => {
    if (isDown(phase)) setExpanded(false)
  }, [phase])

  const ctx = (fullscreen: boolean): SceneRenderContext => ({
    intent: 'data',
    embedded: fullscreen ? false : embedded,
    fullscreen,
    tier: tierResult.tier,
    canvas: tierCanvasOptions(tierResult.tier),
    reducedMotion,
    sceneTheme,
    budgetId,
    active: fullscreen || (inView && pageVisible),
    selection,
    onReady,
    onLost,
    onDeclined,
    describedBy: summaryId,
  })

  // auto（progress）は平面の図が既定の表示なので、立体を使えない理由は出さない。
  // 知らせるのは、立体が途中で失われた・失敗したときだけ
  const statusText =
    state === 'lost' || phase === 'error'
      ? t.status.lost
      : auto
        ? null
        : wantsSpatial && unavailableReason
          ? unavailableReason
          : // 枠が埋まっている・fps が落ちた（資源を守るため平面で描く）
            canSpatial && (slot === 'denied' || phase === 'declined')
            ? t.status.lowPower
            : null

  const list = (
    <SceneObjectList
      title={title}
      items={items}
      selectedId={selection.selectedId}
      // auto（progress）は選んでも何も変わらないので、一覧は読むだけの表にする
      onSelect={auto ? undefined : (id) => selection.select(id)}
      api={api}
      columns={listColumns}
      formatValue={formatValue}
      maxHeight={pref.mode === 'table' ? undefined : listMaxHeight}
    />
  )

  return (
    <Box
      ref={rootRef}
      data-scene-intent='data'
      data-scene-encoding={encoding}
      data-scene-state={state}
      data-scene-ready={state === 'loading' ? 'false' : 'true'}
      sx={[
        { display: 'flex', flexDirection: 'column', gap: 1.5 },
        ...(Array.isArray(sx) ? sx : sx ? [sx] : []),
      ]}>
      <Stack
        direction='row'
        spacing={1}
        useFlexGap
        sx={{ alignItems: 'flex-start', flexWrap: 'wrap' }}>
        <Box sx={{ flex: '1 1 240px', minWidth: 0 }}>
          <Typography variant='subtitle1' component={titleComponent}>
            {title}
          </Typography>
          <Typography
            id={summaryId}
            variant='body2'
            color='text.secondary'
            component='div'>
            {summary}
          </Typography>
        </Box>
        {!auto && (
          <ViewModeToggle
            value={pref.mode}
            modes={modes}
            onChange={pref.setMode}
            onIntent={onPrefetch}
            unavailableReason={
              unavailableReason ?? (pref.narrow ? t.viewMode.unavailable : null)
            }
          />
        )}
        {/* 全画面の間も外さない（閉じたときにフォーカスをここへ戻す） */}
        {state === 'ready' && (
          <IconButton
            size='small'
            variant='outlined'
            color='inherit'
            aria-label={t.controls.expand}
            tooltip={t.controls.expand}
            onClick={() => setExpanded(true)}>
            <OpenInFullIcon />
          </IconButton>
        )}
        {auto && !started && !unavailableReason && (
          <Button variant='outline' size='sm' onClick={() => setStarted(true)}>
            {t.viewMode.spatial}
          </Button>
        )}
        {toolbar}
      </Stack>

      {pref.mode === 'table' && !auto ? (
        list
      ) : (
        <>
          <Box
            sx={{ display: 'grid', position: 'relative', minHeight: height }}>
            <Box
              data-scene-layer='flat'
              aria-hidden={state === 'ready' ? true : undefined}
              sx={layerSx(state !== 'ready', reducedMotion)}>
              {flat}
            </Box>
            {showSpatial && !expanded && (
              <Box
                data-scene-layer='spatial'
                sx={layerSx(phase === 'ready', reducedMotion)}>
                <SceneErrorBoundary
                  fallback={null}
                  onError={onError}
                  resetKey={attempt}>
                  <Suspense fallback={null}>
                    <Box key={attempt} sx={{ height: '100%' }}>
                      {renderSpatial(ctx(false))}
                    </Box>
                  </Suspense>
                </SceneErrorBoundary>
              </Box>
            )}
          </Box>
          {statusText && (
            <Stack
              direction='row'
              spacing={1}
              sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
              <Typography
                role='status'
                variant='caption'
                color='text.secondary'>
                {statusText}
              </Typography>
              {(state === 'lost' || phase === 'error') && (
                <Button variant='outline' size='sm' onClick={retry}>
                  {t.status.retry}
                </Button>
              )}
            </Stack>
          )}
          {list}
        </>
      )}

      <Dialog
        fullScreen
        open={expanded && showSpatial}
        onClose={() => setExpanded(false)}
        aria-labelledby={dialogTitleId}>
        <Stack sx={{ height: '100%' }}>
          <Stack
            direction='row'
            sx={{ alignItems: 'center', px: 2, py: 1, gap: 1 }}>
            <Typography
              id={dialogTitleId}
              variant='subtitle1'
              component='h2'
              sx={{ flex: 1, minWidth: 0 }}>
              {title}
            </Typography>
            <IconButton
              size='small'
              variant='ghost'
              color='inherit'
              aria-label={t.controls.close}
              tooltip={t.controls.close}
              onClick={() => setExpanded(false)}>
              <CloseIcon />
            </IconButton>
          </Stack>
          <Box sx={{ flex: 1, minHeight: 0, position: 'relative' }}>
            {expanded && (
              <SceneErrorBoundary
                fallback={flat}
                onError={onError}
                resetKey={attempt}>
                <Suspense fallback={flat}>{renderSpatial(ctx(true))}</Suspense>
              </SceneErrorBoundary>
            )}
          </Box>
        </Stack>
      </Dialog>
    </Box>
  )
}

const DecorSceneFrame = ({
  poster,
  renderSpatial,
  enabled = true,
  sx,
}: SceneFrameDecorProps) => {
  const t = useDsMessages().spatial
  const theme = useTheme()
  const rootRef = useRef<HTMLDivElement>(null)
  const budgetId = useId()
  const { tier } = useRenderTier()
  const reducedMotion = useSpatialReducedMotion()
  const { docsClickToStart } = useSpatialSettings()
  const [started, setStarted] = useState(!docsClickToStart)
  const inView = useInViewport(rootRef)
  const pageVisible = usePageVisible()
  const allowed = enabled && tierAtLeast(tier, 'medium') && !reducedMotion
  const idle = useIdleReady(allowed && started)
  // 画面内・idle で一度立てたら、画面外へ出ても外さない（5 秒の動きを数え直さない）
  const wants = useLatch(allowed && started && inView && idle, !allowed)
  const { phase, onReady, onLost, onError, onDeclined } = useScenePhase(wants)
  const slot = useCanvasSlot(budgetId, 'decor', wants && phase !== 'declined')
  const selection = useSceneSelection({ items: EMPTY_ITEMS })
  const sceneTheme = useMemo(
    () => createSceneTheme(theme.palette),
    [theme.palette]
  )

  const state: SceneState = !allowed
    ? 'fallback'
    : !wants
      ? 'flat'
      : slot === 'denied' || isDown(phase)
        ? 'fallback'
        : slot === 'granted' && phase === 'ready'
          ? 'ready'
          : 'loading'
  const showSpatial = wants && slot === 'granted' && !isDown(phase)

  const ctx: SceneRenderContext = {
    intent: 'decor',
    embedded: true,
    fullscreen: false,
    tier,
    canvas: tierCanvasOptions(tier),
    reducedMotion,
    sceneTheme,
    budgetId,
    active: inView && pageVisible,
    selection,
    onReady,
    onLost,
    onDeclined,
  }

  return (
    <Box
      sx={[
        { position: 'relative' },
        ...(Array.isArray(sx) ? sx : sx ? [sx] : []),
      ]}>
      <Box
        ref={rootRef}
        aria-hidden='true'
        role='presentation'
        data-scene-intent='decor'
        data-scene-state={state}
        data-scene-ready={state === 'loading' ? 'false' : 'true'}
        sx={{ display: 'grid', pointerEvents: 'none', userSelect: 'none' }}>
        <Box sx={layerSx(state !== 'ready', reducedMotion)}>{poster}</Box>
        {showSpatial && (
          <Box sx={layerSx(phase === 'ready', reducedMotion)}>
            <SceneErrorBoundary fallback={null} onError={onError}>
              <Suspense fallback={null}>{renderSpatial(ctx)}</Suspense>
            </SceneErrorBoundary>
          </Box>
        )}
      </Box>
      {allowed && !started && (
        // docs では押すまで起動しない。意匠の外に置く（意匠は aria-hidden）
        <Box sx={{ position: 'absolute', right: 8, bottom: 8 }}>
          <Button variant='outline' size='sm' onClick={() => setStarted(true)}>
            {t.viewMode.spatial}
          </Button>
        </Box>
      )}
    </Box>
  )
}

const EMPTY_ITEMS: readonly SpatialItem[] = []
