import { Box, Stack, Typography, type SxProps, type Theme } from '@mui/material'
import { useId } from 'react'

import {
  CONTAINER_HATCH_ANGLE,
  containerItemColor,
  containerPlanFill,
} from './containerColor'

import type { ContainerMessages } from './containerMessages'
import type { ContainerModel } from './containerModel'
import type {
  ContainerItemStatus,
  ContainerResolvedItem,
} from './containerTypes'
import type { SceneTheme } from '../core/sceneTheme'

export interface ContainerPlan2DProps {
  /** 図の名前（role=img の名前に使う） */
  title: string
  model: ContainerModel
  sceneTheme: SceneTheme
  messages: ContainerMessages
  selectedId?: string | null
  /** 動かしている荷物（破線で描く） */
  movingId?: string | null
  /** 荷物を押したとき（ポインタ。キーボードは呼ぶ側の操作面で受ける） */
  onSelect?: (id: string) => void
  sx?: SxProps<Theme>
}

type View = 'top' | 'side'

/** 図の範囲（荷台とはみ出した荷物の両方が入る） */
const boundsOf = (model: ContainerModel, view: View) => {
  const { bay, items } = model
  const across = (i: ContainerResolvedItem) =>
    view === 'top'
      ? [i.position.z, i.position.z + i.size.depth]
      : [i.position.y, i.position.y + i.size.height]
  const minX = Math.min(0, ...items.map((i) => i.position.x))
  const maxX = Math.max(
    bay.width,
    ...items.map((i) => i.position.x + i.size.width)
  )
  const minV = Math.min(0, ...items.map((i) => across(i)[0]))
  const maxV = Math.max(
    view === 'top' ? bay.depth : bay.height,
    ...items.map((i) => across(i)[1])
  )
  const pad = Math.max(bay.width, bay.depth, bay.height) * 0.02
  return {
    minX: minX - pad,
    maxX: maxX + pad,
    minV: minV - pad,
    maxV: maxV + pad,
  }
}

const LEGEND = ['ok', 'overlap', 'overflow'] as const

const safeId = (raw: string) => raw.replace(/[^a-zA-Z0-9_-]/g, '')

/**
 * 積み付けの平面図（既定・代替）。上から（横 × 奥）と横から（横 × 高さ）の 2 面を、
 * 横の縮尺をそろえて上下に並べる（第三角法の平面図と立面図）。
 *
 * - 重なりとはみ出しは、色に加えて向きの違う斜線と、図の下の文言で示す
 * - 動かしている荷物は破線、選んでいる荷物は太い輪郭
 * - 図そのものは role=img（名前は要約）。荷物の一覧と操作は DOM 側にある
 */
export const ContainerPlan2D = ({
  title,
  model,
  sceneTheme,
  messages,
  selectedId = null,
  movingId = null,
  onSelect,
  sx,
}: ContainerPlan2DProps) => {
  const uid = safeId(useId())
  const hatchId = (status: Exclude<ContainerItemStatus, 'ok'>, scope: string) =>
    `${uid}-${scope}-${status}`
  const issues = model.items.filter((item) => item.status !== 'ok')
  const labelOf = (id: string) =>
    model.items.find((item) => item.id === id)?.label ?? id

  // 図ごとに縮尺が違うので、斜線の型は図（scope）ごとに定義する
  const patterns = (unit: number, scope: string) => (
    <defs>
      {(['overlap', 'overflow'] as const).map((status) => (
        <pattern
          key={status}
          id={hatchId(status, scope)}
          patternUnits='userSpaceOnUse'
          width={unit}
          height={unit}
          patternTransform={`rotate(${CONTAINER_HATCH_ANGLE[status]})`}>
          <rect
            width={unit}
            height={unit}
            fill={containerPlanFill(status, sceneTheme)}
          />
          <line
            x1={0}
            y1={0}
            x2={0}
            y2={unit}
            stroke={containerItemColor(status, sceneTheme)}
            strokeWidth={unit * 0.45}
          />
        </pattern>
      ))}
    </defs>
  )

  const fillOf = (status: ContainerItemStatus, scope: string) =>
    status === 'ok'
      ? containerPlanFill('ok', sceneTheme)
      : `url(#${hatchId(status, scope)})`

  const renderView = (view: View) => {
    const { bay } = model
    const b = boundsOf(model, view)
    const width = b.maxX - b.minX
    const height = b.maxV - b.minV
    const unit = Math.max(width, height) / 90
    // 横からの図は y を上向きにする（SVG の y は下向き）
    const vOf = (v: number, size: number) =>
      view === 'top' ? v : b.maxV + b.minV - v - size
    const ordered = [...model.items].sort((a, c) =>
      view === 'top' ? a.position.y - c.position.y : a.position.z - c.position.z
    )
    const bayV = view === 'top' ? bay.depth : bay.height
    // 1m ごとの目盛り
    const ticks = Array.from(
      { length: Math.max(0, Math.floor(bay.width / 100) - 0) },
      (_, i) => (i + 1) * 100
    ).filter((x) => x < bay.width)
    return (
      <Box
        component='svg'
        viewBox={`${b.minX} ${b.minV} ${width} ${height}`}
        preserveAspectRatio='xMidYMid meet'
        aria-hidden='true'
        data-plan-view={view}
        sx={{
          display: 'block',
          width: '100%',
          height: 'auto',
          maxHeight: 280,
        }}>
        {patterns(unit * 2, view)}
        <rect
          x={0}
          y={vOf(0, bayV)}
          width={bay.width}
          height={bayV}
          fill={sceneTheme.ground}
          stroke={sceneTheme.label.muted}
          strokeWidth={1.5}
          vectorEffect='non-scaling-stroke'
        />
        {ticks.map((x) => (
          <line
            key={x}
            x1={x}
            x2={x}
            y1={vOf(0, bayV)}
            y2={vOf(0, bayV) + bayV}
            stroke={sceneTheme.grid}
            strokeWidth={1}
            vectorEffect='non-scaling-stroke'
          />
        ))}
        {ordered.map((item) => {
          const v = view === 'top' ? item.position.z : item.position.y
          const size = view === 'top' ? item.size.depth : item.size.height
          const selected = item.id === selectedId
          const moving = item.id === movingId
          return (
            <rect
              key={item.id}
              data-item-id={item.id}
              data-status={item.status}
              x={item.position.x}
              y={vOf(v, size)}
              width={item.size.width}
              height={size}
              fill={fillOf(item.status, view)}
              stroke={
                selected || moving
                  ? sceneTheme.data.outline
                  : sceneTheme.label.color
              }
              strokeWidth={
                selected || moving ? sceneTheme.data.outlineWidth.selected : 1
              }
              strokeDasharray={moving ? '6 4' : undefined}
              vectorEffect='non-scaling-stroke'
              style={{ cursor: onSelect ? 'pointer' : undefined }}
              onClick={onSelect ? () => onSelect(item.id) : undefined}
            />
          )
        })}
      </Box>
    )
  }

  const swatch = (status: ContainerItemStatus) => (
    <Box
      component='svg'
      viewBox='0 0 16 16'
      aria-hidden='true'
      sx={{ width: 16, height: 16, flex: 'none' }}>
      <rect
        x={0.5}
        y={0.5}
        width={15}
        height={15}
        fill={fillOf(status, 'swatch')}
        stroke={sceneTheme.label.color}
        strokeWidth={1}
      />
    </Box>
  )

  return (
    <Stack spacing={1} sx={sx} data-container-plan=''>
      {/* 凡例と問題の一覧の見本が共有する斜線の型 */}
      <Box
        component='svg'
        aria-hidden='true'
        sx={{ position: 'absolute', width: 0, height: 0 }}>
        {patterns(6, 'swatch')}
      </Box>
      <Box
        role='img'
        aria-label={`${messages.plan.label(title)}。${model.summary}`}>
        <Stack spacing={1}>
          <Box>
            <Typography
              variant='caption'
              color='text.secondary'
              component='div'>
              {messages.plan.top}
            </Typography>
            {renderView('top')}
          </Box>
          <Box>
            <Typography
              variant='caption'
              color='text.secondary'
              component='div'>
              {messages.plan.side}
            </Typography>
            {renderView('side')}
          </Box>
        </Stack>
      </Box>
      <Stack
        direction='row'
        spacing={2}
        useFlexGap
        aria-label={messages.plan.legend}
        role='list'
        sx={{ flexWrap: 'wrap' }}>
        {LEGEND.map((status) => (
          <Stack
            key={status}
            role='listitem'
            direction='row'
            spacing={0.5}
            sx={{ alignItems: 'center' }}>
            {swatch(status)}
            <Typography variant='caption'>{messages.status[status]}</Typography>
          </Stack>
        ))}
      </Stack>
      {issues.length > 0 && (
        <Box>
          <Typography variant='caption' color='text.secondary' component='div'>
            {messages.plan.issues}
          </Typography>
          <Stack
            component='ul'
            spacing={0.5}
            sx={{ m: 0, p: 0, listStyle: 'none' }}>
            {issues.map((item) => (
              <Stack
                key={item.id}
                component='li'
                direction='row'
                spacing={0.5}
                data-issue={item.status}
                sx={{ alignItems: 'center' }}>
                {swatch(item.status)}
                <Typography variant='body2'>
                  {item.status === 'overflow'
                    ? messages.plan.issueOverflow(item.label)
                    : messages.plan.issueOverlap(
                        item.label,
                        item.overlapsWith.map(labelOf).join('・')
                      )}
                </Typography>
              </Stack>
            ))}
          </Stack>
        </Box>
      )}
    </Stack>
  )
}
