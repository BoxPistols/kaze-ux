import { Box, Stack, Typography } from '@mui/material'
import { expect } from 'storybook/test'

import { SpatialSettingsProvider } from '@/components/spatial/core'
import {
  DECOR_SCENE_IDS,
  DepthStack,
  type DecorSceneId,
} from '@/components/spatial/decor'

import type { Meta, StoryObj } from '@storybook/react-vite'

/** 構図の説明（story の見出し用。部品は文字を持たない） */
const SCENE_NOTE: Record<DecorSceneId, string> = {
  kaze: 'kaze — 球（LP・風シリーズ全体）',
  eats: 'eats — 立方体（Kaze Eats）',
  logistics: 'logistics — 四面体（物流・sky-kaze）',
  neutral: 'neutral — 円柱（SaaS ダッシュボードなど）',
  lost: 'lost — 404。紙が散り、稜線が途切れ、立体が紙の外で倒れかけている',
  empty: 'empty — 空の状態。紙の盆と、まだ何も置かれていない枠',
}

const meta = {
  title: 'Components/Spatial/DepthStack',
  component: DepthStack,
  parameters: {
    layout: 'padded',
    docs: {
      description: {
        component: [
          'CSS 3D で描く意匠（decor）。three は使わない。',
          '',
          '- 和紙の層・浅葱の風・製品の基本立体・墨の稜線を SVG の層にし、`--kaze-3d-layer-gap` の間隔で translateZ で重ねる',
          '- 層は奥へ退くだけ。手前の層は Z=0（文字と同じ面）で、文字を拡大したり、文字より手前に出たりしない',
          '- 開いたときに層が奥へ広がる動きが 1 回だけ。5 秒以内に止まる。動きを減らす設定では最初から静止',
          '- マウス・ペンのときだけ、ポインタに合わせて 6° まで傾く視差。指の端末では傾かない',
          '- aria-hidden・role=presentation。色・文字・イベントの prop を持たない（意匠は情報を持たない）',
          '- 状態色と紅は使わない。風は不透明度 0.24 以下',
          '',
          '置いてよい場所: 404（NotFoundView）、page サイズの EmptyState、製品カードの添え絵、ホームの帯。作業面（フォーム・表・地図）には置かない。',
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
} satisfies Meta<typeof DepthStack>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {
  play: async ({ canvasElement }) => {
    const root = canvasElement.querySelector('[data-decor-scene]')
    await expect(root?.getAttribute('aria-hidden')).toBe('true')
    await expect(root?.querySelectorAll('button, a, [tabindex]').length).toBe(0)
  },
}

/** 構図の一覧。製品の世界観 4 つと、404・空の状態 */
export const Scenes: Story = {
  render: () => (
    <Box
      sx={{
        display: 'grid',
        gap: 3,
        gridTemplateColumns: {
          xs: '1fr',
          sm: 'repeat(2, 1fr)',
          md: 'repeat(3, 1fr)',
        },
      }}>
      {DECOR_SCENE_IDS.map((scene) => (
        <Stack key={scene} spacing={1} sx={{ alignItems: 'center' }}>
          <DepthStack scene={scene} size='page' />
          <Typography variant='caption' color='text.secondary'>
            {SCENE_NOTE[scene]}
          </Typography>
        </Stack>
      ))}
    </Box>
  ),
}

/** 寸法の段。小さな絵ほど奥行きを浅くする（depthScale） */
export const Sizes: Story = {
  render: (args) => (
    <Stack spacing={3}>
      <DepthStack scene={args.scene} size='band' />
      <Stack direction='row' spacing={3} sx={{ alignItems: 'flex-end' }}>
        <DepthStack scene={args.scene} size='page' />
        <DepthStack scene={args.scene} size='card' />
      </Stack>
    </Stack>
  ),
}

/** 動きを減らす設定。入りも視差も無く、奥行き（層の重なり）だけが残る */
export const ReducedMotion: Story = {
  render: (args) => (
    <SpatialSettingsProvider motionOverride='reduce' persist={false}>
      <DepthStack {...args} />
    </SpatialSettingsProvider>
  ),
  play: async ({ canvasElement }) => {
    const root = canvasElement.querySelector('[data-decor-scene]')
    await expect(root?.getAttribute('data-decor-motion')).toBe('still')
  },
}

/** 文字と重ねる。文字は Z=0 のまま、意匠は奥へ退く。文字の背後の風は 0.24 以下 */
export const BehindText: Story = {
  args: { scene: 'kaze', size: 'band' },
  render: (args) => (
    <Box sx={{ position: 'relative', display: 'grid' }}>
      <Box sx={{ gridArea: '1 / 1' }}>
        <DepthStack {...args} />
      </Box>
      <Stack
        sx={{
          gridArea: '1 / 1',
          justifyContent: 'center',
          px: 4,
          position: 'relative',
        }}>
        <Typography variant='h4' component='p'>
          風が運ぶ、次の一皿
        </Typography>
        <Typography variant='body2' color='text.secondary'>
          意匠は情報を持たない。取り除いても文意は変わらない
        </Typography>
      </Stack>
    </Box>
  ),
}

/** English。部品は文字を持たないので、言語で見た目は変わらない */
export const English: Story = {
  args: { scene: 'logistics', size: 'page' },
  render: (args) => (
    <Stack spacing={1} sx={{ alignItems: 'flex-start' }}>
      <DepthStack {...args} />
      <Typography variant='caption' color='text.secondary'>
        Decor carries no text or meaning; it is hidden from assistive tech.
      </Typography>
    </Stack>
  ),
}
