import { Box, Stack, Typography } from '@mui/material'
import { useState } from 'react'
import { expect, userEvent, waitFor, within } from 'storybook/test'

import { Columns3D, type Columns3DProps } from '@/components/spatial/columns'
import type { ColumnsCellRef } from '@/components/spatial/columns'
import {
  SpatialSettingsProvider,
  viewModeStorageKey,
} from '@/components/spatial/core'

import type { Meta, StoryObj } from '@storybook/react-vite'

/** 見本: 担当者 × 6 週の未完了タスク数 */
const MEMBERS = ['佐藤', '鈴木', '高橋', '田中', '伊藤']
const WEEKS = ['1週', '2週', '3週', '4週', '5週', '6週']
const LOAD: (number | null)[][] = [
  [4, 6, 9, 12, 7, 3],
  [2, 3, 0, 5, 8, 11],
  [7, null, 6, 4, 2, 1],
  [10, 14, 16, 9, 6, 5],
  [1, 2, 3, -2, 4, 6],
]

const BASE: Columns3DProps = {
  title: '担当者別の未完了タスク',
  rows: MEMBERS,
  columns: WEEKS,
  values: LOAD,
  unit: '件',
  viewId: 'story-columns',
  reference: 12,
}

/** 表示の切り替えを、描く前に保存しておく（立体・表の story 用） */
const presetMode =
  (viewId: string, mode: 'flat' | 'spatial' | 'table') => async () => {
    window.localStorage.setItem(viewModeStorageKey(viewId), mode)
    return {}
  }

const Selectable = (props: Partial<Columns3DProps>) => {
  const [cell, setCell] = useState<ColumnsCellRef | null>(null)
  return (
    <Stack spacing={1} sx={{ maxWidth: 840 }}>
      <Columns3D
        {...BASE}
        {...props}
        selectedCell={cell}
        onSelectCell={setCell}
      />
      <Typography variant='caption' color='text.secondary'>
        selected: {cell ? `${MEMBERS[cell.row]} × ${WEEKS[cell.column]}` : '—'}
      </Typography>
    </Stack>
  )
}

const meta = {
  title: 'Components/Spatial/Columns3D',
  component: Columns3D,
  parameters: {
    layout: 'padded',
    docs: {
      description: {
        component: [
          '行列の量を柱で比べる（情報の立体 / compare）。',
          '',
          '- 既定は平面のヒートマップ。各セルに数値を出し、色の段は立体と同じ（sceneTheme.data.ramp）',
          '- 「立体」を選んだときだけ three の runtime を遅延で読む（ホバー・フォーカスで先読み）。',
          '  正射影で真上から斜め（iso）へ移り、向きは既定から ±45° まで',
          '- 柱は InstancedMesh 1 つ（1 draw call）・無照明の面係数。ホバーは輪郭 2px、選択は 3.5px',
          '- 0 は台座、値なしは破線の枠、負の値は高さで表せないので表にだけ出して注記する',
          '- どの表示でも要約・凡例・DOM の一覧を出す。キー操作: ] / [ で巡回、Enter で寄せる、Esc で選択を外す',
        ].join('\n'),
      },
    },
  },
  args: BASE,
} satisfies Meta<typeof Columns3D>

export default meta
type Story = StoryObj<typeof meta>

/** 平面（既定）。Tab で切り替えへ進み、表と平面を切り替える */
export const Default: Story = {
  args: { viewId: 'story-columns-default' },
  loaders: [presetMode('story-columns-default', 'flat')],
  render: (args) => <Selectable {...args} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await userEvent.tab()
    await expect(canvasElement.contains(document.activeElement)).toBe(true)
    await userEvent.click(canvas.getByRole('button', { name: '表' }))
    await expect(
      canvas.queryByRole('table', { name: BASE.title })
    ).not.toBeInTheDocument()
    await userEvent.click(canvas.getByRole('button', { name: '平面' }))
    await expect(
      canvas.getByRole('table', { name: BASE.title })
    ).toBeInTheDocument()
  },
}

/**
 * 立体。WebGL が使えれば柱を描き、] で次のセル、Enter で寄せる。
 * 使えない環境では理由を添えて平面のまま（一覧で同じ操作ができる）。
 */
export const Spatial: Story = {
  args: { viewId: 'story-columns-spatial' },
  loaders: [presetMode('story-columns-spatial', 'spatial')],
  render: (args) => <Selectable {...args} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const root = canvasElement.querySelector('[data-scene-intent="data"]')
    await waitFor(
      () => expect(root?.getAttribute('data-scene-ready')).toBe('true'),
      { timeout: 10000 }
    )
    if (root?.getAttribute('data-scene-state') !== 'ready') return
    const viewport = canvas.getByRole('group', { name: BASE.title })
    viewport.focus()
    await userEvent.keyboard(']')
    await userEvent.keyboard('{Enter}')
    await waitFor(() =>
      expect(
        canvasElement.querySelector('tr[aria-current="true"]')
      ).not.toBeNull()
    )
  },
}

/** 表。一覧が本体になる（↑↓ で移り、Enter で選ぶ） */
export const Table: Story = {
  args: { viewId: 'story-columns-table' },
  loaders: [presetMode('story-columns-table', 'table')],
  render: (args) => <Selectable {...args} />,
}

/** 立体が使えない（描画の段が off）。理由を添えて平面で描く */
export const Fallback: Story = {
  args: { viewId: 'story-columns-fallback' },
  loaders: [presetMode('story-columns-fallback', 'spatial')],
  render: (args) => (
    <SpatialSettingsProvider tierOverride='off' persist={false}>
      <Selectable {...args} />
    </SpatialSettingsProvider>
  ),
}

/** 動きを減らす。真上からの入りを省き、最初から斜めで描く */
export const ReducedMotion: Story = {
  args: { viewId: 'story-columns-reduced' },
  loaders: [presetMode('story-columns-reduced', 'spatial')],
  render: (args) => (
    <SpatialSettingsProvider motionOverride='reduce' persist={false}>
      <Selectable {...args} />
    </SpatialSettingsProvider>
  ),
}

/**
 * ページに埋め込んだとき（既定）。修飾キーの無いホイールと 1 本指は
 * ページのスクロールに譲り、Ctrl / ⌘ + ホイールと 2 本指で動かす。
 * 「大きく開く」の中では外す。
 */
export const Embedded: Story = {
  args: { viewId: 'story-columns-embedded' },
  loaders: [presetMode('story-columns-embedded', 'spatial')],
  render: (args) => (
    <Box sx={{ maxWidth: 840 }}>
      <Typography variant='body2' color='text.secondary' sx={{ mb: 2 }}>
        ページの途中に置いた図。図の上でホイールを回してもページがスクロールする。
      </Typography>
      <Selectable {...args} embedded />
      <Box sx={{ height: 480 }} />
    </Box>
  ),
}

/** ダーク。ランプは多いほど明るくなる（どちらも地から離れる） */
export const Dark: Story = {
  args: { viewId: 'story-columns-dark', tone: 'ramp' },
  parameters: { forceDarkTheme: true },
  loaders: [presetMode('story-columns-dark', 'spatial')],
  render: (args) => <Selectable {...args} />,
}
