import { Box } from '@mui/material'

import { MapFallback } from '@/components/map/MapFallback'
import { MapLibre } from '@/components/MapLibre'

import type { Meta, StoryObj } from '@storybook/react-vite'

const meta: Meta<typeof MapLibre> = {
  title: 'Components/Maps/MapLibre',
  component: MapLibre,
  parameters: {
    docs: { disable: true },
    layout: 'fullscreen',
    fullscreenNoPadding: true, // フルスクリーン時のみパディングなし
  },
  decorators: [
    (Story) => (
      <Box sx={{ width: '100vw', height: '100vh', p: 1 }}>
        <Story />
      </Box>
    ),
  ],
  tags: ['map', 'geolocation', 'interactive'],
  argTypes: {
    latitude: {
      control: { type: 'number', min: -90, max: 90, step: 0.000001 },
      description: '緯度',
    },
    longitude: {
      control: { type: 'number', min: -180, max: 180, step: 0.000001 },
      description: '経度',
    },
    zoom: {
      control: { type: 'number', min: 2.5, max: 18, step: 0.1 },
      description: 'ズームレベル',
    },
    embedded: {
      control: 'boolean',
      description:
        'ページに埋め込んでいるか（Ctrl / ⌘ + スクロールと 2 本指でだけ動かす）',
    },
  },
}

export default meta

type Story = StoryObj<typeof MapLibre>

export const Default: Story = {
  args: {
    latitude: 35.6809591,
    longitude: 139.7673068,
    zoom: 6,
  },
}

export const LowZoom: Story = {
  args: {
    latitude: 35.6809591,
    longitude: 139.7673068,
    zoom: 4,
  },
}

export const NewYork: Story = {
  args: {
    latitude: 40.7128,
    longitude: -74.006,
    zoom: 3.5,
  },
}

/** WebGL が無いときの代わり（等距円筒図法の SVG） */
export const Fallback: Story = {
  render: () => (
    <MapFallback
      title='地図'
      status='unsupported'
      center={[139.7673068, 35.6809591]}
      zoom={6}
      sx={{ height: '100%' }}
    />
  ),
}
