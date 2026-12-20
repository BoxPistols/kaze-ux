import { Box, Stack, Typography } from '@mui/material'
import { useEffect, useState, useSyncExternalStore } from 'react'

import {
  createCanvasBudget,
  type CanvasBudget,
} from '@/components/spatial/core'
import { DepthStack } from '@/components/spatial/decor'
import { JourneyScene } from '@/components/spatial/journey'
import { Button } from '@/components/ui/Button'
import { StatusBadge } from '@/components/ui/status-badge'
import { spatialDecor, spatialTier } from '@/themes/spatialTokens'
import type { SpatialIntent } from '@/types/spatial'

import {
  Code,
  DemoFrame,
  DocPage,
  DocSection,
  SimpleTable,
  SPATIAL_STORY_IDS,
  SpatialSeeAlso,
  StoryLink,
} from '../_shared/spatialDocKit'

import type { Meta, StoryObj } from '@storybook/react-vite'

/**
 * 風シリーズの各プロダクトでの 3D の使い方。どの面に何を置くかと、
 * 同時に生かす canvas の枠（canvasBudget）を超えたときに静止画・平面へ
 * 戻る様子を示す。
 */
const meta: Meta = {
  title: 'Patterns/3D in Products',
  parameters: {
    layout: 'padded',
    docs: {
      description: {
        component:
          'LP・saas-dashboard・kaze-eats・sky-kaze での 3D の置き場所と、canvasBudget で静止画に戻る振る舞い。',
      },
    },
  },
}

export default meta

const PRODUCT_ROWS: readonly (readonly [string, string, string, string])[] = [
  [
    'LP',
    'ヒーロー',
    'DecorStage（decor）',
    'idle 後・画面内・tier medium 以上・動きを減らさない・Save-Data でない',
  ],
  [
    'LP',
    '製品カード',
    'DepthCard + DepthStack（decor）',
    'CSS 3D。WebGL を読まない',
  ],
  [
    'saas-dashboard',
    'チームの負荷',
    'Columns3D（data / compare）',
    '使う人が「立体」を選んだとき',
  ],
  [
    'kaze-eats',
    '注文追跡',
    'JourneyScene carrier=scooter allowWebGL（data / progress）',
    'tier medium 以上・画面内・idle のとき自動。それ以外は SVG',
  ],
  [
    'kaze-eats',
    'ホームの帯・店のカード',
    'DepthStack / DepthCard（decor）',
    'CSS 3D',
  ],
  [
    'sky-kaze',
    '配送の追跡',
    'JourneyScene carrier=truck（data / progress）',
    'SVG のまま（allowWebGL なし）',
  ],
  [
    'sky-kaze',
    '積み付け',
    'ContainerView3D（data / shape）',
    '使う人が「立体」を選んだとき',
  ],
  [
    'sky-kaze',
    '拠点の地図',
    'Map3D の柱（data / geo）',
    '使う人が「立体」を選んだとき',
  ],
]

// ---------------------------------------------------------------------------
// canvasBudget の実演

interface Surface {
  id: string
  name: string
  intent: SpatialIntent
}

const SURFACES: readonly Surface[] = [
  { id: 'lp-hero', name: 'LP のヒーロー（DecorStage）', intent: 'decor' },
  { id: 'columns', name: 'チームの負荷（Columns3D）', intent: 'data' },
  { id: 'journey', name: '注文追跡（JourneyScene）', intent: 'data' },
  { id: 'container', name: '積み付け（ContainerView3D）', intent: 'data' },
]

type SurfaceState = 'off' | 'webgl' | 'fallback'

const useBudgetHolders = (budget: CanvasBudget) =>
  useSyncExternalStore(
    budget.subscribe,
    () => budget.holders().join(','),
    () => ''
  )

const BudgetSimulator = () => {
  // 実際の部品と同じ枠の規則（spatialTier.maxLiveContexts / spatialDecor.maxPerViewport）
  const [budget] = useState(() => createCanvasBudget())
  const [wanted, setWanted] = useState<readonly string[]>([])
  const holders = useBudgetHolders(budget)

  // 片付けで枠を返す（ページを離れたら残さない）
  useEffect(
    () => () => {
      for (const id of budget.holders()) budget.release(id)
    },
    [budget]
  )

  const stateOf = (id: string): SurfaceState => {
    if (!wanted.includes(id)) return 'off'
    return holders.split(',').includes(id) ? 'webgl' : 'fallback'
  }

  const toggle = (surface: Surface) => {
    if (wanted.includes(surface.id)) {
      budget.release(surface.id)
      setWanted((w) => w.filter((id) => id !== surface.id))
      return
    }
    // 取れなければ平面・静止画のまま（SceneFrame の useCanvasSlot と同じ）
    budget.acquire(surface.id, surface.intent)
    setWanted((w) => [...w, surface.id])
  }

  return (
    <DemoFrame
      caption={
        <>
          同時に生かす canvas は <Code>spatialTier.maxLiveContexts</Code>（
          {spatialTier.maxLiveContexts}）まで、意匠は{' '}
          <Code>spatialDecor.maxPerViewport</Code>（
          {spatialDecor.maxPerViewport}
          ）まで。枠が埋まっているときに情報の立体が来ると、意匠が枠を譲って静止画に戻る。
          意匠どうし・情報どうしでは譲らず、後から来た方が平面・静止画のまま描く。
          どの状態でも情報は欠けない。
        </>
      }>
      <Stack spacing={1.5}>
        {SURFACES.map((surface) => {
          const state = stateOf(surface.id)
          return (
            <Stack
              key={surface.id}
              direction={{ xs: 'column', sm: 'row' }}
              spacing={1.5}
              sx={{
                alignItems: { xs: 'flex-start', sm: 'center' },
                p: 1.5,
                borderRadius: 2,
                border: 1,
                borderColor: 'divider',
              }}>
              <Box sx={{ flex: 1 }}>
                <Typography sx={{ fontWeight: 700 }}>{surface.name}</Typography>
                <Typography variant='body2' color='text.secondary'>
                  {surface.intent === 'decor'
                    ? '意匠（decor）'
                    : '情報（data）'}
                </Typography>
              </Box>
              <StatusBadge
                label={
                  state === 'off'
                    ? '置いていない'
                    : state === 'webgl'
                      ? 'WebGL で描画中'
                      : surface.intent === 'decor'
                        ? '静止画に戻った'
                        : '平面で描画中'
                }
                tone={
                  state === 'webgl'
                    ? 'success'
                    : state === 'fallback'
                      ? 'warning'
                      : 'neutral'
                }
              />
              <Button
                variant='outline'
                size='sm'
                aria-pressed={wanted.includes(surface.id)}
                onClick={() => toggle(surface)}>
                {wanted.includes(surface.id) ? '外す' : '置く'}
              </Button>
            </Stack>
          )
        })}
      </Stack>
      <Typography
        role='status'
        variant='body2'
        sx={{ mt: 2, fontVariantNumeric: 'tabular-nums' }}>
        枠を持っているもの（{holders ? holders.split(',').length : 0} /{' '}
        {spatialTier.maxLiveContexts}）:{' '}
        {holders
          ? holders
              .split(',')
              .map((id) => SURFACES.find((s) => s.id === id)?.name ?? id)
              .join('、')
          : 'なし'}
      </Typography>
      <Box sx={{ mt: 2, maxWidth: 320 }}>
        <Typography variant='body2' sx={{ fontWeight: 700, mb: 1 }}>
          静止画（意匠が戻る先）
        </Typography>
        <DepthStack scene='kaze' size='card' />
      </Box>
    </DemoFrame>
  )
}

const SpatialInProductsPage = () => (
  <DocPage
    eyebrow='Patterns'
    title='プロダクトでの 3D'
    lead={
      <>
        風シリーズのどの面に、どの 3D を置くか。初期の読み込みに three は 0
        バイトで、 立体はすべて遅延で読む。置き場所の規則は{' '}
        <StoryLink storyId={SPATIAL_STORY_IDS.decorAndData}>
          Decor and Data
        </StoryLink>
        、平面との切り替えは{' '}
        <StoryLink storyId={SPATIAL_STORY_IDS.flatAnd3D}>Flat and 3D</StoryLink>{' '}
        にある。
      </>
    }>
    <DocSection
      title='面ごとの置き場所'
      lead='意匠は LP のヒーローだけが WebGL で、ほかは CSS 3D。情報の立体は、使う人が選んだとき（progress は条件がそろったとき）だけ WebGL になる。'>
      <SimpleTable
        caption='プロダクトと 3D の部品'
        headers={[
          'プロダクト',
          '面',
          '部品（intent / 符号化）',
          'WebGL になるとき',
        ]}
        rows={PRODUCT_ROWS}
      />
    </DocSection>

    <DocSection
      title='同じ部品で、プロダクトの言葉に合わせる'
      lead='道のりは同じ JourneyScene で、運ぶもの（carrier）と見出しだけを変える。アプリは MUI を直接 import しない。'>
      <Box
        sx={{
          display: 'grid',
          gap: 2,
          gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' },
        }}>
        <DemoFrame caption='kaze-eats の注文追跡（compact）。本番では allowWebGL を渡し、条件がそろえば立体にする。'>
          <JourneyScene
            progress={0.4}
            stage='moving'
            originLabel='風見食堂'
            destinationLabel='お届け先'
            originCaption='お店'
            carrier='scooter'
            size='compact'
            ariaLabel='風見食堂からお届け先へ。道のりの 40% を配達中'
          />
        </DemoFrame>
        <DemoFrame caption='sky-kaze の配送の追跡（compact）。SVG のまま描く。'>
          <JourneyScene
            progress={0.8}
            stage='moving'
            originLabel='川崎倉庫'
            destinationLabel='横浜営業所'
            carrier='truck'
            size='compact'
            ariaLabel='川崎倉庫から横浜営業所へ。道のりの 80% を走行中'
          />
        </DemoFrame>
      </Box>
    </DocSection>

    <DocSection
      title='canvas の枠を超えたら静止画に戻る'
      lead='ブラウザは同時に持てる WebGL の数に上限があり、超えると古いものから黙って失われる。DS は canvasBudget で枠を絞り、溢れた分は平面・静止画で描く。下の「置く」を順に押すと、実際の canvasBudget の判定を確かめられる。'>
      <BudgetSimulator />
    </DocSection>

    <SpatialSeeAlso current='inProducts' />
  </DocPage>
)

export const Overview: StoryObj = {
  name: 'Overview',
  render: () => <SpatialInProductsPage />,
}
