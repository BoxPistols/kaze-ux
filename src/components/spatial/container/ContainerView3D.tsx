import {
  Box,
  Typography,
  useTheme,
  type SxProps,
  type Theme,
} from '@mui/material'
import {
  lazy,
  useCallback,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from 'react'

import { useDsMessages } from '@/locale/DsLocaleProvider'
import { focusRing, focusRingColor } from '@/themes/focus'
import { spatialDepth } from '@/themes/spatialTokens'
import type { SpatialItem, SpatialViewApi, ViewMode } from '@/types/spatial'

import { useContainerMessages } from './containerMessages'
import {
  clampToBay,
  containerModel,
  resolveContainerMove,
} from './containerModel'
import { ContainerPlan2D } from './ContainerPlan2D'
import { ContainerPositionFields } from './ContainerPositionFields'
import { MoveModePanel } from './MoveModePanel'
import { useMoveMode } from './useMoveMode'
import { SceneFrame, type SceneRenderContext } from '../core/SceneFrame'
import { createSceneTheme } from '../core/sceneTheme'
import { SceneViewport } from '../core/SceneViewport'
import { fitAllAction, ViewControls } from '../core/ViewControls'
import { visuallyHiddenSx } from '../core/visuallyHidden'

import type {
  ContainerBay,
  ContainerItem,
  ContainerPosition,
} from './containerTypes'
import type { SceneObjectListColumn } from '../core/SceneObjectList'

/** runtime（three）を読む。ホバー・フォーカスの時点で先読みする */
const loadContainerScene = () => import('../three/scenes/ContainerScene')

const ContainerScene = /* @__PURE__ */ lazy(() =>
  loadContainerScene().then((m) => ({ default: m.ContainerScene }))
)

/** 平面（既定）・立体・表 */
const MODES: readonly ViewMode[] = ['flat', 'spatial', 'table']

/** 正面・側面は shape の正射影でだけ使える */
const PRESETS = ['top', 'front', 'side', 'iso'] as const

export interface ContainerView3DProps {
  /** 図の名前（見出し・表の caption・操作領域の名前） */
  title: string
  /** 荷台の内寸（cm） */
  bay: ContainerBay
  items: readonly ContainerItem[]
  /** 動かせるか（ドラッグ・移動モード・数値入力） */
  editable?: boolean
  /** 確定した位置（10cm の格子に吸着し、荷台の中へ収めた値） */
  onMove?: (id: string, position: ContainerPosition) => void
  /** 表示の切り替えを保存する画面の id */
  viewId: string
  /** 要約。省略時は積載率・個数・重なり・はみ出しから作る */
  summary?: ReactNode
  /** 見積もりの注記（どの表示でも常に出す） */
  estimateNote?: ReactNode
  /** 選んだ荷物（制御するとき） */
  selectedId?: string | null
  onSelect?: (id: string | null) => void
  /** ページに埋め込んでいるか（協調ジェスチャー）。既定は true */
  embedded?: boolean
  /** 図の高さ（平面・立体で同じ寸法を予約する） */
  height?: number
  titleComponent?: 'h2' | 'h3' | 'h4'
  sx?: SxProps<Theme>
}

const NO_OVERRIDES: Record<string, ContainerPosition> = {}

/** 押せる部品の上のキーは、その部品に任せる */
const isControlTarget = (target: EventTarget | null, host: Element) => {
  if (!(target instanceof Element)) return false
  const control = target.closest(
    'button, input, textarea, select, a[href], [role="button"]'
  )
  return control !== null && host.contains(control)
}

/** 位置で比べるための鍵（同じ内容の配列を渡し直されても上書きを消さない） */
const itemsKeyOf = (items: readonly ContainerItem[]) =>
  items
    .map((i) => `${i.id}:${i.position.x},${i.position.y},${i.position.z}`)
    .join('|')

/**
 * 積み付けを形と配置で見る（data / shape）。
 *
 * 既定は平面（上から・横からの 2 面図）。利用者が「立体」を選んだときだけ
 * three の runtime（ContainerScene）を遅延で読み、等角の正射影で描く。
 * どの表示でも要約・見積もりの注記・DOM の一覧を出す。
 *
 * editable のとき、荷物は 3 つの経路で動かせる（どれも同じ確定の規則）。
 * - ドラッグ（立体。床に沿って、Shift で軸固定、Alt で高さ）
 * - 移動モード（Enter → 矢印・PageUp/PageDown → Enter / Esc。操作メニューのボタンでも同じ）
 * - 一覧の数値入力
 * 確定時に 10cm の格子へ吸着し、荷台の中へ収める。重なるなら確定しない。
 */
export const ContainerView3D = ({
  title,
  bay,
  items,
  editable = false,
  onMove,
  viewId,
  summary,
  estimateNote,
  selectedId: controlledSelected,
  onSelect,
  embedded = true,
  height = 360,
  titleComponent,
  sx,
}: ContainerView3DProps) => {
  const theme = useTheme()
  const spatialT = useDsMessages().spatial
  const t = useContainerMessages()
  const hintId = useId()
  const sceneTheme = useMemo(
    () => createSceneTheme(theme.palette),
    [theme.palette]
  )

  // 確定した位置（呼ぶ側が items を更新しないときもここで保つ）
  const itemsKey = itemsKeyOf(items)
  const [overrides, setOverrides] = useState<{
    key: string
    positions: Record<string, ContainerPosition>
  }>({ key: itemsKey, positions: {} })
  const positions = useMemo(
    () => (overrides.key === itemsKey ? overrides.positions : NO_OVERRIDES),
    [overrides, itemsKey]
  )
  const committed = useMemo(
    () =>
      items.map((item) =>
        positions[item.id] ? { ...item, position: positions[item.id] } : item
      ),
    [items, positions]
  )

  // 動かしている間の位置（移動モード・ドラッグ）
  const [draft, setDraft] = useState<{
    id: string
    position: ContainerPosition
  } | null>(null)
  const display = useMemo(
    () =>
      draft
        ? committed.map((item) =>
            item.id === draft.id ? { ...item, position: draft.position } : item
          )
        : committed,
    [committed, draft]
  )
  const model = useMemo(
    () => containerModel({ bay, items: display, messages: t }),
    [bay, display, t]
  )

  // 選択（制御しないときは内部で持つ）
  const [internalSelected, setInternalSelected] = useState<string | null>(null)
  const selectedId =
    controlledSelected !== undefined ? controlledSelected : internalSelected
  const select = useCallback(
    (id: string | null) => {
      if (controlledSelected === undefined) setInternalSelected(id)
      onSelect?.(id)
    },
    [controlledSelected, onSelect]
  )

  // 読み上げ（同じ文が続いても読むよう、ゼロ幅の空白を交互に足す）
  const [announcement, setAnnouncement] = useState('')
  const announce = useCallback((message: string) => {
    setAnnouncement((prev) =>
      prev.replace(/\u200b$/, '') === message && !prev.endsWith('\u200b')
        ? `${message}\u200b`
        : message
    )
  }, [])

  const [api, setApi] = useState<SpatialViewApi | null>(null)
  const apiRef = useRef<SpatialViewApi | null>(null)
  apiRef.current = api
  const getBearing = useCallback(
    () => apiRef.current?.getCamera().bearing ?? 0,
    []
  )

  const applyCommit = useCallback(
    (id: string, position: ContainerPosition) => {
      setOverrides((prev) => ({
        key: itemsKey,
        positions: {
          ...(prev.key === itemsKey ? prev.positions : {}),
          [id]: position,
        },
      }))
      onMove?.(id, position)
    },
    [itemsKey, onMove]
  )

  /** ドラッグ・数値入力の確定。重なるなら確定せずに読み上げる */
  const commitMove = useCallback(
    (id: string, position: ContainerPosition) => {
      const item = committed.find((i) => i.id === id)
      if (!item) return false
      const result = resolveContainerMove(item, position, committed, bay)
      if (!result.ok) {
        announce(spatialT.move.blocked)
        return false
      }
      applyCommit(id, result.position)
      const { x, y, z } = result.position
      announce(spatialT.announce.move(item.label, t.position(x, y, z)))
      return true
    },
    [committed, bay, applyCommit, announce, spatialT, t]
  )

  const moveMode = useMoveMode({
    bay,
    items: committed,
    selectedId,
    enabled: editable,
    onCommit: applyCommit,
    onDraft: setDraft,
    announce,
    messages: {
      container: t,
      moved: spatialT.announce.move,
      blocked: spatialT.move.blocked,
    },
    getBearing,
  })
  const movingId = moveMode.movingId ?? draft?.id ?? null

  // ドラッグ（立体）
  const dragHandlers = {
    onDragStart: (id: string) => {
      if (moveMode.movingId) moveMode.cancel()
      select(id)
    },
    onDragPreview: (id: string, position: ContainerPosition) => {
      const item = committed.find((i) => i.id === id)
      if (!item) return
      setDraft({ id, position: clampToBay(position, item.size, bay) })
    },
    onDragCommit: (id: string, position: ContainerPosition) => {
      setDraft(null)
      commitMove(id, position)
    },
    onDragCancel: (id: string) => {
      setDraft(null)
      const item = committed.find((i) => i.id === id)
      if (item) announce(t.move.cancelled(item.label))
    },
  }

  const labelOf = (id: string | null) =>
    id ? (model.items.find((item) => item.id === id)?.label ?? null) : null

  // 平面の操作面（] / [ で選び、Enter で動かす）
  const order = model.spatialItems
  const step = (dir: 1 | -1) => {
    if (order.length === 0) return
    const index = order.findIndex((item) => item.id === selectedId)
    const next =
      index < 0
        ? dir > 0
          ? 0
          : order.length - 1
        : (index + dir + order.length) % order.length
    const target = order[next]
    select(target.id)
    // 平面の操作面には立体の SceneViewport の読み上げが無いので、ここで知らせる
    announce(spatialT.announce.selected(target.label))
  }
  const onFlatKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.nativeEvent.isComposing || e.keyCode === 229) return
    if (e.target !== e.currentTarget) return
    if (editable && moveMode.handleKey(e)) {
      e.preventDefault()
      return
    }
    if (e.key === ']') {
      e.preventDefault()
      step(1)
    } else if (e.key === '[') {
      e.preventDefault()
      step(-1)
    } else if (e.key === 'Escape' && selectedId) {
      e.preventDefault()
      select(null)
    }
  }
  // 立体の操作面: 移動モードのキーを視点の操作より先に取る
  const onSpatialKeyDownCapture = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!editable || e.nativeEvent.isComposing || e.keyCode === 229) return
    if (isControlTarget(e.target, e.currentTarget)) return
    if (moveMode.handleKey(e)) {
      e.preventDefault()
      e.stopPropagation()
    }
  }

  const ring = focusRingColor(
    theme.palette.primary.main,
    theme.palette.background
  )
  const hint = editable ? `${t.plan.keyboard}。${t.move.dragHint}` : null

  const listColumns: readonly SceneObjectListColumn[] = editable
    ? [
        {
          id: 'position',
          header: t.columns.position,
          render: (spatialItem: SpatialItem) => {
            // 動かしている間は、動かし中の位置（draft）を見せる
            const item = display.find((i) => i.id === spatialItem.id)
            return item ? (
              <ContainerPositionFields
                item={item}
                messages={t}
                disabled={movingId === item.id}
                onCommit={(position) => commitMove(item.id, position)}
              />
            ) : null
          },
        },
      ]
    : []

  const renderSpatial = (ctx: SceneRenderContext) => (
    <Box onKeyDownCapture={onSpatialKeyDownCapture} sx={{ height: '100%' }}>
      <SceneViewport
        label={title}
        navigation='orbit'
        api={api}
        embedded={ctx.embedded}
        count={model.items.length}
        // 図の要約と、移動の操作の説明を添える（フォーカスしたときに読まれる）
        describedBy={
          [ctx.describedBy, hint ? hintId : null].filter(Boolean).join(' ') ||
          undefined
        }
        message={
          ctx.selection.selectedId
            ? spatialT.announce.selected(
                labelOf(ctx.selection.selectedId) ?? ctx.selection.selectedId
              )
            : null
        }
        onNext={ctx.selection.next}
        onPrev={ctx.selection.prev}
        onSelect={() => {
          const id = ctx.selection.selectedId
          if (id) api?.frame([id], { reason: 'frame' })
        }}
        escape={{
          cancelDrag: moveMode.cancel,
          clearSelection: ctx.selection.clear,
        }}
        sx={{ height: ctx.fullscreen ? '100%' : height, overflow: 'hidden' }}>
        <ContainerScene
          canvasId={ctx.budgetId}
          tier={ctx.tier}
          active={ctx.active}
          embedded={ctx.embedded}
          reducedMotion={ctx.reducedMotion}
          model={model}
          sceneTheme={ctx.sceneTheme}
          selectedId={ctx.selection.selectedId}
          movingId={movingId}
          editable={editable}
          statusLabels={t.status}
          onPick={(id) => select(id)}
          {...dragHandlers}
          onApi={setApi}
          onReady={ctx.onReady}
          onLost={ctx.onLost}
          onDeclined={ctx.onDeclined}
        />
        {/* 名札（Html）より手前に置く */}
        <Box
          sx={{
            position: 'absolute',
            right: 8,
            bottom: 8,
            zIndex: spatialDepth.layer.overlay,
          }}>
          <ViewControls
            orientation='horizontal'
            api={api}
            presets={PRESETS}
            extraActions={[fitAllAction(api, spatialT.controls.fitAll)]}
          />
        </Box>
      </SceneViewport>
    </Box>
  )

  const selectedLabel = editable
    ? labelOf(moveMode.movingId ?? selectedId)
    : null

  return (
    <Box sx={sx} data-container-view=''>
      <SceneFrame
        intent='data'
        encoding='shape'
        title={title}
        summary={
          <>
            <Box component='span' sx={{ display: 'block' }}>
              {summary ?? model.summary}
            </Box>
            {estimateNote && (
              <Typography
                component='span'
                variant='caption'
                color='text.secondary'
                data-estimate-note=''
                sx={{ display: 'block' }}>
                {estimateNote}
              </Typography>
            )}
          </>
        }
        items={model.spatialItems}
        viewId={viewId}
        embedded={embedded}
        api={api}
        selectedId={selectedId}
        onSelect={select}
        modes={MODES}
        onPrefetch={() => {
          void loadContainerScene()
        }}
        toolbar={
          editable ? (
            <MoveModePanel
              label={selectedLabel}
              moving={moveMode.movingId !== null}
              messages={t}
              onEnter={() => {
                moveMode.enter()
              }}
              onNudge={(direction) => moveMode.nudge(direction)}
              onConfirm={() => {
                moveMode.commit()
              }}
              onCancel={() => {
                moveMode.cancel()
              }}
            />
          ) : undefined
        }
        listColumns={listColumns}
        formatValue={(item) =>
          item.value !== undefined ? t.weight(item.value) : ''
        }
        titleComponent={titleComponent}
        height={height}
        flat={
          <Box
            role='group'
            tabIndex={0}
            aria-label={t.plan.label(title)}
            aria-describedby={hint ? hintId : undefined}
            aria-roledescription={spatialT.roleDescription.scene}
            onKeyDown={onFlatKeyDown}
            data-container-surface=''
            sx={{
              outline: 'none',
              borderRadius: 1,
              '&:focus-visible': focusRing(ring),
            }}>
            <ContainerPlan2D
              title={title}
              model={model}
              sceneTheme={sceneTheme}
              messages={t}
              selectedId={selectedId}
              movingId={movingId}
              onSelect={(id) => select(id)}
            />
          </Box>
        }
        renderSpatial={renderSpatial}
      />
      {hint && (
        <Box component='span' id={hintId} sx={visuallyHiddenSx}>
          {hint}
        </Box>
      )}
      <Box role='status' aria-live='polite' sx={visuallyHiddenSx}>
        {announcement}
      </Box>
    </Box>
  )
}
