import { Box, Stack, Typography } from '@mui/material'

import {
  SpatialPreferences,
  SpatialSettingsProvider,
  useRenderTier,
  useSpatialReducedMotion,
  useSpatialSettings,
} from '@/components/spatial/core'
import { DsLocaleProvider } from '@/locale/DsLocaleProvider'

import type { Meta, StoryObj } from '@storybook/react-vite'

/** いまの設定と、そこから決まった描画の段 */
const Readout = () => {
  const { motion, quality } = useSpatialSettings()
  const { tier, reason } = useRenderTier()
  const reduced = useSpatialReducedMotion()
  return (
    <Box
      component='dl'
      sx={{
        m: 0,
        display: 'grid',
        gridTemplateColumns: 'auto 1fr',
        columnGap: 2,
        rowGap: 0.5,
        typography: 'caption',
        color: 'text.secondary',
        '& dt': { fontWeight: 700 },
        '& dd': { m: 0, fontVariantNumeric: 'tabular-nums' },
      }}>
      <dt>motion</dt>
      <dd>
        {motion}（reduced: {String(reduced)}）
      </dd>
      <dt>quality</dt>
      <dd>{quality}</dd>
      <dt>tier</dt>
      <dd>
        {tier}（{reason}）
      </dd>
    </Box>
  )
}

const meta = {
  title: 'Components/Spatial/SpatialPreferences',
  component: SpatialPreferences,
  parameters: {
    layout: 'padded',
    docs: {
      description: {
        component: [
          '空間表示の設定（動き・立体表示の品質）。アプリの設定画面に置く。',
          '',
          '- 動き: 端末の設定に従う / 減らす。「減らす」は OS の設定に関わらず効き、',
          '  配下の useReducedMotion() も true を返す（3D 以外の動きもまとめて止まる）',
          '- 立体表示: 自動 / 省電力 / 使わない。「使わない」では data は平面、decor は静止画',
          '',
          '値は SpatialSettingsProvider（無ければ既定の store）に入り、',
          "localStorage の 'kaze:spatial-settings' に保存される。",
          '描画の段は ?3d=off|low|medium|high、または localStorage の kaze:3d-tier で固定できる（検査用）。',
        ].join('\n'),
      },
    },
  },
} satisfies Meta<typeof SpatialPreferences>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {
  render: () => (
    <SpatialSettingsProvider persist={false}>
      <Stack spacing={2} sx={{ maxWidth: 360 }}>
        <SpatialPreferences />
        <Readout />
      </Stack>
    </SpatialSettingsProvider>
  ),
}

/** 設定画面の中に置くときは見出しを外す（群れの名前は残る） */
export const WithoutTitle: Story = {
  render: () => (
    <SpatialSettingsProvider persist={false}>
      <Stack spacing={1} sx={{ maxWidth: 360 }}>
        <Typography variant='h6' component='h2'>
          表示
        </Typography>
        <SpatialPreferences showTitle={false} />
      </Stack>
    </SpatialSettingsProvider>
  ),
}

export const English: Story = {
  render: () => (
    <DsLocaleProvider locale='en'>
      <SpatialSettingsProvider persist={false}>
        <Stack spacing={2} sx={{ maxWidth: 360 }}>
          <SpatialPreferences />
          <Readout />
        </Stack>
      </SpatialSettingsProvider>
    </DsLocaleProvider>
  ),
}
