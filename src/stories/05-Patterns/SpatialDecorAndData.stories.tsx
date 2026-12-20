import { Box, Stack, Typography } from '@mui/material'

import { DepthCard, DepthStack } from '@/components/spatial/decor'
import { Button } from '@/components/ui/Button'
import { EmptyState } from '@/components/ui/feedback'
import { spatialDecor } from '@/themes/spatialTokens'

import {
  Code,
  DemoFrame,
  DocPage,
  DocSection,
  DoDont,
  SimpleTable,
  SPATIAL_STORY_IDS,
  SpatialSeeAlso,
  StoryLink,
} from '../_shared/spatialDocKit'

import type { Meta, StoryObj } from '@storybook/react-vite'

/**
 * 意匠（decor）と情報（data）の置き分け。意匠は取り除いても情報が減らない
 * 指定の場所に 1 画面 1 つだけ置き、作業面には置かない。
 */
const meta: Meta = {
  title: 'Patterns/Decor and Data',
  parameters: {
    layout: 'padded',
    docs: {
      description: {
        component:
          '意匠の立体は指定の場所に 1 viewport 1 つだけ。作業面（フォーム・表・設定・ダイアログ・地図の中）には置かない。',
      },
    },
  },
}

export default meta

const PLACEMENT_ROWS: readonly (readonly [string, string, string])[] = [
  [
    'LP のヒーロー',
    'DecorStage（WebGL・条件がそろったときだけ）',
    '置いてよい',
  ],
  ['製品カードの添え絵', 'DepthCard（tilt）+ DepthStack（card）', '置いてよい'],
  ['ホームの帯', 'DepthStack（band）', '置いてよい'],
  [
    '空の状態・見つからない画面',
    'EmptyState の art / NotFoundView',
    '置いてよい',
  ],
  ['フォーム・表・設定', '—', '置かない（作業面）'],
  ['ダイアログ・地図の中', '—', '置かない（作業面）'],
  ['KPI・グラフのカード', '—', '置かない（DepthCard は data に使わない）'],
]

const SpatialDecorAndDataPage = () => (
  <DocPage
    eyebrow='Patterns'
    title='意匠と情報の置き分け'
    lead={
      <>
        画面にあるものは役割を名乗る。意匠（decor）は世界観のための立体で、
        状態色・数値・フォーカス・読み上げ名を持たない。情報（data）の立体と 1
        つの部品に混ぜない。考え方は{' '}
        <StoryLink storyId={SPATIAL_STORY_IDS.design}>Spatial Design</StoryLink>{' '}
        にある。
      </>
    }>
    <DocSection
      title='置き場所'
      lead={`意匠は取り除いても情報が減らない場所に限る。焦点になる意匠は 1 viewport に ${spatialDecor.maxPerViewport} つまで。`}>
      <SimpleTable
        caption='意匠を置いてよい場所'
        headers={['場所', '部品', '可否']}
        rows={PLACEMENT_ROWS}
      />
    </DocSection>

    <DocSection
      title='空の状態に添える'
      lead='一覧が 0 件の画面全体（size="page"）には、意匠の絵を添えてよい。一覧の中に差し込む compact では出さない。icon と art は型で排他。'>
      <DemoFrame>
        <EmptyState
          size='page'
          title='まだ配送の予定がありません'
          description='最初の配送を登録すると、ここに進み具合が並びます。'
          art={<DepthStack scene='empty' size='page' />}
          action={
            <Button variant='default' size='sm'>
              配送を登録
            </Button>
          }
        />
      </DemoFrame>
    </DocSection>

    <DocSection
      title='カードを浅く浮かせる'
      lead={`DepthCard は文字を載せた面を包むので、傾きは ${spatialDecor.tiltText}° まで、浮きは ${spatialDecor.lift}px まで。動くのはマウス・ペンで指したときだけで、フォーカス中は傾けない。KPI や表のカードには使わない。`}>
      <Box
        sx={{
          display: 'grid',
          gap: 2,
          gridTemplateColumns: { xs: '1fr', md: 'repeat(2, 1fr)' },
        }}>
        {(
          [
            { scene: 'eats', name: 'KazeEats', note: '近くのお店から届ける' },
            {
              scene: 'logistics',
              name: 'KazeLogistics',
              note: '配送と積み付けを見守る',
            },
          ] as const
        ).map((product) => (
          <DepthCard key={product.name} variant='tilt'>
            <Box
              sx={{
                p: 2,
                borderRadius: 2,
                border: 1,
                borderColor: 'divider',
                bgcolor: 'background.paper',
              }}>
              <DepthStack scene={product.scene} size='card' />
              <Typography sx={{ fontWeight: 700, mt: 1 }}>
                {product.name}
              </Typography>
              <Typography variant='body2' color='text.secondary'>
                {product.note}
              </Typography>
            </Box>
          </DepthCard>
        ))}
      </Box>
    </DocSection>

    <DocSection title='Do / Don’t'>
      <Stack spacing={2}>
        <DoDont
          doContent='意匠の色は墨・和紙・浅葱と primary の淡色だけにする。'
          dontContent={
            <>
              意匠に状態色（{spatialDecor.forbiddenColors.join(' / ')}
              ）を使う。強調と状態のために取っておく。
            </>
          }
        />
        <DoDont
          doContent={
            <>
              文字の背後に来る意匠は、不透明度を{' '}
              <Code>spatialDecor.behindTextMaxOpacity</Code>（
              {spatialDecor.behindTextMaxOpacity}）以下にする。
            </>
          }
          dontContent='意匠の立体を情報の前に出す。意匠の影を情報や名札の上に落とす。'
        />
        <DoDont
          doContent={`意匠の動きは遅く小さく（${spatialDecor.maxRotateDegPerSec}°/s まで）、${spatialDecor.autoStopMs / 1000} 秒で止める。`}
          dontContent='読んでいる最中に背景の立体を回し続ける。動きを減らす設定でも意匠を動かす。'
        />
        <DoDont
          doContent='ロゴは平面のまま。世界観は製品ごとの基本立体（spatialWorld）で出す。'
          dontContent='ロゴを立体にする。1 画面に意匠の canvas を 2 つ置く。'
        />
      </Stack>
    </DocSection>

    <SpatialSeeAlso current='decorAndData' />
  </DocPage>
)

export const Overview: StoryObj = {
  name: 'Overview',
  render: () => <SpatialDecorAndDataPage />,
}
