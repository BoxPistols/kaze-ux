import { Box, Stack, Typography } from '@mui/material'
import { useEffect, useState } from 'react'
import { expect, waitFor, within } from 'storybook/test'

import { SpatialSettingsProvider } from '@/components/spatial/core'
import {
  JourneyScene,
  type JourneySceneProps,
} from '@/components/spatial/journey'

import type { Meta, StoryObj } from '@storybook/react-vite'

const BASE: JourneySceneProps = {
  progress: 0.46,
  stage: 'moving',
  originLabel: '品川センター',
  destinationLabel: '目黒区 青葉台',
  carrier: 'truck',
  ariaLabel:
    '品川センターから目黒区 青葉台までの道のり。配達中で、半分近くまで来ています',
}

/** 位置の更新の間隔（見本）。この間を 400ms 以内の補間でつなぐ */
const LIVE_STEP_MS = 2000

/** 走行中の見本。一定の間隔で少しずつ進め、届け先に着いたら止まる */
const LiveJourney = (props: JourneySceneProps) => {
  const [progress, setProgress] = useState(props.progress)
  useEffect(() => {
    const timer = window.setInterval(
      () => setProgress((p) => Math.min(1, p + 0.03)),
      LIVE_STEP_MS
    )
    return () => window.clearInterval(timer)
  }, [])
  const arrived = progress >= 1
  return (
    <JourneyScene
      {...props}
      progress={progress}
      stage={arrived ? 'arrived' : props.stage}
      stepMs={LIVE_STEP_MS}
    />
  )
}

const meta = {
  title: 'Components/Spatial/JourneyScene',
  component: JourneyScene,
  parameters: {
    layout: 'padded',
    docs: {
      description: {
        component: [
          '配達の道のり（情報の立体 / progress）。奥の発地から手前の届け先へ、いまどこまで来たかを見せる。',
          '',
          '- 既定は SVG と CSS の遠近で描く平面の図。画面の下ほど手前で、乗り物も目印も手前ほど大きい',
          '- 進んだ区間は太い実線、残りは細い破線（mapRoute のトークン）。乗り物は DS のアイコン',
          '- 開いたときは発地から今の位置まで走る（1200ms 以内）。更新は stepMs の間を 400ms 以内でつなぐ。動きを減らす設定ではどちらも出さない',
          '- `allowWebGL` のときだけ SceneFrame で包み、tier が medium 以上・画面内・idle で three の runtime を遅延で読む。視点は固定の斜めで、操作は受けない',
          '- 図は role=img と 1 文の読み上げを持つ。WebGL のときは要約と DOM の一覧も出す',
        ].join('\n'),
      },
    },
  },
  args: BASE,
  render: (args) => (
    <Box sx={{ maxWidth: 720 }}>
      <JourneyScene {...args} />
    </Box>
  ),
} satisfies Meta<typeof JourneyScene>

export default meta
type Story = StoryObj<typeof meta>

/** 走行中。一定の間隔で位置が更新され、その間を補間でつなぐ */
export const Moving: Story = {
  render: (args) => (
    <Box sx={{ maxWidth: 720 }}>
      <LiveJourney {...args} />
    </Box>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await expect(
      canvas.getByRole('img', { name: BASE.ariaLabel })
    ).toBeInTheDocument()
  },
}

/** 届いた。届け先の目印を塗って示す */
export const Arrived: Story = {
  args: {
    progress: 1,
    stage: 'arrived',
    ariaLabel: '目黒区 青葉台に届きました',
  },
}

/** 届かずに戻った。色を抜き、発地に置く */
export const Returned: Story = {
  args: {
    progress: 0,
    stage: 'returned',
    ariaLabel: '目黒区 青葉台へは届かず、品川センターへ戻りました',
  },
}

/** カードの中など。見出しを省き、目印を小さくする（Kaze Eats の配達員） */
export const Compact: Story = {
  args: {
    size: 'compact',
    carrier: 'scooter',
    originLabel: '風の台所 恵比寿店',
    destinationLabel: 'ご自宅',
    progress: 0.62,
    ariaLabel: '風の台所 恵比寿店からご自宅まで。配達員が向かっています',
  },
  render: (args) => (
    <Box sx={{ maxWidth: 360 }}>
      <JourneyScene {...args} />
    </Box>
  ),
}

/**
 * WebGL。tier が medium 以上・画面内・idle になったら立体で描く（切り替えは出さない）。
 * 低性能端末や WebGL の無い環境では、平面の図のまま要約と一覧を出す。
 */
export const WebGL: Story = {
  args: { allowWebGL: true, viewId: 'story-journey-webgl' },
  render: (args) => (
    <SpatialSettingsProvider tierOverride='high' persist={false}>
      <Box sx={{ maxWidth: 720 }}>
        <JourneyScene {...args} />
      </Box>
    </SpatialSettingsProvider>
  ),
  play: async ({ canvasElement }) => {
    const root = canvasElement.querySelector('[data-scene-intent="data"]')
    await waitFor(
      () => expect(root?.getAttribute('data-scene-state')).not.toBe('flat'),
      { timeout: 10000 }
    )
    await waitFor(
      () => expect(root?.getAttribute('data-scene-ready')).toBe('true'),
      { timeout: 10000 }
    )
  },
}

/** 動きを減らす。入りも補間もせず、最初から今の位置に置く */
export const ReducedMotion: Story = {
  render: (args) => (
    <SpatialSettingsProvider motionOverride='reduce' persist={false}>
      <Stack spacing={1} sx={{ maxWidth: 720 }}>
        <LiveJourney {...args} />
        <Typography variant='caption' color='text.secondary'>
          位置の更新はそのまま反映し、乗り物の輪も広げない
        </Typography>
      </Stack>
    </SpatialSettingsProvider>
  ),
}

/** ダーク。地・道・目印はテーマのトークンから取る */
export const Dark: Story = {
  args: { allowWebGL: true, viewId: 'story-journey-dark' },
  parameters: { forceDarkTheme: true },
}
