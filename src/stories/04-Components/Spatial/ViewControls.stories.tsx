import { Box, Stack, Typography } from '@mui/material'

import {
  cameraCssTransform,
  fitAllAction,
  SceneViewport,
  useReducerViewApi,
  ViewControls,
  type ViewControlPreset,
} from '@/components/spatial/core'
import { DsLocaleProvider, useDsMessages } from '@/locale/DsLocaleProvider'
import { spatialDecor } from '@/themes/spatialTokens'
import type { DataEncoding } from '@/types/spatial'

import type { Meta, StoryObj } from '@storybook/react-vite'

/** 格子の数（実演用の床） */
const GRID = 6

/**
 * 実演用の床。three を使わず、CSS 3D で視点（pitch / bearing / zoom）を写す。
 * 実際の画面では SceneFrame の renderSpatial の中で runtime が描く。
 */
const Demo = ({
  encoding = 'compare',
  presets,
  orientation = 'vertical',
  withFitAll = false,
}: {
  encoding?: DataEncoding
  presets?: readonly ViewControlPreset[]
  orientation?: 'vertical' | 'horizontal'
  withFitAll?: boolean
}) => {
  const t = useDsMessages().spatial
  const { api, camera } = useReducerViewApi({ encoding, mode: 'spatial' })
  const scale =
    api.navigation === 'map' ? 1 + (camera.zoom - 6) * 0.1 : camera.zoom
  return (
    <Stack
      direction={orientation === 'vertical' ? 'row' : 'column'}
      spacing={2}
      sx={{ alignItems: 'flex-start' }}>
      <SceneViewport
        label='実演用の床'
        kind={api.navigation === 'map' ? 'map' : 'scene'}
        navigation={api.navigation}
        api={api}
        count={GRID * GRID}
        sx={{
          width: 360,
          height: 280,
          display: 'grid',
          placeItems: 'center',
          overflow: 'hidden',
          border: 1,
          borderColor: 'divider',
          borderRadius: 1,
          bgcolor: 'background.default',
          perspective: `${spatialDecor.perspective}px`,
        }}>
        <Box
          aria-hidden='true'
          sx={{
            width: 180,
            height: 180,
            display: 'grid',
            gridTemplateColumns: `repeat(${GRID}, 1fr)`,
            transform: `${cameraCssTransform(camera)} scale(${Math.max(0.3, Math.min(2, scale))}) translate(${-camera.center[0] * 20}px, ${camera.center[1] * 20}px)`,
            transformStyle: 'preserve-3d',
            border: 2,
            borderColor: 'primary.main',
          }}>
          {Array.from({ length: GRID * GRID }, (_, i) => (
            <Box
              key={i}
              sx={{
                border: 1,
                borderColor: 'divider',
                bgcolor: i === 0 ? 'primary.main' : 'background.paper',
              }}
            />
          ))}
        </Box>
      </SceneViewport>
      <Stack spacing={1}>
        <ViewControls
          api={api}
          presets={presets}
          orientation={orientation}
          extraActions={
            withFitAll ? [fitAllAction(api, t.controls.fitAll)] : undefined
          }
        />
        <Typography
          variant='caption'
          color='text.secondary'
          sx={{ fontVariantNumeric: 'tabular-nums' }}>
          pitch {Math.round(camera.pitch)}° / bearing{' '}
          {Math.round(camera.bearing)}° / zoom {camera.zoom.toFixed(2)}
        </Typography>
      </Stack>
    </Stack>
  )
}

const meta = {
  title: 'Components/Spatial/ViewControls',
  component: ViewControls,
  parameters: {
    layout: 'padded',
    docs: {
      description: {
        component: [
          '視点の操作ボタン。ジェスチャーとキー操作の代わりになる手段で、',
          'MapLibre の NavigationControl を置き換える。',
          '',
          '- Tooltip に対応するキーを出す（キー操作を覚える手がかり）',
          '- 方位磁針は押すと北、長押し（または Shift + 押す）で真上から',
          '- 「元の視点に戻す」は既定の視点にいないときだけ押せる',
          '- 指の端末では各ボタンを 44px にする',
          '',
          '床をクリックしてフォーカスすると、矢印・Shift + 矢印・+ / -・Home・F が効く。',
          '動き終わりから 500ms 後に、視点の要約を 1 回だけ読み上げる。',
        ].join('\n'),
      },
    },
  },
  args: { api: null },
} satisfies Meta<typeof ViewControls>

export default meta
type Story = StoryObj<typeof meta>

/** 物を回して見る流儀（行列の柱など）。真上と斜めの視点を切り替える */
export const Orbit: Story = {
  render: () => <Demo encoding='compare' presets={['top', 'iso']} />,
}

/** 形を見る流儀（積み付けなど）。正面と側面も選べる */
export const Shape: Story = {
  render: () => (
    <Demo encoding='shape' presets={['top', 'iso', 'front', 'side']} />
  ),
}

/** 地図の流儀。方位磁針を出し、回転のボタンは出さない */
export const MapNavigation: Story = {
  render: () => <Demo encoding='geo' withFitAll />,
}

/** 横に並べる */
export const Horizontal: Story = {
  render: () => (
    <Demo
      encoding='compare'
      presets={['top', 'iso']}
      orientation='horizontal'
    />
  ),
}

/** 英語のプロダクトでは DsLocaleProvider で切り替える */
export const English: Story = {
  render: () => (
    <DsLocaleProvider locale='en'>
      <Demo encoding='compare' presets={['top', 'iso']} withFitAll />
    </DsLocaleProvider>
  ),
}
