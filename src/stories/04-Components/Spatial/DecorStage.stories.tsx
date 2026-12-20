import { Box, Stack, Typography } from '@mui/material'
import { expect, waitFor } from 'storybook/test'

import { SpatialSettingsProvider } from '@/components/spatial/core'
import { DECOR_SCENE_IDS, DecorStage } from '@/components/spatial/decor'

import type { Meta, StoryObj } from '@storybook/react-vite'

const meta = {
  title: 'Components/Spatial/DecorStage',
  component: DecorStage,
  parameters: {
    layout: 'padded',
    docs: {
      description: {
        component: [
          'WebGL の意匠（decor）の器。LP のヒーローのような「取り除いても情報が減らない指定の場所」に 1 画面 1 つだけ置く。',
          '',
          '- 色・イベント・children・ラベルの prop を持たない',
          '- 静止画は DepthStack（CSS 3D）。aspectRatio で寸法を予約するので、WebGL に替わってもレイアウトは揺れない',
          '- tier が medium 以上・画面内・idle・動きを減らさない（Save-Data・強制カラーは tier が落とす）ときだけ、three の WindScene を遅延で読む',
          '- WindScene: KazeLighting と和紙・墨の材質。風の帯は InstancedMesh。hero の固定視点で、4°/s 以下でゆっくり回り、30fps に間引いて 5 秒で止まる（frameloop は never）',
          '- マウス・ペンのときだけ ±6° の視差。指の端末と動きを減らす設定では動かない',
          '- canvas の枠は decor 1 つまで。data の立体が来たら枠を譲り、静止画へ戻る',
          '- aria-hidden・role=presentation・pointer-events: none。タブで止まらない',
        ].join('\n'),
      },
    },
  },
  argTypes: {
    scene: { control: 'select', options: DECOR_SCENE_IDS },
    size: {
      control: 'inline-radio',
      options: ['hero', 'band', 'page', 'card'],
    },
  },
  args: { scene: 'kaze', size: 'hero' },
} satisfies Meta<typeof DecorStage>

export default meta
type Story = StoryObj<typeof meta>

/** 端末の力に従う（既定）。WebGL を使えないときは静止画のまま */
export const Default: Story = {}

/** WebGL（tier を high に固定）。idle の後に風の庭へ溶けて替わる */
export const WebGL: Story = {
  render: (args) => (
    <SpatialSettingsProvider tierOverride='high' persist={false}>
      <DecorStage {...args} />
    </SpatialSettingsProvider>
  ),
  play: async ({ canvasElement }) => {
    const root = canvasElement.querySelector('[data-scene-intent="decor"]')
    await expect(root?.getAttribute('aria-hidden')).toBe('true')
    await waitFor(
      () => expect(root?.getAttribute('data-scene-ready')).toBe('true'),
      { timeout: 10000 }
    )
  },
}

/** 動きを減らす設定。three を読まず、静止画だけを出す */
export const ReducedMotion: Story = {
  render: (args) => (
    <SpatialSettingsProvider
      tierOverride='high'
      motionOverride='reduce'
      persist={false}>
      <DecorStage {...args} />
    </SpatialSettingsProvider>
  ),
  play: async ({ canvasElement }) => {
    const root = canvasElement.querySelector('[data-scene-intent="decor"]')
    await expect(root?.getAttribute('data-scene-state')).toBe('fallback')
    await expect(canvasElement.querySelector('canvas')).toBeNull()
  },
}

/** 低性能端末（tier low）。意匠は CSS（DepthStack）で描く */
export const LowTier: Story = {
  render: (args) => (
    <SpatialSettingsProvider tierOverride='low' persist={false}>
      <DecorStage {...args} />
    </SpatialSettingsProvider>
  ),
}

/** LP のヒーローの置き方。見出しは DOM（LCP は文字が担う）、意匠は右半分 */
export const HeroLayout: Story = {
  render: (args) => (
    <SpatialSettingsProvider tierOverride='high' persist={false}>
      <Box
        sx={{
          display: 'grid',
          gap: 4,
          alignItems: 'center',
          gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' },
        }}>
        <Stack spacing={1.5}>
          <Typography variant='h3' component='h1'>
            風シリーズ
          </Typography>
          <Typography variant='body1' color='text.secondary'>
            墨で書かれ、風で運ばれる。意匠は取り除いても文意が変わらない場所にだけ置く。
          </Typography>
        </Stack>
        <DecorStage {...args} />
      </Box>
    </SpatialSettingsProvider>
  ),
}
