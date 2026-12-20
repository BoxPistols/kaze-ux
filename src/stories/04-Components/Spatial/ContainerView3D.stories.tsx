import { Stack, Typography } from '@mui/material'
import { useState } from 'react'
import { expect, userEvent, waitFor, within } from 'storybook/test'

import {
  CONTAINER_MESSAGES,
  ContainerView3D,
  type ContainerItem,
  type ContainerView3DProps,
} from '@/components/spatial/container'
import {
  SpatialSettingsProvider,
  viewModeStorageKey,
} from '@/components/spatial/core'

import type { Meta, StoryObj } from '@storybook/react-vite'

/** 見本: 2t 車（内寸 310 × 175 × 180cm）の積み付け */
const BAY = { width: 310, depth: 170, height: 180 }

const PALLET = { width: 110, depth: 80, height: 60 }
const CASE = { width: 60, depth: 40, height: 40 }

const ITEMS: ContainerItem[] = [
  {
    id: 'p1',
    label: 'パレット 1',
    size: PALLET,
    position: { x: 0, y: 0, z: 0 },
    weightKg: 180,
  },
  {
    id: 'p2',
    label: 'パレット 2',
    size: PALLET,
    position: { x: 0, y: 0, z: 90 },
    weightKg: 160,
  },
  {
    id: 'p3',
    label: 'パレット 3',
    size: PALLET,
    position: { x: 120, y: 0, z: 0 },
    weightKg: 210,
  },
  {
    id: 'c1',
    label: 'ケース A',
    size: CASE,
    position: { x: 0, y: 60, z: 0 },
    weightKg: 18,
  },
  {
    id: 'c2',
    label: 'ケース B',
    size: CASE,
    position: { x: 60, y: 60, z: 0 },
    weightKg: 22,
  },
  {
    id: 'c3',
    label: 'ケース C',
    size: CASE,
    position: { x: 240, y: 0, z: 100 },
    weightKg: 15,
  },
]

/** 重なりとはみ出しを含む */
const PROBLEM_ITEMS: ContainerItem[] = [
  ...ITEMS.slice(0, 4),
  { ...ITEMS[4], position: { x: 30, y: 60, z: 10 } },
  { ...ITEMS[5], position: { x: 280, y: 0, z: 100 } },
  {
    id: 'x1',
    label: '長尺物',
    size: { width: 200, depth: 30, height: 30 },
    position: { x: 0, y: 0, z: 0 },
    overflow: true,
  },
]

const BASE: ContainerView3DProps = {
  title: '2t 車の積み付け',
  bay: BAY,
  items: ITEMS,
  viewId: 'story-container',
  estimateNote:
    '寸法と重さは出荷時の申告値による見積もりです。実際の荷姿で確かめてください。',
}

/** 表示の切り替えを、描く前に保存しておく */
const presetMode =
  (viewId: string, mode: 'flat' | 'spatial' | 'table') => async () => {
    window.localStorage.setItem(viewModeStorageKey(viewId), mode)
    return {}
  }

/** onMove で items を更新する（呼ぶ側の典型） */
const Editable = (props: Partial<ContainerView3DProps>) => {
  const [items, setItems] = useState(props.items ?? ITEMS)
  const [log, setLog] = useState<string>('—')
  return (
    <Stack spacing={1} sx={{ maxWidth: 960 }}>
      <ContainerView3D
        {...BASE}
        {...props}
        items={items}
        editable
        onMove={(id, position) => {
          setItems((prev) =>
            prev.map((item) => (item.id === id ? { ...item, position } : item))
          )
          setLog(`${id}: x ${position.x} / y ${position.y} / z ${position.z}`)
        }}
      />
      <Typography variant='caption' color='text.secondary'>
        onMove: {log}
      </Typography>
    </Stack>
  )
}

const meta = {
  title: 'Components/Spatial/ContainerView3D',
  component: ContainerView3D,
  parameters: {
    layout: 'padded',
    docs: {
      description: {
        component: [
          '積み付けを形と配置で見る（情報の立体 / shape）。',
          '',
          '- 既定は平面の 2 面図（上から・横から、横の縮尺をそろえる）。重なりとはみ出しは色に加えて向きの違う斜線と文言で示す',
          '- 「立体」を選んだときだけ three の runtime を遅延で読む。等角の正射影で、上・正面・側面・等角の視点を選べる（正面・側面は shape だけ）',
          '- 荷物は無照明の面係数と墨の輪郭、荷台は霞の濃さの床と枠。光は置かない',
          '- editable では 3 つの経路で動かせる。どれも 10cm の格子に吸着し、荷台の中へ収め、重なる位置では確定しない',
          '  - ドラッグ（立体）: 床に沿って動かす。遊び 3px（タッチは長押し 500ms）、Shift で軸固定、Alt で高さ、Alt + Shift で吸着を外す、Esc で戻す、端に寄せると自動でパン',
          '  - 移動モード（WCAG 2.5.7）: Enter で入り、矢印で 10cm、Shift で 1m、PageUp / PageDown で上下、Enter で確定、Esc で取り消し。操作メニューのボタンでも同じ',
          '  - 一覧の数値入力',
          '- 見積もりの注記（estimateNote）はどの表示でも出す',
        ].join('\n'),
      },
    },
  },
  args: BASE,
} satisfies Meta<typeof ContainerView3D>

export default meta
type Story = StoryObj<typeof meta>

/** 平面（既定）。2 面図・凡例・一覧 */
export const Default: Story = {
  args: { viewId: 'story-container-default' },
  loaders: [presetMode('story-container-default', 'flat')],
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await expect(
      canvasElement.querySelector('[data-scene-intent="data"]')
    ).toHaveAttribute('data-scene-state', 'flat')
    await expect(
      canvas.getByText(BASE.estimateNote as string)
    ).toBeInTheDocument()
  },
}

/**
 * 立体。WebGL が使えれば等角の正射影で描く。使えない環境では理由を添えて
 * 平面のまま（一覧と 2 面図で同じ情報が読める）。
 */
export const Spatial: Story = {
  args: { viewId: 'story-container-spatial' },
  loaders: [presetMode('story-container-spatial', 'spatial')],
  play: async ({ canvasElement }) => {
    const root = canvasElement.querySelector('[data-scene-intent="data"]')
    await waitFor(
      () => expect(root?.getAttribute('data-scene-ready')).toBe('true'),
      { timeout: 10000 }
    )
  },
}

/** 動かせる。ドラッグ・移動モード・数値入力のどれでも onMove が呼ばれる */
export const EditableStory: Story = {
  name: 'Editable',
  args: { viewId: 'story-container-editable' },
  loaders: [presetMode('story-container-editable', 'spatial')],
  render: (args) => <Editable {...args} />,
}

/** 重なり・はみ出し。斜線の向きと文言で区別する */
export const Overflow: Story = {
  args: { viewId: 'story-container-overflow', items: PROBLEM_ITEMS },
  loaders: [presetMode('story-container-overflow', 'flat')],
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await expect(
      canvas.getByText(CONTAINER_MESSAGES.ja.plan.issueOverflow('長尺物'))
    ).toBeInTheDocument()
  },
}

/** 立体が使えない（描画の段が off）。理由を添えて平面で描く */
export const Fallback: Story = {
  args: { viewId: 'story-container-fallback' },
  loaders: [presetMode('story-container-fallback', 'spatial')],
  render: (args) => (
    <SpatialSettingsProvider tierOverride='off' persist={false}>
      <ContainerView3D {...args} />
    </SpatialSettingsProvider>
  ),
}

/**
 * キーボードだけで動かす（移動モード）。平面の操作面で ] で選び、Enter で
 * 移動モード、矢印で動かして Enter で確定する（↓ で手前へ 10cm）。
 */
export const Keyboard: Story = {
  args: { viewId: 'story-container-keyboard' },
  loaders: [presetMode('story-container-keyboard', 'flat')],
  render: (args) => <Editable {...args} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const surface = canvas.getByRole('group', {
      name: CONTAINER_MESSAGES.ja.plan.label(BASE.title),
    })
    surface.focus()
    await userEvent.keyboard(']')
    await userEvent.keyboard('{Enter}')
    await userEvent.keyboard('{ArrowDown}')
    await userEvent.keyboard('{Enter}')
    await waitFor(() =>
      expect(
        canvas.getByText(/onMove: p1: x 0 \/ y 0 \/ z 10/)
      ).toBeInTheDocument()
    )
  },
}
