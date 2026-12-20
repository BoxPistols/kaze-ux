import InboxIcon from '@mui/icons-material/Inbox'
import SearchIcon from '@mui/icons-material/Search'
import ShoppingCartOutlinedIcon from '@mui/icons-material/ShoppingCartOutlined'
import { Box, Paper } from '@mui/material'

import { DepthStack } from '@/components/spatial/decor'
import { Button } from '@/components/ui/Button'
import { EmptyState } from '@/components/ui/feedback'

import type { Meta, StoryObj } from '@storybook/react-vite'

const meta = {
  title: 'Components/Feedback/EmptyState',
  component: EmptyState,
  parameters: {
    layout: 'padded',
    docs: {
      description: {
        component: [
          '一覧が 0 件のときに出す。',
          '',
          'ただ何も出さないと「読み込み中なのか」「壊れているのか」「本当に無いのか」が',
          '区別できない。**何が無いのか**と**次に何をすればよいか**を必ず出す。',
          '',
          '404 のような「経路の誤り」には NotFoundView を使う。',
          'こちらは「経路は正しいが中身が無い」ときのもの。',
          '',
          "画面全体（`size='page'`）のときだけ、`art` に意匠の絵（DepthStack）を渡せる。",
          '`icon` とは同時に渡せない。一覧の中（compact）では作業面に意匠を置かないので出さない。',
          '意匠は aria-hidden で、題名と説明だけで意味が通るように書く。',
        ].join('\n'),
      },
    },
  },
  argTypes: {
    title: { control: 'text' },
    description: { control: 'text' },
    size: { control: 'inline-radio', options: ['compact', 'page'] },
    titleComponent: {
      control: 'inline-radio',
      options: ['p', 'h1', 'h2', 'h3'],
      description:
        '題名を見出しにするときの要素。画面にほかの見出しが無いときは h1 を渡す',
    },
  },
  args: {
    title: 'まだ履歴がありません',
  },
} satisfies Meta<typeof EmptyState>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}

/** 説明と次の一手まで置いた形。基本はこれを使う */
export const WithAction: Story = {
  args: {
    icon: <ShoppingCartOutlinedIcon />,
    title: 'カートは空です',
    description: '店舗から商品を追加すると、ここに表示されます',
    action: <Button variant='default'>店舗を探す</Button>,
  },
}

/**
 * 空の状態が画面の主題になるとき（空のカート画面など）は、題名を h1 にする。
 * 一覧の中に差し込むときは既定のまま（見出しにしない）でよい
 */
export const AsPageHeading: Story = {
  args: {
    icon: <ShoppingCartOutlinedIcon />,
    title: 'カートは空です',
    description: '店舗から商品を追加すると、ここに表示されます',
    titleComponent: 'h1',
  },
}

/** 検索結果が 0 件。条件を戻す導線を必ず添える */
export const NoSearchResult: Story = {
  args: {
    icon: <SearchIcon />,
    title: '該当する店舗がありません',
    description: '検索語やカテゴリを変えてみてください',
    action: <Button variant='outline'>条件をクリア</Button>,
  },
}

/** カードやパネルの中に差し込むときは compact */
export const Compact: Story = {
  args: {
    icon: <InboxIcon />,
    title: '未割当のタスクはありません',
    size: 'compact',
  },
  render: (args) => (
    <Paper variant='outlined' sx={{ maxWidth: 480, borderRadius: 2 }}>
      <EmptyState {...args} />
    </Paper>
  ),
}

/** 説明が無いときは詰めて出す（空きだけが残らないように） */
export const TitleOnly: Story = {
  args: { title: 'データがありません', size: 'compact' },
  render: (args) => (
    <Box sx={{ maxWidth: 480 }}>
      <EmptyState {...args} />
    </Box>
  ),
}

/**
 * 画面全体の空の状態に、意匠の絵（DepthStack 'empty'）を添える。
 * 絵は CSS 3D で three を読まない。aria-hidden で、題名と説明だけで意味が通る
 */
export const WithArt: Story = {
  args: {
    title: 'カートは空です',
    description: '店舗から商品を追加すると、ここに表示されます',
    titleComponent: 'h1',
  },
  render: (args) => (
    <EmptyState
      title={args.title}
      description={args.description}
      titleComponent={args.titleComponent}
      art={<DepthStack scene='empty' size='page' />}
      action={<Button variant='default'>店舗を探す</Button>}
    />
  ),
}

/** compact では art を渡しても出さない（作業面に意匠を置かない） */
export const ArtIgnoredWhenCompact: Story = {
  args: { title: '未割当のタスクはありません', size: 'compact' },
  render: (args) => (
    <Paper variant='outlined' sx={{ maxWidth: 480, borderRadius: 2 }}>
      <EmptyState
        title={args.title}
        size='compact'
        art={<DepthStack scene='empty' size='page' />}
      />
    </Paper>
  ),
}
