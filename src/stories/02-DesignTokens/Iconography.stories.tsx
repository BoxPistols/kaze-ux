import AddIcon from '@mui/icons-material/Add'
import CheckCircleIcon from '@mui/icons-material/CheckCircle'
import ErrorOutlineIcon from '@mui/icons-material/ErrorOutline'
import Inventory2Icon from '@mui/icons-material/Inventory2'
import LocalShippingIcon from '@mui/icons-material/LocalShipping'
import WarehouseIcon from '@mui/icons-material/Warehouse'
import { Box, Grid, Typography } from '@mui/material'

import { Button } from '@/components/ui/Button'
import { ICON_SIZE } from '@/components/ui/icon'
import { StatusBadge } from '@/components/ui/status-badge'

import type { Meta, StoryObj } from '@storybook/react-vite'

const meta: Meta = {
  title: 'Design Tokens/Iconography',
  parameters: { layout: 'padded' },
}

export default meta

const Section = ({
  title,
  lead,
  children,
}: {
  title: string
  lead: string
  children: React.ReactNode
}) => (
  <Box component='section' sx={{ mb: 8 }}>
    <Typography variant='h5' component='h2' sx={{ fontWeight: 700, mb: 1 }}>
      {title}
    </Typography>
    <Typography sx={{ color: 'text.secondary', mb: 4, maxWidth: 720 }}>
      {lead}
    </Typography>
    {children}
  </Box>
)

const Sample = ({
  caption,
  children,
}: {
  caption: string
  children: React.ReactNode
}) => (
  <Box
    sx={{
      p: 4,
      height: '100%',
      border: 1,
      borderColor: 'divider',
      borderRadius: 2,
      bgcolor: 'background.paper',
    }}>
    <Box sx={{ minHeight: 56, display: 'flex', alignItems: 'center', gap: 2 }}>
      {children}
    </Box>
    <Typography sx={{ mt: 3, fontSize: 13, color: 'text.secondary' }}>
      {caption}
    </Typography>
  </Box>
)

const ROLES = [
  {
    role: '対象',
    where: '見出し・カード・行の先頭',
    sample: (
      <>
        <Inventory2Icon sx={{ fontSize: ICON_SIZE.feature }} />
        <Typography sx={{ fontWeight: 700 }}>荷物 12件</Typography>
      </>
    ),
  },
  {
    role: '状態',
    where: '状態バッジ・進み具合',
    sample: (
      <StatusBadge label='輸送中' tone='info' icon={<LocalShippingIcon />} />
    ),
  },
  {
    role: '操作',
    where: 'ボタン',
    sample: (
      <Button variant='outline' size='sm'>
        <AddIcon sx={{ fontSize: ICON_SIZE.control, mr: 1 }} />
        荷物を追加
      </Button>
    ),
  },
]

const SIZES = [
  { role: 'inline', use: '文字と並べる（バッジ・表のセル・補足）' },
  { role: 'control', use: '操作部品の中（ボタン・入力欄）' },
  { role: 'feature', use: '対象そのものを表す（見出し・カード）' },
] as const

const IconographyContent = () => (
  <Box sx={{ maxWidth: 1120, mx: 'auto', p: 4 }}>
    <Typography variant='h3' component='h1' sx={{ fontWeight: 700, mb: 2 }}>
      Iconography
    </Typography>
    <Typography sx={{ color: 'text.secondary', mb: 8, maxWidth: 720 }}>
      文字だけの画面は、読まなければ何も分かりません。絵は「読む」を「見分ける」に変えるために置きます。装飾としては置きません。
    </Typography>

    <Section
      title='3 つの役割'
      lead='絵を置くのは、対象・状態・操作のどれかを表すときだけです。役割の無い絵は置きません。'>
      <Grid container spacing={4}>
        {ROLES.map((r) => (
          <Grid key={r.role} size={{ xs: 12, sm: 4 }}>
            <Sample caption={`${r.role} — ${r.where}`}>{r.sample}</Sample>
          </Grid>
        ))}
      </Grid>
    </Section>

    <Section
      title='絵と意味は 1 対 1'
      lead='同じ状態には、画面をまたいで同じ絵を使います。対応は 1 か所の表に置き、画面ごとに選びません。絵だけでは伝えず、表示名を必ず添えます。'>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 2 }}>
        <StatusBadge
          label='集荷待ち'
          tone='warning'
          icon={<Inventory2Icon />}
        />
        <StatusBadge label='輸送中' tone='info' icon={<LocalShippingIcon />} />
        <StatusBadge label='拠点到着' tone='info' icon={<WarehouseIcon />} />
        <StatusBadge
          label='配達完了'
          tone='success'
          icon={<CheckCircleIcon />}
        />
        <StatusBadge label='要対応' tone='error' icon={<ErrorOutlineIcon />} />
      </Box>
    </Section>

    <Section
      title='寸法は役割で決める'
      lead='ICON_SIZE から選びます。数値を直接書くと「なぜ 18 なのか」が失われます。'>
      <Grid container spacing={4}>
        {SIZES.map((s) => (
          <Grid key={s.role} size={{ xs: 12, sm: 4 }}>
            <Sample caption={`${s.role} = ${ICON_SIZE[s.role]}px — ${s.use}`}>
              <LocalShippingIcon sx={{ fontSize: ICON_SIZE[s.role] }} />
            </Sample>
          </Grid>
        ))}
      </Grid>
    </Section>

    <Section
      title='数量や経路は図で示す'
      lead='積載率は棒、進み具合は線と点、発地と着地は線でつなぎます。数字と地名の並びを読ませません。'>
      <Grid container spacing={4}>
        <Grid size={{ xs: 12, sm: 6 }}>
          <Sample caption='経路 — 発地と着地を線でつなぐ'>
            <Typography sx={{ fontWeight: 700 }}>東京</Typography>
            <Box
              aria-hidden='true'
              sx={{
                flex: 1,
                maxWidth: 120,
                height: 2,
                bgcolor: 'divider',
                position: 'relative',
              }}>
              <LocalShippingIcon
                sx={{
                  fontSize: ICON_SIZE.inline,
                  position: 'absolute',
                  left: '55%',
                  top: -18,
                  color: 'text.secondary',
                }}
              />
            </Box>
            <Typography sx={{ fontWeight: 700 }}>大阪</Typography>
          </Sample>
        </Grid>
        <Grid size={{ xs: 12, sm: 6 }}>
          <Sample caption='数量 — 割合は棒で示し、数字は横に添える'>
            <Box
              role='progressbar'
              aria-label='積載率'
              aria-valuenow={72}
              aria-valuemin={0}
              aria-valuemax={100}
              sx={{
                flex: 1,
                height: 6,
                borderRadius: 3,
                bgcolor: 'action.hover',
                overflow: 'hidden',
              }}>
              <Box
                sx={{ width: '72%', height: '100%', bgcolor: 'text.secondary' }}
              />
            </Box>
            <Typography sx={{ fontVariantNumeric: 'tabular-nums' }}>
              72%
            </Typography>
          </Sample>
        </Grid>
      </Grid>
    </Section>
  </Box>
)

export const Overview: StoryObj = {
  name: 'Iconography',
  render: () => <IconographyContent />,
}
