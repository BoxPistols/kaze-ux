import { Box, Stack, Typography } from '@mui/material'
import { useState } from 'react'

import { AnimatedNumber } from '@/components/ui/animated-number'
import { Button } from '@/components/ui/Button'
import { StatCard } from '@/components/ui/stat-card'

import type { Meta, StoryObj } from '@storybook/react-vite'

const meta = {
  title: 'Components/UI/AnimatedNumber',
  component: AnimatedNumber,
  parameters: {
    layout: 'padded',
    docs: {
      description: {
        component: [
          '値が変わったことを、数字の送りで伝える数値表示。',
          '',
          '数字が瞬時に入れ替わると、どの数字が変わったのかを見落とす。',
          '前の値から新しい値へ短く送ることで「いま変わった」を目に入れる。',
          '',
          '初回の表示では動かさない（0 からの数え上げは状態を表さない）。',
          '`prefers-reduced-motion` のときは即時に替える。',
          '',
          'KazeLogistics の集計表示で必要になり、DS に取り込んだ。',
          'StatCard は、整数の `value` を渡すとこの部品で数字を送る。',
        ].join('\n'),
      },
    },
  },
  argTypes: {
    value: {
      control: 'number',
      description: '表示する数値。変わると前の値から新しい値へ数字を送る',
    },
    duration: {
      control: 'select',
      options: ['instant', 'micro', 'short', 'macro', 'long', 'scene'],
      description: '数字を送る時間。既定は macro（240ms）',
    },
    format: {
      control: false,
      description: '表示の整形。既定は四捨五入した整数',
    },
  },
  args: { value: 128 },
} satisfies Meta<typeof AnimatedNumber>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}

/** 値を変えると、前の値から新しい値へ数字を送る */
export const OnChange: Story = {
  render: () => {
    const Demo = () => {
      const [count, setCount] = useState(12)
      return (
        <Stack spacing={4} sx={{ alignItems: 'flex-start' }}>
          <Typography sx={{ fontSize: 40, fontWeight: 700, lineHeight: 1 }}>
            <AnimatedNumber value={count} />
            <Box component='span' sx={{ fontSize: '0.5em', ml: 0.5 }}>
              件
            </Box>
          </Typography>
          <Stack direction='row' spacing={2}>
            <Button variant='outline' onClick={() => setCount((n) => n - 1)}>
              1 減らす
            </Button>
            <Button variant='outline' onClick={() => setCount((n) => n + 1)}>
              1 増やす
            </Button>
            <Button onClick={() => setCount((n) => n + 25)}>25 増やす</Button>
          </Stack>
        </Stack>
      )
    }
    return <Demo />
  },
}

/** 整形を渡す。桁区切りや単位を付けても、送りの途中まで同じ書式で出る */
export const Formatted: Story = {
  render: () => {
    const Demo = () => {
      const [weight, setWeight] = useState(1200)
      return (
        <Stack spacing={4} sx={{ alignItems: 'flex-start' }}>
          <Typography sx={{ fontSize: 28, fontWeight: 700 }}>
            <AnimatedNumber
              value={weight}
              format={(n) => `${Math.round(n).toLocaleString('ja-JP')} kg`}
            />
          </Typography>
          <Button variant='outline' onClick={() => setWeight((n) => n + 850)}>
            850kg 積む
          </Button>
        </Stack>
      )
    }
    return <Demo />
  },
}

/** StatCard に整数と単位を渡すと、変化を数字の送りで伝える */
export const InStatCard: Story = {
  render: () => {
    const Demo = () => {
      const [pending, setPending] = useState(7)
      return (
        <Stack spacing={4} sx={{ maxWidth: 320 }}>
          <StatCard
            label='未割当の荷物'
            value={pending}
            unit='件'
            caption='配車するとここが減る'
          />
          <Button
            variant='outline'
            disabled={pending === 0}
            onClick={() => setPending((n) => Math.max(0, n - 1))}>
            1 件を配車する
          </Button>
        </Stack>
      )
    }
    return <Demo />
  },
}
