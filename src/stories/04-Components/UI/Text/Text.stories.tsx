import { Box, Divider, Stack } from '@mui/material'

import { Button } from '@/components/ui/Button'
import { PageTitle, PageHeader, SectionTitle } from '@/components/ui/text'

import type { Meta, StoryObj } from '@storybook/react-vite'

const meta: Meta<typeof PageTitle> = {
  title: 'Components/UI/Text',
  component: PageTitle,
  parameters: {
    layout: 'padded',
    docs: {
      description: {
        component:
          'テキスト表示コンポーネント群。PageTitle、PageHeader、SectionTitleの各サイズバリエーションを提供する。',
      },
    },
  },
  tags: ['autodocs'],
  argTypes: {
    size: {
      control: 'select',
      options: [
        'displayLarge',
        'displayMedium',
        'displaySmall',
        'xxl',
        'xl',
        'lg',
        'ml',
        'md',
        'sm',
      ],
      description: 'タイトルサイズ',
    },
    color: {
      control: 'select',
      options: [
        'text.primary',
        'text.secondary',
        'text.disabled',
        'primary',
        'secondary',
        'success',
        'info',
        'warning',
        'error',
      ],
      description: 'テキストカラー',
    },
  },
  decorators: [
    (Story) => (
      <Box sx={{ p: 3 }}>
        <Story />
      </Box>
    ),
  ],
}

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {
  args: {
    children: 'ページタイトル',
    size: 'xl',
    color: 'text.primary',
  },
}

export const AllComponents: Story = {
  render: () => (
    <Stack spacing={3}>
      <PageTitle size='displayMedium' color='primary'>
        PageTitle (Display Medium)
      </PageTitle>
      <PageTitle size='xl'>PageTitle (XL / Default)</PageTitle>
      <Divider />
      <PageHeader title='PageHeader' subtitle='サブタイトル付き' />
      <Divider />
      <SectionTitle>SectionTitle</SectionTitle>
      <SectionTitle required>SectionTitle (必須)</SectionTitle>
    </Stack>
  ),
}

/**
 * 主操作は `actions` に渡す。見出しと同じ行の右端に置かれ、幅が足りなければ
 * 見出しの下へ折り返す。絞り込みのような補助は `children` に渡す。
 */
export const PageHeaderWithActions: Story = {
  render: () => (
    <PageHeader
      title='Projects'
      subtitle='20 projects · 3 behind schedule'
      actions={<Button>New project</Button>}
    />
  ),
}
