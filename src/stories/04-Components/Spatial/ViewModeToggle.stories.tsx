import { Stack, Typography } from '@mui/material'
import { useState } from 'react'

import { ViewModeToggle } from '@/components/spatial/core'
import { DsLocaleProvider, useDsMessages } from '@/locale/DsLocaleProvider'
import type { ViewMode } from '@/types/spatial'

import type { Meta, StoryObj } from '@storybook/react-vite'

const Controlled = ({
  initial = 'flat',
  unavailable = false,
  modes,
}: {
  initial?: ViewMode
  unavailable?: boolean
  modes?: readonly ViewMode[]
}) => {
  const t = useDsMessages().spatial
  const [mode, setMode] = useState<ViewMode>(initial)
  const [prefetched, setPrefetched] = useState(false)
  return (
    <Stack spacing={1}>
      <ViewModeToggle
        value={mode}
        onChange={setMode}
        modes={modes}
        unavailableReason={unavailable ? t.status.unsupported : null}
        onIntent={() => setPrefetched(true)}
      />
      <Typography variant='caption' color='text.secondary'>
        mode: {mode} / prefetch: {prefetched ? 'started' : 'not yet'}
      </Typography>
    </Stack>
  )
}

const meta = {
  title: 'Components/Spatial/ViewModeToggle',
  component: ViewModeToggle,
  parameters: {
    layout: 'padded',
    docs: {
      description: {
        component: [
          '表示の切り替え（平面 / 立体 / 表）。既定は平面。',
          '',
          '- 立体を選べないときも項目は消さずに aria-disabled にし、理由を出す',
          '- 立体にホバー・フォーカスした時点で onIntent を呼び、runtime（three）の読み込みを先に始める',
          '- 選んだ表示は SceneFrame が画面ごとに保存する（kaze:view-mode:<viewId>）',
        ].join('\n'),
      },
    },
  },
  args: { value: 'flat', onChange: () => {} },
} satisfies Meta<typeof ViewModeToggle>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {
  render: () => <Controlled />,
}

/** WebGL が無い・切られているとき。理由を添えて平面のまま */
export const Unavailable: Story = {
  render: () => <Controlled unavailable />,
}

/** 表を持たない図（進み具合など）は並べる表示を絞る */
export const FlatAndSpatialOnly: Story = {
  render: () => <Controlled modes={['flat', 'spatial']} />,
}

export const English: Story = {
  render: () => (
    <DsLocaleProvider locale='en'>
      <Controlled unavailable />
    </DsLocaleProvider>
  ),
}
