import { Box } from '@mui/material'

import type { MapColumnItem } from '@/components/map/mapColumns'
import { MapFallback } from '@/components/map/MapFallback'
import { Map3D } from '@/components/Map3D'

import type { Meta, StoryObj } from '@storybook/react-vite'

/** 拠点に溜まった荷物の件数（高さで量を示し、数値を名札と表に添える） */
const DEPOT_COLUMNS: MapColumnItem[] = [
  {
    id: 'tokyo',
    label: '東京',
    value: 12,
    unit: '件',
    position: [139.767, 35.681],
  },
  {
    id: 'yokohama',
    label: '横浜',
    value: 7,
    unit: '件',
    position: [139.638, 35.444],
  },
  {
    id: 'saitama',
    label: 'さいたま',
    value: 4,
    unit: '件',
    position: [139.645, 35.861],
  },
  {
    id: 'chiba',
    label: '千葉',
    value: 0,
    unit: '件',
    position: [140.123, 35.605],
  },
  {
    id: 'hachioji',
    label: '八王子',
    value: 2,
    unit: '件',
    position: [139.316, 35.656],
  },
]

const meta: Meta<typeof Map3D> = {
  title: 'Components/Maps/Map3D',
  component: Map3D,
  parameters: {
    // document 非表示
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
    pitch: {
      control: { type: 'number', min: 0, max: 60, step: 1 },
      description:
        'ピッチ。渡すとこの視点で固定し、平面・立体の切り替えを出さない',
    },
    bearing: {
      control: { type: 'number', min: -180, max: 180, step: 1 },
      description: 'ベアリング。pitch と同じく、渡すと固定する',
    },
    defaultMode: {
      control: 'inline-radio',
      options: ['flat', 'spatial'],
      description: '利用者がまだ選んでいないときの表示（既定は平面）',
    },
    embedded: {
      control: 'boolean',
      description:
        'ページに埋め込んでいるか（Ctrl / ⌘ + スクロールと 2 本指でだけ動かす）',
    },
    terrain: {
      control: 'boolean',
      description: '起伏（地形と陰影）を描く',
    },
  },
}

export default meta

type Story = StoryObj<typeof Map3D>

/** 既定は真上（平面）。左上の切り替えで立体にする */
export const Default: Story = {
  args: {
    latitude: 35.6809591,
    longitude: 139.7673068,
    zoom: 9,
  },
}

/** 立体（mapCamera.tilted）から始める */
export const Spatial: Story = {
  args: {
    latitude: 35.6809591,
    longitude: 139.7673068,
    zoom: 9,
    defaultMode: 'spatial',
  },
}

/** 量を高さで示す柱。立体にすると立ち上がり、数値は名札と下の表に出る */
export const Columns: Story = {
  args: {
    latitude: 35.62,
    longitude: 139.7,
    zoom: 8.5,
    label: '拠点の在庫',
    columns: DEPOT_COLUMNS,
    defaultMode: 'spatial',
  },
}

/** 起伏（外部の標高タイルを読む）。立体で見る */
export const Terrain: Story = {
  args: {
    latitude: 35.3606,
    longitude: 138.7274,
    zoom: 10,
    terrain: true,
    defaultMode: 'spatial',
  },
}

/** WebGL が無いときの代わり（等距円筒図法の SVG と表） */
export const Fallback: Story = {
  render: () => (
    <MapFallback
      title='拠点の在庫'
      status='unsupported'
      center={[139.7, 35.62]}
      zoom={8.5}
      items={DEPOT_COLUMNS}
      sx={{ height: '100%' }}
    />
  ),
}
