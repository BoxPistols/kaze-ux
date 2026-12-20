import { Box, Stack, Typography } from '@mui/material'
import { expect, userEvent } from 'storybook/test'

import { SpatialSettingsProvider } from '@/components/spatial/core'
import { DepthCard, DepthStack } from '@/components/spatial/decor'
import { Button } from '@/components/ui/Button'
import { Card, CardContent } from '@/components/ui/Card'

import type { Meta, StoryObj } from '@storybook/react-vite'

const Product = ({ title, body }: { title: string; body: string }) => (
  <Card>
    <CardContent>
      <Typography variant='h6' component='h3' sx={{ mb: 1 }}>
        {title}
      </Typography>
      <Typography variant='body2' color='text.secondary' sx={{ mb: 2 }}>
        {body}
      </Typography>
      <Button variant='outline' size='sm'>
        詳しく見る
      </Button>
    </CardContent>
  </Card>
)

const meta = {
  title: 'Components/Spatial/DepthCard',
  component: DepthCard,
  parameters: {
    layout: 'padded',
    docs: {
      description: {
        component: [
          'CSS 3D で浅く浮く・傾くカードの包み（意匠 / decor）。中のカードはそのまま。',
          '',
          '- `flat`: 動かない / `lift`: 指したとき 8px 浮かぶ / `tilt`: 浮かんで、ポインタに合わせて 4° まで傾く',
          '- 文字を載せた面なので、傾きは 4°（絵だけの面の 6° より浅い）。影は elevation（静止は resting、浮いたら floating）',
          '- 動くのはマウス・ペンで指したときだけ。指の端末では動かない。フォーカスしたときは傾けない',
          '- 動きを減らす設定では flat に落ちる',
          '- data（量・状態を読む面）には使わない。浮きや傾きが量に見えるため',
        ].join('\n'),
      },
    },
  },
  argTypes: {
    variant: { control: 'inline-radio', options: ['flat', 'lift', 'tilt'] },
  },
  args: { variant: 'lift' },
  render: (args) => (
    <Box sx={{ maxWidth: 320 }}>
      <DepthCard {...args}>
        <Product title='Kaze Eats' body='近くの店から、温かいうちに届ける。' />
      </DepthCard>
    </Box>
  ),
} satisfies Meta<typeof DepthCard>

export default meta
type Story = StoryObj<typeof meta>

export const Lift: Story = {
  play: async ({ canvasElement }) => {
    const card = canvasElement.querySelector('[data-depth-variant]')
    await expect(card?.getAttribute('data-depth-state')).toBe('rest')
  },
}

/** 製品カード（LP）。傾きは 4° まで。添え絵は DepthStack（ロゴは平面のまま） */
export const Tilt: Story = {
  args: { variant: 'tilt' },
  render: (args) => (
    <Box sx={{ maxWidth: 320 }}>
      <DepthCard {...args}>
        <Card>
          <CardContent>
            <DepthStack scene='eats' size='card' sx={{ mb: 1 }} />
            <Typography variant='h6' component='h3'>
              Kaze Eats
            </Typography>
            <Typography variant='body2' color='text.secondary'>
              近くの店から、温かいうちに届ける。
            </Typography>
          </CardContent>
        </Card>
      </DepthCard>
    </Box>
  ),
}

export const Flat: Story = { args: { variant: 'flat' } }

/** 3 つを並べる。マウスで指して違いを見る */
export const Variants: Story = {
  render: () => (
    <Stack direction={{ xs: 'column', md: 'row' }} spacing={3}>
      {(['flat', 'lift', 'tilt'] as const).map((variant) => (
        <Box key={variant} sx={{ flex: 1, maxWidth: 320 }}>
          <DepthCard variant={variant}>
            <Product title={variant} body='指したときの奥行きの見せ方' />
          </DepthCard>
        </Box>
      ))}
    </Stack>
  ),
}

/** フォーカスしたときは傾けない（読んでいる文字を揺らさない） */
export const KeyboardFocus: Story = {
  args: { variant: 'tilt' },
  play: async ({ canvasElement }) => {
    await userEvent.tab()
    const card = canvasElement.querySelector('[data-depth-variant]')
    await expect(card?.contains(document.activeElement)).toBe(true)
  },
}

/** 動きを減らす設定。flat に落ちる */
export const ReducedMotion: Story = {
  args: { variant: 'tilt' },
  render: (args) => (
    <SpatialSettingsProvider motionOverride='reduce' persist={false}>
      <Box sx={{ maxWidth: 320 }}>
        <DepthCard {...args}>
          <Product title='Reduced motion' body='Cards stay flat.' />
        </DepthCard>
      </Box>
    </SpatialSettingsProvider>
  ),
  play: async ({ canvasElement }) => {
    const card = canvasElement.querySelector('[data-depth-variant]')
    await expect(card?.getAttribute('data-depth-variant')).toBe('flat')
  },
}
