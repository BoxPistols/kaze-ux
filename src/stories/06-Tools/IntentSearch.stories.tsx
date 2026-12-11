// 意図検索 — Storybook Story

import { IntentSearch } from './intentSearch/IntentSearch'

import type { Meta, StoryObj } from '@storybook/react-vite'

const meta: Meta<typeof IntentSearch> = {
  title: 'Tools/Intent Search',
  component: IntentSearch,
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        component:
          '「削除していいか確かめたい」のような、やりたいことの文から部品を探す。部品名を知らない人のための入口。辞書（intentCatalog）と部品メタデータだけで動き、通信も AI も使わない。',
      },
    },
  },
}

export default meta
type Story = StoryObj<typeof IntentSearch>

export const Default: Story = {}
