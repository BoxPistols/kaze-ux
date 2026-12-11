import { Box, Stack, Typography } from '@mui/material'
import { navigate } from '@storybook/addon-links'
import { useMemo, useState } from 'react'

import { CustomTextField } from '@/components/Form/CustomTextField'
import { CustomChip } from '@/components/ui/chip'

import { INTENT_CATALOG } from './intentCatalog'
import { searchIntent } from './searchIntent'
import metadata from '../../../../metadata/components.json'

import type { SearchableComponent } from './searchIntent'

const COMPONENTS = Object.values(metadata.components) as SearchableComponent[]
const COMPONENT_BY_NAME = new Map(COMPONENTS.map((c) => [c.name, c]))

const TEXT = {
  title: '意図検索',
  lead: '部品の名前を知らなくても、やりたいことから探せます。通信も AI も使わず、このページの中だけで答えます。',
  label: '何をしたいですか',
  placeholder: '例: 削除していいか確かめたい',
  examples: '例から試す',
  intents: 'こう解釈しました',
  byName: '名前・説明が近い部品',
  empty:
    '近いものが見つかりませんでした。言い方を変えるか、下の例から選んでください。',
  first: '第一候補',
  open: (name: string) => `${name} の Story を開く`,
} as const

const EXAMPLES = [
  '削除していいか確かめたい',
  '保存できたことを知らせたい',
  '日付を選ばせたい',
  '一覧が 0 件のとき',
  '状態を色とアイコンで示したい',
  '手順を段階に分けたい',
] as const

const MAX_WIDTH = 760

/** Storybook の別ページへ。iframe の中なので manager 側を遷移させる */
const openStory = (title: string) => navigate({ title })

const ComponentLink = ({
  name,
  primary = false,
}: {
  name: string
  primary?: boolean
}) => {
  const component = COMPONENT_BY_NAME.get(name)
  if (!component) return null
  return (
    <CustomChip
      label={name}
      color={primary ? 'primary' : 'default'}
      variant={primary ? 'filled' : 'outlined'}
      onClick={() => openStory(component.story)}
      aria-label={TEXT.open(name)}
    />
  )
}

export const IntentSearch = () => {
  const [query, setQuery] = useState('')
  const result = useMemo(() => searchIntent(query, COMPONENTS), [query])
  const hasQuery = query.trim().length > 0
  const hasResult = result.intents.length > 0 || result.components.length > 0

  return (
    <Box sx={{ maxWidth: MAX_WIDTH, mx: 'auto', p: { xs: 2, sm: 4 } }}>
      <Typography variant='h4' component='h1' sx={{ mb: 1 }}>
        {TEXT.title}
      </Typography>
      <Typography color='text.secondary' sx={{ mb: 3 }}>
        {TEXT.lead}
      </Typography>

      <CustomTextField
        label={TEXT.label}
        placeholder={TEXT.placeholder}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        fullWidth
        autoFocus
      />

      <Box sx={{ mt: 2 }}>
        <Typography variant='caption' color='text.secondary'>
          {TEXT.examples}
        </Typography>
        <Stack direction='row' sx={{ mt: 0.5, flexWrap: 'wrap', gap: 1 }}>
          {EXAMPLES.map((example) => (
            <CustomChip
              key={example}
              label={example}
              variant='outlined'
              onClick={() => setQuery(example)}
            />
          ))}
        </Stack>
      </Box>

      {/* 結果は打つたびに変わる。読み上げにも変化を伝える */}
      <Box aria-live='polite' sx={{ mt: 4 }}>
        {hasQuery && !hasResult && (
          <Typography color='text.secondary'>{TEXT.empty}</Typography>
        )}

        {result.intents.length > 0 && (
          <Box component='section' sx={{ mb: 4 }}>
            <Typography variant='overline' color='text.secondary'>
              {TEXT.intents}
            </Typography>
            <Stack spacing={2} sx={{ mt: 1 }}>
              {result.intents.map(({ entry }, index) => (
                <Box
                  key={entry.id}
                  sx={{
                    p: 2,
                    border: 1,
                    borderColor: index === 0 ? 'primary.main' : 'divider',
                    borderRadius: 2,
                    bgcolor: 'background.paper',
                  }}>
                  <Typography sx={{ fontWeight: 700 }}>
                    {entry.intent}
                  </Typography>
                  <Typography
                    variant='body2'
                    color='text.secondary'
                    sx={{ mt: 0.5, mb: 1.5 }}>
                    {entry.reason}
                  </Typography>
                  <Stack direction='row' sx={{ flexWrap: 'wrap', gap: 1 }}>
                    {entry.components.map((name, i) => (
                      <ComponentLink key={name} name={name} primary={i === 0} />
                    ))}
                  </Stack>
                </Box>
              ))}
            </Stack>
          </Box>
        )}

        {result.components.length > 0 && (
          <Box component='section'>
            <Typography variant='overline' color='text.secondary'>
              {TEXT.byName}
            </Typography>
            <Stack direction='row' sx={{ mt: 1, flexWrap: 'wrap', gap: 1 }}>
              {result.components.map(({ component }) => (
                <ComponentLink key={component.name} name={component.name} />
              ))}
            </Stack>
          </Box>
        )}

        {!hasQuery && (
          <Typography variant='body2' color='text.secondary'>
            {`${INTENT_CATALOG.length} 通りの「やりたいこと」と ${COMPONENTS.length} 個の部品から探します。`}
          </Typography>
        )}
      </Box>
    </Box>
  )
}
