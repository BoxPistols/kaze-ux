import {
  Box,
  Stack,
  Typography,
  useTheme,
  type SxProps,
  type Theme,
} from '@mui/material'
import { lazy, useCallback, useMemo, useState, type ReactNode } from 'react'

import { Button } from '@/components/ui/Button'
import { useDsMessages } from '@/locale/DsLocaleProvider'
import { spatialDepth } from '@/themes/spatialTokens'
import type { SpatialItem, SpatialViewApi, ViewMode } from '@/types/spatial'

import { ColumnsLegend } from './ColumnsLegend'
import { useColumnsMessages } from './columnsMessages'
import {
  columnCellId,
  columnsModel,
  drawableCells,
  parseColumnCellId,
  type ColumnsCellRef,
} from './columnsModel'
import { FlatColumns } from './FlatColumns'
import { SceneFrame, type SceneRenderContext } from '../core/SceneFrame'
import { createSceneTheme } from '../core/sceneTheme'
import { SceneViewport } from '../core/SceneViewport'
import { fitAllAction, ViewControls } from '../core/ViewControls'

import type { ColumnsTone } from './columnsColor'
import type { HitResolution } from '../three/HitProxy'

/** runtime（three）を読む。ホバー・フォーカスの時点で先読みする */
const loadColumnsScene = () => import('../three/scenes/ColumnsScene')

const ColumnsScene = /* @__PURE__ */ lazy(() =>
  loadColumnsScene().then((m) => ({ default: m.ColumnsScene }))
)

/** 平面（既定）・立体・表 */
const MODES: readonly ViewMode[] = ['flat', 'spatial', 'table']

export interface Columns3DProps {
  /** 図の名前（見出し・表の caption・操作領域の名前） */
  title: string
  /** 行の名前（奥行き方向） */
  rows: readonly string[]
  /** 列の名前（横方向） */
  columns: readonly string[]
  /** values[行][列]。null は値なし（破線の枠） */
  values: readonly (readonly (number | null)[])[]
  /** 単位（例: '件'） */
  unit: string
  /** 数値の書式。既定は toLocaleString */
  format?: (value: number) => string
  /** 表示の切り替えを保存する画面の id */
  viewId: string
  /** 要約。省略時は最大・最小・件数から作る */
  summary?: ReactNode
  /** 量の色の付け方。既定は ramp（段階） */
  tone?: ColumnsTone
  /** 選んだセル（制御するとき） */
  selectedCell?: ColumnsCellRef | null
  onSelectCell?: (cell: ColumnsCellRef | null) => void
  /** ページに埋め込んでいるか（協調ジェスチャー）。既定は true */
  embedded?: boolean
  /** 基準の値（基準板の高さ。平面では ▲ で示す） */
  reference?: number
  /** 高さの上限。超えた値は上限で止めて注記する */
  max?: number
  /** 図の高さ（平面・立体で同じ寸法を予約する） */
  height?: number
  titleComponent?: 'h2' | 'h3' | 'h4'
  sx?: SxProps<Theme>
}

/**
 * 行列の量を柱で比べる（data / compare）。
 *
 * 既定は平面のヒートマップ（FlatColumns）。利用者が「立体」を選んだときだけ
 * three の runtime（ColumnsScene）を遅延で読む。表モードでは一覧が本体になる。
 * どの表示でも要約・凡例・DOM の一覧（SceneObjectList）を出し、立体でしか
 * 分からない情報を作らない。
 */
export const Columns3D = ({
  title,
  rows,
  columns,
  values,
  unit,
  format,
  viewId,
  summary,
  tone = 'ramp',
  selectedCell,
  onSelectCell,
  embedded = true,
  reference,
  max,
  height = 360,
  titleComponent,
  sx,
}: Columns3DProps) => {
  const theme = useTheme()
  const spatialT = useDsMessages().spatial
  const t = useColumnsMessages()
  const sceneTheme = useMemo(
    () => createSceneTheme(theme.palette),
    [theme.palette]
  )
  const model = useMemo(
    () =>
      columnsModel({
        rows,
        columns,
        values,
        unit,
        format,
        reference,
        max,
        messages: t,
      }),
    [rows, columns, values, unit, format, reference, max, t]
  )
  const formatNumber = useCallback(
    (value: number) =>
      `${format ? format(value) : value.toLocaleString()}${unit}`,
    [format, unit]
  )
  const formatItem = useCallback(
    (item: SpatialItem) =>
      item.value === undefined
        ? t.missing
        : `${formatNumber(item.value)}${item.value < 0 ? t.negativeMark : ''}`,
    [formatNumber, t]
  )

  // 選択（制御しないときは内部で持つ）
  const [internal, setInternal] = useState<string | null>(null)
  const selectedId =
    selectedCell !== undefined
      ? selectedCell
        ? columnCellId(selectedCell)
        : null
      : internal
  const select = useCallback(
    (id: string | null) => {
      if (selectedCell === undefined) setInternal(id)
      onSelectCell?.(id ? parseColumnCellId(id) : null)
    },
    [selectedCell, onSelectCell]
  )

  const [api, setApi] = useState<SpatialViewApi | null>(null)
  // 近くに候補が複数あるとき（押した点から 8px 以内）は選び直してもらう
  const [candidates, setCandidates] = useState<readonly string[] | null>(null)
  const handlePick = useCallback(
    (result: HitResolution) => {
      if (result.kind === 'none') return
      if (result.kind === 'ambiguous') {
        setCandidates(result.ids)
        return
      }
      setCandidates(null)
      select(result.id)
    },
    [select]
  )

  const labelOf = (id: string) =>
    model.cells.find((cell) => cell.id === id)?.label ?? id
  const drawableCount = useMemo(() => drawableCells(model).length, [model])

  const renderSpatial = (ctx: SceneRenderContext) => (
    <SceneViewport
      label={title}
      navigation='orbit'
      api={api}
      embedded={ctx.embedded}
      // 図の要約も操作領域の説明に添える（フォーカスしたときに読まれる）
      describedBy={ctx.describedBy}
      count={drawableCount}
      message={
        ctx.selection.selectedId
          ? spatialT.announce.selected(labelOf(ctx.selection.selectedId))
          : null
      }
      onNext={ctx.selection.next}
      onPrev={ctx.selection.prev}
      onSelect={() => {
        const id = ctx.selection.selectedId
        if (id) api?.frame([id], { reason: 'frame' })
      }}
      escape={{
        clearSelection: () => {
          setCandidates(null)
          return ctx.selection.clear()
        },
      }}
      sx={{ height: ctx.fullscreen ? '100%' : height, overflow: 'hidden' }}>
      <ColumnsScene
        canvasId={ctx.budgetId}
        tier={ctx.tier}
        active={ctx.active}
        embedded={ctx.embedded}
        reducedMotion={ctx.reducedMotion}
        model={model}
        sceneTheme={ctx.sceneTheme}
        tone={tone}
        selectedId={ctx.selection.selectedId}
        referenceLabel={
          reference !== undefined
            ? t.reference(formatNumber(reference))
            : undefined
        }
        onPick={handlePick}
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
          presets={['top', 'iso']}
          extraActions={[fitAllAction(api, spatialT.controls.fitAll)]}
        />
      </Box>
      {candidates && (
        <Stack
          role='group'
          aria-label={spatialT.disambiguate.title}
          direction='row'
          spacing={1}
          useFlexGap
          sx={{
            position: 'absolute',
            left: 8,
            top: 8,
            zIndex: spatialDepth.layer.overlay,
            p: 1,
            flexWrap: 'wrap',
            alignItems: 'center',
            bgcolor: 'background.paper',
            border: 1,
            borderColor: 'divider',
            borderRadius: 1,
          }}>
          <Typography variant='caption' color='text.secondary'>
            {spatialT.disambiguate.description(candidates.length)}
          </Typography>
          {candidates.map((id) => (
            <Button
              key={id}
              variant='outline'
              size='sm'
              onClick={() => {
                setCandidates(null)
                select(id)
              }}>
              {labelOf(id)}
            </Button>
          ))}
        </Stack>
      )}
    </SceneViewport>
  )

  return (
    <SceneFrame
      intent='data'
      encoding='compare'
      title={title}
      summary={summary ?? model.summary}
      items={model.items}
      viewId={viewId}
      embedded={embedded}
      api={api}
      selectedId={selectedId}
      onSelect={select}
      modes={MODES}
      onPrefetch={() => {
        void loadColumnsScene()
      }}
      toolbar={
        <ColumnsLegend
          model={model}
          sceneTheme={sceneTheme}
          tone={tone}
          messages={t}
          formatValue={formatNumber}
          reference={reference}
        />
      }
      formatValue={formatItem}
      titleComponent={titleComponent}
      height={height}
      sx={sx}
      flat={
        <FlatColumns
          title={title}
          model={model}
          sceneTheme={sceneTheme}
          tone={tone}
          messages={t}
          selectedId={selectedId}
          onSelect={(id) => select(id)}
        />
      }
      renderSpatial={renderSpatial}
    />
  )
}
