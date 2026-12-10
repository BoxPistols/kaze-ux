import DoorFrontIcon from '@mui/icons-material/DoorFront'
import HowToRegIcon from '@mui/icons-material/HowToReg'
import MarkunreadMailboxIcon from '@mui/icons-material/MarkunreadMailbox'
import { Box } from '@mui/material'
import { useState } from 'react'

import {
  ChoiceCardGroup,
  type ChoiceCardGroupProps,
} from '@/components/ui/choice-card'

import type { Meta, StoryObj } from '@storybook/react-vite'

const HANDOVER_OPTIONS = [
  {
    value: 'in_person',
    label: '対面で受け取る',
    description: 'ドライバーが直接お渡しします',
    icon: <HowToRegIcon />,
  },
  {
    value: 'locker',
    label: '宅配ボックスに入れてもらう',
    description: '不在でも受け取れます',
    icon: <MarkunreadMailboxIcon />,
  },
  {
    value: 'doorstep',
    label: '玄関前に置いてもらう',
    description: '不在でも受け取れます。盗難・雨の補償はありません',
    icon: <DoorFrontIcon />,
  },
]

/** 選んだ値を持つ。ストーリー上で実際に選び直せるようにする */
const Stateful = (args: ChoiceCardGroupProps) => {
  const [value, setValue] = useState(args.value)
  return (
    <Box sx={{ maxWidth: 560 }}>
      <ChoiceCardGroup {...args} value={value} onChange={setValue} />
    </Box>
  )
}

const meta = {
  title: 'Components/UI/ChoiceCardGroup',
  component: ChoiceCardGroup,
  parameters: {
    layout: 'padded',
    docs: {
      description: {
        component: [
          'カードの形をしたラジオボタンの組。2〜4 個の選択肢から 1 つを選び、選択肢ごとに説明を添えたい場面で使う。',
          '',
          '見た目はカードだが、中身は本物のラジオボタン（`fieldset` + `legend`）。',
          '矢印キーで選べて、読み上げでも「n 個のうち 1 つを選ぶ」と伝わる。',
          '選んだ印は枠の色だけに頼らず、内側の線とラジオの絵でも示す。',
          '',
          '選択肢が 5 個以上、または説明が要らないときは CustomSelect や ToggleButtonGroup を使う。',
          '',
          'KazeLogistics の追跡ページ（受け取り方法の選択）で組んだものを DS に取り込んだ。',
        ].join('\n'),
      },
    },
  },
  argTypes: {
    legend: { control: 'text' },
    columns: { control: 'inline-radio', options: [1, 2, 3] },
    status: { control: 'text' },
  },
  args: {
    legend: 'お届けの前なら、いつでも選び直せます。',
    options: HANDOVER_OPTIONS,
    value: 'in_person',
    onChange: () => undefined,
  },
  render: (args) => <Stateful {...args} />,
} satisfies Meta<typeof ChoiceCardGroup>

export default meta
type Story = StoryObj<typeof meta>

/** 既定は縦並び。説明文が折り返さず、上から順に読める */
export const Default: Story = {}

/** 選び直した結果を 1 文で添える。`role='status'` で読み上げにも伝わる */
export const WithStatus: Story = {
  args: {
    value: 'locker',
    status: '受け取り方法をドライバーに伝えました。',
  },
}

/** 名前だけの短い選択肢は横に並べてよい。狭い画面では縦に戻る */
export const Columns: Story = {
  args: {
    legend: '表示する期間',
    columns: 3,
    value: 'week',
    options: [
      { value: 'day', label: '今日' },
      { value: 'week', label: '今週' },
      { value: 'month', label: '今月' },
    ],
  },
}

/** 選べない選択肢は薄くし、ラジオボタンとしても無効にする */
export const WithDisabled: Story = {
  args: {
    options: HANDOVER_OPTIONS.map((o) =>
      o.value === 'locker'
        ? {
            ...o,
            disabled: true,
            description: 'この建物には宅配ボックスがありません',
          }
        : o
    ),
  },
}
