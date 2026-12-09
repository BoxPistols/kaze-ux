import { PageErrorBoundary } from '@/components/ui/feedback'

import type { Meta, StoryObj } from '@storybook/react-vite'

/** 境界の表示を見せるために、必ず失敗する子 */
const Broken = (): never => {
  throw new Error('story: 読み込み失敗の再現')
}

const meta = {
  title: 'Components/Feedback/PageErrorBoundary',
  component: PageErrorBoundary,
  parameters: {
    layout: 'padded',
    docs: {
      description: {
        component: [
          '画面の読み込み・描画の失敗を受け止める境界。',
          '',
          '`React.lazy` で分割した画面は、移動先のコード取得が通信断などで',
          '失敗しうる。`Suspense` は待ち時間しか扱わないため、境界が無いと',
          'ヘッダーやナビゲーションごと白紙になる。`Suspense` の外側に置く。',
          '',
          '`resetKey` に経路（pathname）を渡すと、別の画面へ移動したときに',
          '自動で復帰する。',
          '',
          '待ち時間には PageLoading、経路の誤りには NotFoundView を使う。',
        ].join('\n'),
      },
    },
  },
  argTypes: {
    title: { control: 'text' },
    description: { control: 'text' },
    retryLabel: { control: 'text' },
  },
  args: {
    children: <Broken />,
    // story の中でページごと再読み込みしない
    onRetry: () => undefined,
  },
} satisfies Meta<typeof PageErrorBoundary>

export default meta
type Story = StoryObj<typeof meta>

/** 子が失敗したときの表示 */
export const Default: Story = {}

/** 文言を画面に合わせて差し替える */
export const CustomMessage: Story = {
  args: {
    title: '地図を読み込めませんでした',
    description: '時間をおいて、もう一度お試しください。',
    retryLabel: 'もう一度試す',
  },
}
