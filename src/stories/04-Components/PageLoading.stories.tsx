import { Box } from '@mui/material'

import { PageLoading } from '@/components/ui/feedback'

import type { Meta, StoryObj } from '@storybook/react-vite'

const meta = {
  title: 'Components/Feedback/PageLoading',
  component: PageLoading,
  parameters: {
    layout: 'padded',
    docs: {
      description: {
        component: [
          '画面の読み込み中に出す骨組み。',
          '',
          '画面ごとにコードを分割（`React.lazy`）すると、初めて開く画面では',
          '取得を待つ時間が生まれる。その間を白紙にしないために、',
          '`Suspense` の `fallback` に渡す。',
          '',
          '一覧が 0 件のときは EmptyState、経路の誤りは NotFoundView を使う。',
        ].join('\n'),
      },
    },
  },
  argTypes: {
    label: { control: 'text' },
    variant: { control: 'inline-radio', options: ['page', 'fill'] },
  },
} satisfies Meta<typeof PageLoading>

export default meta
type Story = StoryObj<typeof meta>

/** 一覧やフォームなど、見出しと本文で構成される画面向け */
export const Default: Story = {}

/** 地図など、領域を 1 枚で埋める画面向け。親が高さを決める */
export const Fill: Story = {
  args: { variant: 'fill', label: '地図を読み込み中' },
  render: (args) => (
    <Box sx={{ height: 320, display: 'flex' }}>
      <PageLoading {...args} />
    </Box>
  ),
}
