import { Stack, Typography } from '@mui/material'
import { useState } from 'react'

import { SceneObjectList } from '@/components/spatial/core'
import { DsLocaleProvider } from '@/locale/DsLocaleProvider'
import type { SpatialItem } from '@/types/spatial'

import type { Meta, StoryObj } from '@storybook/react-vite'

const HUBS: SpatialItem[] = [
  { id: 'sapporo', label: '札幌', value: 1240, unit: '件', position: [1, 4] },
  { id: 'sendai', label: '仙台', value: 860, unit: '件', position: [1.5, 2.5] },
  {
    id: 'tokyo',
    label: '東京',
    value: 3120,
    unit: '件',
    description: '前週より 12% 増',
    position: [1, 1],
  },
  { id: 'osaka', label: '大阪', value: 2210, unit: '件', position: [-1, 0] },
  { id: 'fukuoka', label: '福岡', value: 940, unit: '件', position: [-3, -1] },
  {
    id: 'naha',
    label: '那覇',
    value: 120,
    unit: '件',
    description: '集計の対象外',
    position: [-4, -4],
    disabled: true,
  },
]

const Selectable = ({ items = HUBS }: { items?: SpatialItem[] }) => {
  const [selected, setSelected] = useState<string | null>('tokyo')
  return (
    <Stack spacing={1} sx={{ maxWidth: 520 }}>
      <SceneObjectList
        title='拠点別の件数'
        items={items}
        selectedId={selected}
        onSelect={setSelected}
      />
      <Typography variant='caption' color='text.secondary'>
        selected: {selected ?? '—'}
      </Typography>
    </Stack>
  )
}

const meta = {
  title: 'Components/Spatial/SceneObjectList',
  component: SceneObjectList,
  parameters: {
    layout: 'padded',
    docs: {
      description: {
        component: [
          '立体の中の対象を表で並べる。立体と同じ情報を持つ DOM の等価物で、',
          'スクリーンリーダーとキーボードの代替経路になる。',
          '',
          '- caption と th scope で表の構造を伝える',
          '- ↑↓ で行を移り、Enter / Space で選ぶ（api を渡すと選んだ対象へ視点を寄せる）',
          '- 選択は立体と双方向に同期する（selectedId / onSelect）',
          '- 立体でしか分からない情報を作らない。高さで示す量は、ここに数値で出す',
        ].join('\n'),
      },
    },
  },
  args: { title: '拠点別の件数', items: HUBS },
} satisfies Meta<typeof SceneObjectList>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {
  render: () => <Selectable />,
}

/** 行が多いときは高さを絞り、表の中でスクロールする */
export const MaxHeight: Story = {
  args: { maxHeight: 160 },
}

/** 列を足す（位置の数値など） */
export const WithColumns: Story = {
  args: {
    columns: [
      {
        id: 'position',
        header: '位置 (x, z)',
        render: (item) =>
          item.position ? `${item.position[0]}, ${item.position[1]}` : '',
      },
    ],
  },
}

export const Empty: Story = {
  args: { items: [] },
}

export const English: Story = {
  render: () => (
    <DsLocaleProvider locale='en'>
      <SceneObjectList
        title='Orders by hub'
        items={HUBS.map((h) => ({ ...h, unit: '' }))}
        selectedId='osaka'
      />
    </DsLocaleProvider>
  ),
}
