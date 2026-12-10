import CheckCircleIcon from '@mui/icons-material/CheckCircle'
import ErrorOutlineIcon from '@mui/icons-material/ErrorOutline'
import Inventory2Icon from '@mui/icons-material/Inventory2'
import LocalShippingIcon from '@mui/icons-material/LocalShipping'
import PauseCircleIcon from '@mui/icons-material/PauseCircle'
import { Box, Stack } from '@mui/material'

import { StatusBadge } from '@/components/ui/status-badge'

import type { Meta, StoryObj } from '@storybook/react-vite'

const meta = {
  title: 'Components/UI/StatusBadge',
  component: StatusBadge,
  parameters: {
    layout: 'padded',
    docs: {
      description: {
        component: [
          '状態を示す小片。淡い面 + 文字色に抑え、絵（アイコン）と表示名の両方で状態を伝える。',
          '',
          '一覧の全行に強い塗りを並べると、本当に見るべき行が埋もれる。',
          '塗りの強い StatusTag は申請の段階のように「行の主題」になる場面に、',
          'こちらは表や一覧の中で状態を添える場面に使う。',
          '',
          'KazeLogistics で組んだものを DS に取り込んだ。',
        ].join('\n'),
      },
    },
  },
  argTypes: {
    label: { control: 'text' },
    tone: {
      control: 'select',
      options: ['success', 'warning', 'error', 'info', 'neutral'],
    },
    plain: { control: 'boolean' },
  },
  args: {
    label: '輸送中',
    tone: 'info',
  },
} satisfies Meta<typeof StatusBadge>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}

/** アイコンを渡すと点の代わりに出る。形でも状態を見分けられる */
export const WithIcon: Story = {
  args: { icon: <LocalShippingIcon /> },
}

/** 5 つのトーン。色ではなく意味で選ぶ */
export const Tones: Story = {
  render: () => (
    <Stack direction='row' spacing={2} useFlexGap sx={{ flexWrap: 'wrap' }}>
      <StatusBadge label='配達完了' tone='success' icon={<CheckCircleIcon />} />
      <StatusBadge label='輸送中' tone='info' icon={<LocalShippingIcon />} />
      <StatusBadge label='集荷待ち' tone='warning' icon={<Inventory2Icon />} />
      <StatusBadge label='要対応' tone='error' icon={<ErrorOutlineIcon />} />
      <StatusBadge label='休憩中' tone='neutral' icon={<PauseCircleIcon />} />
    </Stack>
  ),
}

/** 点だけ（アイコンなし）。図の系列色と対応づけるときは dotColor を渡す */
export const DotOnly: Story = {
  render: () => (
    <Stack direction='row' spacing={2} useFlexGap sx={{ flexWrap: 'wrap' }}>
      <StatusBadge label='稼働中' tone='success' />
      <StatusBadge label='待機' tone='neutral' />
      <StatusBadge label='注意' tone='warning' />
    </Stack>
  ),
}

/** 状態ではない分類（優先度など）は plain で点を外す */
export const Plain: Story = {
  args: { label: '速達', tone: 'warning', plain: true },
}

/** 表の中での見え方。色面が淡いので、行が増えても騒がしくならない */
export const InList: Story = {
  render: () => (
    <Box sx={{ maxWidth: 360 }}>
      {[
        {
          no: 'KL-0001',
          label: '配達完了',
          tone: 'success' as const,
          icon: <CheckCircleIcon />,
        },
        {
          no: 'KL-0002',
          label: '輸送中',
          tone: 'info' as const,
          icon: <LocalShippingIcon />,
        },
        {
          no: 'KL-0003',
          label: '集荷待ち',
          tone: 'warning' as const,
          icon: <Inventory2Icon />,
        },
      ].map((row) => (
        <Box
          key={row.no}
          sx={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            py: 2,
            borderBottom: 1,
            borderColor: 'divider',
            fontSize: 14,
          }}>
          {row.no}
          <StatusBadge label={row.label} tone={row.tone} icon={row.icon} />
        </Box>
      ))}
    </Box>
  ),
}
